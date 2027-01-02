# SmartHealth — Agent Instructions

You are working in the SmartHealth monorepo (graduation project, 8-person team).
Vision: One Identity. One Medical Record. One Secure Healthcare System.

## Sources of truth (read before changing anything)
- **The system as it runs today:** docs/ARCHITECTURE.md. Older design files mention Supabase, Docker and a Python AI service; those were
  never built. When a design file and ARCHITECTURE.md disagree, ARCHITECTURE.md is right.
- State of the work, known limits, defence checklist: docs/HANDOFF.md
- Releasing, live tests, the graduation book and how to rebuild it: AI_HANDOFF.md
- Names (tables, enums, error codes, env vars): docs/00-INDEX.md, first its section 11 (names in the running code) — NEVER invent a name that is not there.
- Requirements & acceptance criteria: docs/01-PRD-AND-USER-STORIES.md
- Edge cases: docs/02-EDGE-CASES-AND-FAILURE-MODES.md (design), docs/EDGE_CASES_200.md (as built, with the test behind each)
- User stories as built: docs/USER_STORIES_200.md
- Law, consent texts, retention, licences: docs/COMPLIANCE_AND_LICENSING.md
- API contracts: docs/03-API-CONTRACTS-AND-INTEGRATION.md and packages/contracts (generated OpenAPI wins on conflict)
- Role blueprints: docs/role-0X-*.md for the module you touch

## Layout
| Folder | What |
|---|---|
| `packages/contracts` | Zod schemas; OpenAPI is generated from them. Change the contract first |
| `backend-api` | Express 5 API, AI and rules (`src/ai`), workers, seeds |
| `web-admin` | Next.js portal for all eight roles; Playwright specs in `e2e/` |
| `mobile-app` | Flutter app for patient, pharmacist and paramedic |
| `firebase` | Firestore rules (deny all clients) and indexes |

## Setup
Node 24, Flutter 3.47, Java 21 or newer for the emulators.
```
npm install
npm run build -w @smarthealth/ui-tokens && npm run build -w @smarthealth/contracts
cd mobile-app && flutter pub get && flutter gen-l10n
```
Run everything locally with emulators and fictitious data; no real keys are needed. One terminal each:
```
npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth
npm run dev:emulator -w backend-api -- --seed-lite     # API :4000, demo accounts
npm run dev:emulator -w web-admin                      # web :3000
cd mobile-app && flutter run -d chrome
```
The API does not reload by itself in this mode: restart it after a change in `backend-api`.
To fill in a visit, a prescription and a dispensing: `npm run demo:journey -w backend-api`. For every other page
of every role (queue, payments, orders, shifts): `npm run demo:day -w backend-api`.

## Demo accounts (emulators and demo project only)
Password for all: `SmartHealth@2026!`. The full list of 24 is in docs/DEMO-ACCOUNTS.md. **Never create them where real data exists.**

| Role | Email | Opens |
|---|---|---|
| Patient | `mona.patient@smarthealth.eg` | `/patient` |
| Doctor | `karim.doctor@smarthealth.eg` | `/doctor` |
| Pharmacist | `salma.pharmacist@smarthealth.eg` | `/pharmacy` |
| Paramedic | `tarek.paramedic@smarthealth.eg` | `/er` |
| Administrator | `admin@smarthealth.eg` | `/admin` |
| Secretary (of Karim) | `noha.secretary@smarthealth.eg` | `/desk` |
| Pharmacy manager | `hany.manager@smarthealth.eg` | `/pharmacy` |
| Pharmacy staff | `mai.staff@smarthealth.eg` | `/pharmacy` |

## Environment
Every setting is explained in `env.example`. Groups:

| Group | Settings | Without it |
|---|---|---|
| Firebase | `FIREBASE_PROJECT_ID` `FIREBASE_CLIENT_EMAIL` `FIREBASE_PRIVATE_KEY` | No data |
| Encryption | `KEK_CURRENT_ID` `KEK_K1` `BLIND_INDEX_KEY` | Saving medical data fails; `/v1/ready` says which key |
| Signatures | `RX_SIGNING_*` `EMERGENCY_CARD_SIGNING_*` | No prescriptions or cards |
| Face | `BIOMETRIC_TRANSFORM_SECRET` `FACE_MATCH_*` | No face recognition |
| Redis | `UPSTASH_REDIS_REST_URL` + `_TOKEN`, or `REDIS_URL` | Memory only: one server, limits reset on restart |
| AI | `GEMINI_API_KEYS` `GROQ_API_KEY` `GEMINI_*_MODEL` `GROQ_*_MODEL` `AI_DAILY_LIMIT_*` | Local answers |
| Backup | `BACKUP_DAILY` | No automatic backup |
| Payments | `PAYMENT_GATEWAY` `PAYMOB_*` | `sandbox`: a test company, no real money |
| Push | `ONESIGNAL_*` `VAPID_*` | Optional; without them Firebase sends. One device, one service: `docs/github_free_integrations_research.md` |
| Map | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | OpenStreetMap |
| Messages | `FCM_ENABLED` `SMS_PROVIDER` `TWILIO_*` or `SMS_WEBHOOK_*` | No SMS codes at the pharmacy |
| Safety | `APP_ENV` `WEB_ORIGIN` `STAFF_MFA_REQUIRED` | Set `STAFF_MFA_REQUIRED=true` with real data |

