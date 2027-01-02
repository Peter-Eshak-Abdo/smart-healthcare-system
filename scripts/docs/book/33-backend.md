# Part III: Back End

## 3.11 Service Architecture and Directory Structure

The service is one Express 5 program written in TypeScript. A single program was preferred to several small services: the team is small, the modules share transactions, and one deployment is easier to observe. The borders between modules are kept inside the code instead.

```
TREE backend-api 3
```

`app.ts` builds the application from its dependencies: the database, Redis, the clock, the message sender, the keys. Tests pass replacements for these and then send real HTTP requests to the real routes. This is why most of the tests of the service check behaviour as a client sees it, and not internal functions.

[[table: request-chain | 0.4,1.8,4.1]] Path of a request
| No. | Step | Result when it fails |
|---|---|---|
| 1 | Request number, log entry without personal data | - |
| 2 | Security headers, permitted origins, body up to 1 MB | 403 or 413 |
| 3 | Minimum version of the client | 426, the application asks for an update |
| 4 | Token, account status, role, session epoch | 401 or 403 |
| 5 | Limit of 300 requests a minute for each user | 429 with a waiting time |
| 6 | Permission of the role | 403 `RBAC_FORBIDDEN` |
| 7 | Schema of body, query and path | 422 with the names of the fields |
| 8 | Relation to the patient, renewed proof | 403 with the exact reason |
| 9 | Business rule and storage in one transaction | 409 or 410 |
| 10 | Audit entry, then the answer | The answer is withheld if a sensitive action cannot be logged |

Every error has the form of RFC 9457 (Problem Details) [13], with a stable code such as `APPT_SLOT_TAKEN`. Clients translate the code; they never show the technical text. {tab:errors} lists the codes.

[[auto: errors | 0.5,2.0,3.9]] Error codes by HTTP status

**Workers.** Two loops run inside the service. The outbox worker sends queued messages and repeats after a failure with growing pauses. The reminder worker looks for due doses and visits. Each item is claimed in a transaction before it is sent, so that two running copies of the service never send a message twice. A daily task makes the backup and removes old notifications.

## 3.12 Database Schema, Security Rules and Data Access

### 3.12.1 Collections

[[table: collections | 1.3,3.6,1.5]] Collections by subject
| Group | Collections | Special protection |
|---|---|---|
| People and places | `users`, `patients`, `practitioners`, `doctors`, `pharmacists`, `paramedics`, `facilities`, `practitioner_facilities` | National ID and telephone encrypted |
| Medical | `medical_records`, `encounters`, `prescriptions`, `prescription_items`, `dispensations` | Notes and free text encrypted; prescription signed |
| Clinic | `doctor_schedules`, `appointments`, `booking_locks` | Reason of the visit encrypted |
| Medicines at home | `medication_schedules`, `dose_logs` | Name and dose encrypted |
| Consent and access | `access_grants`, `share_codes`, `consents`, `devices`, `passkeys`, `biometric_templates` | Face template transformed |
| Emergency | `emergency_sessions`, `emergency_contacts` | Contacts encrypted |
| Reference | `drug_reference`, `drug_interactions`, `icd10_reference`, `allergens_reference`, `specialties_reference` | Public knowledge |
| AI | `assistant_sessions`, `ai_cache`, `ai_usage_metrics` | Conversations encrypted |
| Messages | `notifications`, `push_tokens`, `outbox_events` | No medical words; removed after 90 days |
| Backup | `backups`, `backup_chunks` | File encrypted |
| Operation | `system_logs`, `audit_meta`, `security_flags`, `pending_approvals`, `idempotency_keys`, `verify_sessions`, `dispense_leases` | Audit entries linked by hashes |
| Profile and devices | `user_profiles`, `user_photos`, `sign_ins` | Address and National ID encrypted; no IP address kept |
| Team and queue | `staff_members`, `clinic_settings`, `clinic_leaves`, `queue_entries`, `formularies` | Names of walk-in patients encrypted |
| Money | `payments`, `payment_ledger`, `payment_refs`, `payment_proofs`, `payment_keys`, `payment_credits`, `payment_config`, `patient_standing` | Ledger lines linked by hashes; screenshots encrypted |
| Pharmacy | `pharmacy_settings`, `pharmacy_stock`, `pharmacy_orders`, `pharmacy_shifts`, `pos_connections`, `pos_keys`, `pos_deliveries` | Addresses encrypted; only a hash of a key |
| Measurements | `vitals`, `lab_reports`, `lab_report_parts` | Values and files encrypted |

