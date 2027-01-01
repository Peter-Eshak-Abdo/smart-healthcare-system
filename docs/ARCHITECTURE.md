# Architecture (as built)

This describes the code that runs today. The `role-0X-*.md` files and parts of `00-INDEX.md` are the **original design**, which
planned Supabase/PostgreSQL, Docker and a separate Python AI service. When they disagree with this file, this file is right.

## 1. The system

```mermaid
flowchart LR
  subgraph clients [Clients]
    WEB["Web portal<br/>Next.js 16 · Vercel<br/>all 8 roles"]
    APP["Mobile app<br/>Flutter<br/>patient · pharmacist · paramedic"]
  end
  subgraph api [backend-api · Express 5 · Render]
    MW["Middleware<br/>headers · limits · sign-in · permissions · validation"]
    MOD["16 modules under /v1"]
    AI["AI and rules<br/>red flags · drug safety · search · face engine"]
    JOBS["Workers<br/>outbox · reminders"]
  end
  subgraph google [Firebase]
    AUTH["Authentication"]
    FS[("Firestore<br/>42 collections")]
    FCM["Cloud Messaging"]
  end
  REDIS[("Redis / Upstash<br/>limits · one-time codes")]
  LLM["Gemini, then Groq<br/>only with consent"]
  SMS["SMS provider<br/>optional"]
  WEB -->|sign-in only| AUTH
  APP -->|sign-in only| AUTH
  WEB -->|HTTPS /v1| MW
  APP -->|HTTPS /v1| MW
  MW --> MOD
  MOD --> AI
  MOD --> FS
  MOD --> REDIS
  AI -.->|names removed| LLM
  JOBS --> FCM
  JOBS --> SMS
  JOBS --> FS
```

| Part | Technology | Folder |
|---|---|---|
| Contracts | Zod 4 schemas, from which OpenAPI is generated | `packages/contracts` |
| Design tokens | Generated CSS and Dart | `packages/ui-tokens` |
| API | Express 5, TypeScript, firebase-admin | `backend-api` |
| Web | Next.js 16, React 19, Tailwind 4, next-intl | `web-admin` |
| App | Flutter, Riverpod, encrypted Hive | `mobile-app` |

**Main decision:** browsers and phones never touch the database. `firebase/firestore.rules` refuses them; Firebase in the client is used for
sign-in only. So every permission, limit and audit entry is in one place.

## 2. Life of a request

`app.ts` runs these in order; the first failure ends the request with an RFC 9457 error.

1. Request id, log without personal data, security headers (HSTS, no caching), CORS allow-list, 1 MB body limit
2. Minimum client version (`426` when too old)
3. Sign-in: verify the Firebase token, load the account (cached up to 5 minutes, cleared at each change of the account), compare role, status and session epoch
4. Limit per user: 300 a minute, tighter for sensitive actions
5. Permission of the role (`requirePermission`), then body, query and path validation with the contract schema
6. In the handler: the patient's grant (`requireDoctorGrant`), pharmacy membership, recent password or passkey (`requireStepUp`)
7. Business rule, in a Firestore transaction where two people could collide
8. Audit entry; response

## 3. Data

Firestore, 68 collections. Names are in `COLLECTIONS` (`backend-api/src/firebase/firestore-types.ts`), next to the type of each document.