Make keys with `npm run keys:dev`. Never commit a real value.

## AI and RAG in short
Details: docs/ARCHITECTURE.md section 5.
- Safety is **rules only** (`src/ai/triage/red-flags.ts`, `src/ai/clinical/safety-engine.ts`). Never let a model decide or word it.
- Order for a message: red flags → consent, age and quota → remove personal data → search (BM25 and embeddings) → draft from the sources → second model call and rules check it, and it is written again or replaced → final wording with sources (`src/ai/agent/clinical-agent.ts`).
- Before sending anything about a patient to a provider, call `mayUseAiProvider` or `requireAiConsent` (`src/ai/consent.ts`); without consent pass `localOnly`.
- Every AI function needs a local answer when there is no key, no consent or an outage.
- After changing `src/ai/datasets`, run `npm run ai:index -w backend-api` and the `ai-*` tests.

## Rules that protect patients (a change that breaks one is wrong)
1. Every patient route checks the permission **and** the patient's grant, and writes an audit entry.
2. A check that failed or is incomplete is shown as such, never as "no alerts".
3. Encrypt free text and identifiers with `fieldCipher` and `aad(table, column, rowId)`. A new nested `*_enc` value also needs a line in
   `src/security/crypto/rewrap.ts`, or changing keys will miss it.
4. Quantities, slots, codes and approvals change inside a transaction.
5. No names, numbers or medical words in logs, push messages or error texts.
6. A new route needs its entry in `packages/contracts/scripts/openapi.ts` (a test checks this).

7. Money: prices come from the server, every change needs an `Idempotency-Key`, and the ledger only grows (`modules/payments/engine.ts`). A new case needs a test
   in `payment-edge-cases.test.ts`.
8. A secretary never gets a permission that opens a medical record. What a till receives never names a patient, a purchase price or a margin.

## Working method
1. Plan first: list the files to create or change. (`docs/ANTIGRAVITY-STAGES.md` belongs to the first build; its file lists are history.)
2. Implement in small, reviewable steps. After each step run the module's tests/linters.
3. Never call a task done before the verification gate in `CLAUDE.md` passes. A new rule or a fixed bug comes with a test.
4. If documentation and code disagree, stop and report; do not silently "fix" the docs or the contract.

## Stitch design sync (UI presentation only)
The visual design lives in Google Stitch (`stitch.config.json` → `stitchUrl`); its export is committed in
`docs/UI&UX/stitch-export/` and its baseline hashes in `docs/UI&UX/stitch-snapshot/`.

- **One command:** `/sync-stitch` in Claude Code (or `npm run stitch:sync`) re-checks the export, prints a
  Change Diff Report, regenerates tokens, and guides a surgical UI update. After the UI is updated and the
  verification gate passes, `npm run stitch:sync -- --accept` records the new baseline.
- **Tokens are generated, never hand-edited:** `packages/ui-tokens/tokens.json` →
  `web-admin/app/tokens.css` and `mobile-app/lib/core/theme/sh_colors.dart`. Change the Stitch design (or
  `stitch.config.json` → `tokenMap`), then run `npm run stitch:sync`. No raw hex colours in components.
- **UI Presentation Components (synced from Stitch, safe to rewrite):** markup/Tailwind classes, `components/**`
  (web), `lib/features/**/presentation/**`, `lib/core/theme/**`, `lib/core/widgets/**` (Flutter), brand assets,
  and user-facing copy in `web-admin/i18n/messages/*.json` + `mobile-app/lib/l10n/*.arb`.
- **Logic / Data Hooks & Repositories (NEVER overwritten by a UI sync):** Firebase Auth/Firestore, API clients
  (`apiFetch`, Dio), `web-admin/lib/**`, `web-admin/stores/**`, `proxy.ts` and RBAC guards, validation/schemas,
  `mobile-app/lib/**/data/**`, `lib/core/{security,network,config,platform}/**`, `backend-api/**`,
  `packages/contracts/**`, `firebase/**`, and every test. A UI sync keeps these byte-for-byte.
- If a Stitch screen implies new behaviour (new endpoint/flow), report it as feature work; do not invent it.