Composite indexes support the queries that filter by one field and sort by another. They are part of the repository and must be deployed before the code that needs them; otherwise Firestore refuses the query. The deployment instructions state this order.

### 3.12.2 Security rules

The rules file protects the database against a client that talks to it directly, for example with the public web configuration copied from the page. All writing is refused, and so is reading of medical collections. A signed-in user can read only the own profile document and public reference lists. Only the service, which uses an administrative account, reaches the data. The rules are tested in the emulator. This is a second wall: if a mistake opened a route, the rules would not help, and if a mistake opened the rules, the encrypted fields would remain unreadable.

### 3.12.3 Transactions where two people can collide

[[table: collisions | 1.9,4.5]] Concurrent actions and their protection
| Case | Protection |
|---|---|
| Two patients, one time | One lock document for each doctor and day, and one for each patient. A transaction reads both, compares the times and writes both. The second transaction is repeated by Firestore and then sees the first |
| Two pharmacies, one prescription | Remaining quantities are read and written in one transaction. A five-minute reservation warns the second pharmacist early |
| Two doctors, one share code | The code is read again inside the transaction |
| A repeated press or a lost answer | The client sends an `Idempotency-Key`; the first answer is kept for 24 hours and returned again |
| Two servers, one reminder | The dose is claimed before sending |
| Two patients, the last pack | The pack is reserved in the transaction of the order |
| A message of the payment company arrives twice | The number of the transaction is stored with the payment; the second changes nothing |
| Two requests, one right to a follow-up visit | The right is read again inside the transaction of the booking |
| Two "extend" requests in an emergency | One extension is granted; the other receives a conflict |

Uniqueness deserves a remark. Firestore has no unique constraint. A check followed by a write leaves a gap in which a second request can pass. The lock documents close this gap, because both requests write to the same document, and the database then forces an order.

### 3.12.4 Field encryption

Sensitive fields end with `_enc`. Each value is encrypted with AES-256-GCM under a master key from the environment and with a new random initial value, so that equal texts give different results. Additional authenticated data contains the collection, the field and the document. A value that somebody copies from one patient to another can therefore not be decrypted. Master keys have identifiers, and each stored value names its key. After a change of key, old values stay readable, and a command encrypts them again with the new one.

A National ID must be searchable although it is encrypted. A second field stores an HMAC of the number with a separate secret. The search computes the same HMAC and compares. A plain hash would not do: only a few billion numbers are possible, and a computer tries them all in minutes.

## 3.13 API Reference

All paths begin with `/v1`. A client sends the token of Firebase in the header `Authorization`, its version in `X-Client`, and the language in `Accept-Language`. The tables were generated from the OpenAPI description, which a test compares with the running routes.

### 3.13.1 Accounts and sign-in

[[auto: api-auth | 2.4,4.1]] Operations: accounts and sign-in

[[json: register]] **Registration of a pharmacist.** The answer has the state `pending_verification`; the account cannot do anything until the licence is approved.

[[json: register-duplicate]] **The same address again.** The answer names the field, so that the form can mark it.

[[json: me]] **Profile of the signed-in user,** read by both clients after sign-in:

### 3.13.2 Patient, sharing and biometrics

[[auto: api-patient | 2.4,4.1]] Operations: patient record, access and face data

[[json: critical-info]] **Critical facts of the patient:**

### 3.13.3 Appointments and medicines at home

[[auto: api-appointments | 2.4,4.1]] Operations: appointments and medicines

[[json: book]] **Booking a time:**

### 3.13.4 Doctor and prescriptions

[[auto: api-doctor | 2.4,4.1]] Operations: doctor and prescriptions

[[json: rx-check]] **Checking a medicine for a patient who is allergic to penicillin.** The answer explains the danger in both languages and says whether signing is possible:

### 3.13.5 Pharmacy

[[auto: api-pharmacy | 2.4,4.1]] Operations: pharmacy

[[json: verify-forged]] **A pickup code with one changed character:**

[[json: verify]] **The genuine code:**

### 3.13.6 Emergency

[[auto: api-emergency | 2.4,4.1]] Operations: emergency

[[json: emergency]] **Identification by National ID.** A reason is compulsory and is stored:

[[json: emergency-profile]] **The critical profile of this session:**

### 3.13.7 Assistant and AI functions

[[auto: api-ai | 2.4,4.1]] Operations: assistant and AI

[[json: assistant]] **A message with danger signs.** The answer came from the rules; no model was asked:

### 3.13.8 Notifications

[[auto: api-notifications | 2.4,4.1]] Operations: notifications

### 3.13.9 Administration

[[auto: api-admin | 2.4,4.1]] Operations: administration

[[json: audit]] **Checking the audit chain:**

### 3.13.10 Clinic, payments, orders and measurements

[[auto: api-clinic | 2.4,4.1]] Operations: clinic and team

[[auto: api-payments | 2.4,4.1]] Operations: payments

[[auto: api-orders | 2.4,4.1]] Operations: pharmacy orders, stock and tills

[[auto: api-record | 2.4,4.1]] Operations: measurements, reports and own profile

### 3.13.11 System and reference data

[[auto: api-system | 2.4,4.1]] Operations: system and reference data

## 3.14 Cryptographic Prescription Security

### 3.14.1 Why a signature

A prescription passes through hands that do not know each other. The pharmacist must be able to answer: who wrote this, and is it unchanged? A password or a database lookup answers only for somebody who trusts the server and is connected to it. A digital signature answers for everybody who holds the public key, even without a connection.

Ed25519 [14] was chosen over RSA and ECDSA for three reasons. A signature has only 64 bytes, which keeps a QR code small enough for a weak camera. The scheme is deterministic: it needs no random number at signing, and bad random numbers have broken ECDSA systems in the past. And it is fast (see {tab:benchmark-speed}).

### 3.14.2 Signing

1. The service runs the medicine check again. The result shown on the doctor's screen is not trusted.
2. It builds a document with the number, the patient, the doctor and licence, the medicines with doses and quantities, and the dates.
3. The document is written in canonical form (RFC 8785 [15]): keys in a fixed order, no extra spaces, one notation for numbers. The same content always gives the same bytes.
4. The bytes are signed. The signature and the key identifier are stored with the prescription.

### 3.14.3 Pickup code

The patient does not show the prescription itself but a pickup code. It contains the number of the prescription, a random value and an end, ten minutes later. It is signed as well and has the prefix `SH1.` The service remembers used codes, so that a photographed code is worthless after the first use. The patient needs a renewed proof of identity to create it.

### 3.14.4 Verification

The pharmacist's client checks the signature itself with the public keys from `/v1/.well-known/rx-jwks.json`. A forged code is thus recognised before anything is sent. The server then repeats the check, and adds what only it can know: whether the code was used, whether the prescription was cancelled or has expired, and what quantity remains. Without a network the pharmacist sees "genuine, state unknown" and dispensing stays blocked, since a genuine prescription may have been dispensed elsewhere an hour ago.

### 3.14.5 Change of keys

A new key pair receives a new identifier and becomes the signing key. The old public key stays in the list. Prescriptions signed before remain valid, and a compromised key can be removed from the list, which invalidates everything it signed.

The signature proves integrity and origin from our service. It is **not** a qualified signature under the Egyptian law on electronic signatures (Law 15/2004), because our key was not certified by a licensed provider.

## 3.15 OTP Verification and Password Reset

One-time codes are used at the pharmacy when a patient has no code to show. The pharmacist types the number of the paper prescription and asks for a code. The service creates six random digits, stores them in Redis for five minutes together with the prescription, and sends them to the patient. Three codes may be requested in 15 minutes and five wrong attempts are allowed. The comparison takes the same time for each wrong code, so that the time of the answer gives no hint. A correct code is deleted at once.