```mermaid
erDiagram
  users ||--o| patients : "same id"
  users ||--o| practitioners : "same id"
  practitioners ||--o{ practitioner_facilities : works_at
  facilities ||--o{ practitioner_facilities : has
  patients ||--o{ medical_records : "allergy, condition, medication"
  patients ||--o{ encounters : has
  patients ||--o{ access_grants : gives
  practitioners ||--o{ access_grants : receives
  patients ||--o{ prescriptions : receives
  encounters ||--o{ prescriptions : produces
  prescriptions ||--|{ prescription_items : contains
  prescriptions ||--o{ dispensations : "filled by"
  practitioners ||--o| doctor_schedules : publishes
  patients ||--o{ appointments : books
  practitioners ||--o{ appointments : receives
  patients ||--o{ medication_schedules : follows
  medication_schedules ||--o{ dose_logs : records
  patients ||--o{ emergency_contacts : lists
  patients ||--o{ emergency_sessions : "opened for"
  patients ||--o| biometric_templates : enrols
  patients ||--o{ consents : gives
  appointments ||--o| payments : "paid by"
  facilities ||--o{ pharmacy_orders : receives
  patients ||--o{ pharmacy_orders : places
  pharmacy_orders ||--o| payments : "paid by"
  payments ||--|{ payment_ledger : records
  facilities ||--o{ pharmacy_stock : holds
  practitioners ||--o{ queue_entries : "walk-ins"
```

| Group | Collections |
|---|---|
| People and places | `users` `patients` `practitioners` `doctors` `pharmacists` `paramedics` `facilities` `practitioner_facilities` |
| Medical | `medical_records` `encounters` `prescriptions` `prescription_items` `dispensations` |
| Clinic | `doctor_schedules` `appointments` `booking_locks` |
| Medicines at home | `medication_schedules` `dose_logs` |
| Consent and access | `access_grants` `share_codes` `consents` `devices` `passkeys` `biometric_templates` |
| Emergency | `emergency_sessions` `emergency_contacts` |
| Reference | `drug_reference` `drug_interactions` `icd10_reference` `allergens_reference` `specialties_reference` |
| AI | `assistant_sessions` `ai_cache` `ai_usage_metrics` |
| Messages | `notifications` (90 days) `push_tokens` `outbox_events` |
| Payments | `payments` `payment_ledger` `payment_refs` `payment_proofs` `payment_keys` `payment_credits` `payment_config` |
| Clinic team and queue | `clinic_settings` `clinic_leaves` `queue_entries` `formularies` `staff_members` |
| Pharmacy | `pharmacy_settings` `pharmacy_stock` `pharmacy_orders` `pharmacy_shifts` `patient_standing` `pos_connections` `pos_keys` `pos_deliveries` |
| Profiles | `user_profiles` `user_photos` |
| Backups | `backups` `backup_chunks` |
| Operations | `system_logs` `audit_meta` `security_flags` `pending_approvals` `idempotency_keys` `verify_sessions` `dispense_leases` |

**Where two people could collide**

| Case | How it is prevented |
|---|---|
| Two patients, one time | `booking_locks` has one document per doctor and day, and one per patient; the transaction reads both, compares times and writes them, so a second booking must retry and then sees the first |
| Two pharmacies, one prescription | Quantities are read and written in one transaction; a 5-minute lease warns the second |
| Two doctors, one share code | The code is read again inside the transaction |
| A repeated click or a lost answer | `Idempotency-Key`: the first answer is returned for 24 hours |
| Two patients, the last pack | Packs are reserved in the transaction that makes the order |
| A patient edits an order while the pharmacist confirms | The order carries a version; the older one is refused |
| One transfer number, two payments | `payment_refs` has one document per number |
| Two servers sending one reminder | The dose is claimed in a transaction before sending |

## 4. Main flows

**Visit to medicine**

```mermaid
sequenceDiagram
  actor P as Patient
  actor D as Doctor
  actor F as Pharmacist
  participant A as API
  P->>A: book a time, agree to share the record
  P->>A: "I have arrived", queue number
  D->>A: start the visit
  A-->>D: record access for 24 hours
  D->>A: check medicines (allergies, interactions, illnesses)
  D->>A: sign
  A->>A: check again, then Ed25519 signature
  P->>A: confirm identity
  A-->>P: pickup QR, 10 minutes, once
  F->>A: scan
  A->>A: signature, state, licence, expiry
  F->>A: dispense all or part
  A->>A: update quantities, create reminders
```

**Order and payment**