The code travels by SMS through a provider that the owner configures. In the demonstration no provider is connected, so that this path was tested only with a replacement for it; the pickup code on the phone and the code on the paper copy do not need SMS.

[[table: codes | 1.7,1.2,1.3,2.2]] Codes and their limits
| Code | Valid for | Wrong attempts | After use |
|---|---|---|---|
| Pharmacy one-time code | 5 minutes | 5 | Deleted |
| Share code for a doctor | 15 minutes | 5 in 15 minutes | Turned into a grant |
| Pickup code | 10 minutes | Signature check | Remembered as used |
| Password reset link | 1 hour | - | Invalid |
| Step-up proof | 5 minutes | Limited by account | Bound to one purpose |

**Password reset.** The user gives the email address, and Firebase sends a link in the language of the page. The page answers "if this address has an account, a message is on its way" in both cases. After the change, Firebase refuses to renew older sessions; a token that was already issued ends within the hour. Passwords are never seen by our service.

## 3.16 Push Notification Architecture

### 3.16.1 Inbox first

A push message can be lost: the phone is off, the browser blocks messages, the free server sleeps. For this reason the inbox in the database is the source of truth, and a push message only announces it. The entry is written in the same batch as the change that caused it. The bell asks for new entries every 45 seconds and after each push. {fig:sequence-notification} shows the way of one message.

![sequence-notification](diagrams/sequence-notification.png) Sequence diagram: a notification in the three states of a client

### 3.16.2 Three states

[[table: push-states | 1.2,2.6,2.6]] Behaviour in the three states
| State | Web | Application |
|---|---|---|
| Open | `onMessage` shows a toast; the bell counts up | `onMessage` refreshes the bell |
| Background | The service worker shows a system notification | The system shows the notification |
| Closed | The browser starts the service worker | The system shows it; `getInitialMessage` gives the target after the start |

### 3.16.3 Deep links

A message carries the target as a path. The client opens it only if it has the form of one of its own pages; a full address is ignored. An open window of the portal is reused instead of opening another. The role check of the page applies as always, so that a message can never open more than its reader may see.

[[auto: notifications | 1.3,1.5,2.7,1.0]] Notification texts and their targets

### 3.16.4 Life of a push address

A browser or phone receives an address (token) from Firebase. It is stored only after sign-in, under the user of the request, and stored again at each start since Firebase may change it. It is removed at sign-out, at suspension, and when Firebase reports that it no longer exists. If another person signs in on the same computer, the address moves to that account. The user is asked for permission after pressing a button that explains the purpose, never on the first visit.

## 3.17 Automated Backup and Disaster Recovery

### 3.17.1 Objectives

[[table: recovery | 1.8,1.4,3.2]] Recovery objectives
| Objective | Target | Measured |
|---|---|---|
| Recovery point (RPO) | 24 hours | A backup is made when the last one is older than 24 hours; it waits a day when it would use up the free reads |
| Recovery time (RTO) | 30 minutes, with a person and the keys at hand | 0.6 seconds for 918 documents on the emulator; not yet measured on the real project |

### 3.17.2 Making a backup

The service reads all collections except temporary ones, writes one line for each document, compresses the stream and encrypts it with AES-256-GCM. The key is derived from the master key. The file is divided into parts that fit into Firestore documents. Then the service reads it back, decrypts it and compares the numbers. Only a backup that passed this test is marked as good. Seven daily, four weekly and three monthly files are kept.

The file contains accounts but no passwords, since Firebase does not hand them out through this interface. After a complete loss, users would choose a new password by email.

### 3.17.3 Restoring

Restoring is a command and never a button. Without further options it changes nothing and reports what is missing or different. With `--apply` it adds missing records and leaves existing ones alone; replacing changed records needs one more option and the name of the project. The administrator's page can create, test and download a backup; a download needs a renewed proof of identity and is logged.

### 3.17.4 Practice

A backup that was never restored is a hope. A weekly job starts the emulators, fills them, makes a backup, deletes everything, restores it and compares all records, accounts and the audit chain. The first run in the cloud failed for want of a newer Java version, which is what a drill is for. One risk remains: the backups lie in the same project as the data, so one should be downloaded each week.