```mermaid
sequenceDiagram
  actor P as Patient
  actor F as Pharmacy
  participant A as API
  P->>A: open a pharmacy
  A-->>P: cart from the signed prescriptions, stock, fee of the district
  P->>A: order, with the expected total
  A->>A: work out the price again, reserve packs, write the payment
  alt InstaPay
    P->>A: number of the transfer
    F->>A: confirm what arrived
  else cash
    F->>A: confirm at delivery
  end
  F->>A: check (signature again), pack, send, deliver
  A->>A: ledger line for each movement of money, receipt
```

The state machine of payments and all special cases: `payment_edge_cases_and_stories.md`. An outside till: `pharmacy_integration_api.md`.

**Emergency:** National ID, card QR or face → `EMERGENCY_SESSION_OPENED` in the audit log and a message to the patient → a closed profile (blood type,
allergies, illnesses, medicines) for 60 minutes, extendable once by 30 → administrator review.

## 5. AI and rules

Safety decisions are made by rules, never by a language model.

```mermaid
flowchart TB
  Q[Patient message] --> RF{Red-flag rules}
  RF -->|danger| E["123 or the help line<br/>no model is called"]
  RF -->|no danger| C{Consent, age 16+<br/>and daily quota?}
  C -->|no| L[Local answer]
  C -->|yes| S[Remove names, phones, IDs]
  S --> R["Search the knowledge base<br/>BM25 and embeddings"]
  R --> M["Gemini 3.5 Flash-Lite<br/>then 3.1, then Groq gpt-oss-20b"]
  M --> V{"Second model call<br/>and reply rules"}
  V -->|"dose, diagnosis, stop a medicine, unknown number,<br/>contradiction, missed interaction: first time"| M
  V -->|second time| L
  V -->|ok| O["Final wording<br/>sources, certainty, disclaimer"]
  M -->|failure| L
```

| Function | Language model? | Notes |
|---|---|---|
| Red flags (`triage/red-flags.ts`) | Never | Egyptian Arabic and English; understands "I have no chest pain, but…"; joins signs from several messages |
| Drug safety (`clinical/safety-engine.ts`) | Never | Allergies including sister medicines and free text, interactions, repeated ingredients, illnesses. What cannot be checked is reported |
| Assistant (`triage/assistant-engine.ts`) | With consent | Suggests a specialty; every reply passes `reply-validator.ts` |
| Questions of patients, doctors and pharmacists (`agent/clinical-agent.ts`, `/v1/ai/ask`) | With consent | Four passes: gate, draft from the references, independent check, final wording. Names of restricted medicines never reach the model |
| Patient summary, prescription explanation | With consent | Facts are copied from the record; the model only words the rest |
| Dictation to SOAP | With consent | Text only, never audio; a draft for the doctor |
| Photo reading (`vision/`) | With separate consent | The photo is sent as it is; the allergy check runs on our server |
| Face identification (`biometrics/`) | Never | YuNet finds the face, SFace makes 128 numbers, a secret transform protects them |
| Fraud and reading alerts (`local-first.ts`) | Never | Fixed limits |

- **RAG:** `ai:index` builds embeddings (`gemini-embedding-001`) for the medicine and triage data in `src/ai/datasets`. Search joins BM25 with embeddings and
  works with BM25 alone when there is no key. Nothing is answered from memory when no source is found.
- **Models:** `llm-router.ts` tries every key (`GEMINI_API_KEYS`, `ai/key-pool.ts`), then the next model, then Groq, then a local answer. Names are settings (`GEMINI_*`, `GROQ_*`).
- **Keys:** a per-minute limit rests a key for the time Google asks (or a minute), a used-up day until midnight Pacific time, a refused key for an hour. Any other error is not blamed
  on the key. Logs and the admin page show a key only as `AIza...XXXX`.
- **Cost:** local answers first, a cache, short prompts, capped output, and limits per person and day (25 messages, 8 photos, 60 for a doctor, 40 for a pharmacist).
- **"Agent":** the assistant is a fixed pipeline. The model has no tools and cannot read or change data by itself; this is a deliberate limit.

## 6. Security

| Layer | What it does |
|---|---|
| Sign-in | Firebase Authentication; authenticator codes for staff (`STAFF_MFA_REQUIRED`); a session epoch ends all sessions at once |
| Sensitive actions | Passkey (WebAuthn), a device key in the mobile app, or the password again; valid for 5 minutes |
| Roles | 45 permissions in `security/permissions.ts`. The administrator has no medical one |
| Patient's permission | Each doctor needs a live grant (read, or read and write). Revoking ends all grants of that doctor |
| Encryption | AES-256-GCM on `*_enc` fields, tied to table, column and row. Keys come from the environment and have ids, so they can be changed |
| National ID | Encrypted, and found through a keyed hash |
| Signatures | Ed25519 over canonical JSON for prescriptions, pickup codes and emergency cards; public keys at `/v1/.well-known/*.json` |
| Audit | Each entry carries the hash of the one before; the count and last hash are kept apart, so cutting the end is noticed too |
| Limits | Per user, per address and per action (share codes, searches, SMS codes) |
| Web | Session cookie not readable by scripts, same-site check, content security policy, idle lock |
| Repository | CodeQL, Dependabot, secret scan of the bundle, workflows with read-only rights |

Who may do what:

| | Patient | Doctor | Pharmacist | Paramedic | Admin |
|---|---|---|---|---|---|
| Medical record | own | with a grant | – | – | – |
| Payments | pay, see own | receive, settle | receive | – | ledger and disputes |
| Orders and stock | order | – | own pharmacy | – | – |
| Prescription | read own | write, cancel own | after a check | – | – |
| Emergency profile | own card | – | – | during a session | – |
| Booking | own | own clinic | – | – | – |
| Users, licences, audit | – | – | – | – | yes |

The secretary has the queue, days off and payments of one doctor, and no medical permission. Pharmacy staff have what the manager gives them; stock prices, shifts of
others, the team and the till belong to the manager.

Known limits are listed in `HANDOFF.md` section 4.

## 7. Messages, backups and health

```mermaid
sequenceDiagram
  participant H as Route handler
  participant N as notifications
  participant O as outbox_events
  participant W as Outbox worker
  participant F as Firebase Cloud Messaging
  participant D as Browser or phone
  H->>N: Write the inbox entry (same batch as the change)
  H->>O: Queue the push message
  W->>O: Claim
  W->>F: Title, text and data with the page to open
  F->>D: Open app: toast. Closed app: system notification
  D->>H: Tap opens the page, the entry is marked as read
  F-->>W: Dead address: removed
```

- The inbox is the source of truth. Push only announces it, so a blocked or lost push loses nothing: the bell asks again every 45 seconds.
- A push address is saved only after sign-in and removed on sign-out and suspension, so the next person on a shared computer sees nothing.
- Texts live in one list (`integrations/notification-catalog.ts`) in both languages and never hold a name, a medicine or a diagnosis.
- **Backups** (`backend-api/src/backup`): once a day the API saves every record and account in one compressed file, encrypted with a key derived from `KEK_*`, reads it back
  and keeps 7 daily, 4 weekly and 3 monthly files. Restoring is a command, never a button: `runbooks/backup-restore.md`.
- **Health** (`/v1/admin/system-health`): database, Redis, keys, signing, AI keys, push, SMS, queue and backups, on the admin page "System & backups".

## 8. Deployment

| Part | Where | Trigger |
|---|---|---|
| API | Render, Frankfurt, free plan (`render.yaml`) | Push to `main` |
| Web | Vercel | Push to `main` |
| Flutter web, Firestore rules and indexes | Firebase | `deploy-prod.yml` on a `v*` tag |
| Android app | GitHub Releases | By hand |

`GET /v1/health` says the server is up. `GET /v1/ready` says whether Firestore, Redis and the keys are usable. The free Render plan sleeps when idle: the first
request is slow and reminders wait until the server wakes. Several servers need Redis; one server can run without it.
