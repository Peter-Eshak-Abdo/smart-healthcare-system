/** Mermaid sources, one per picture. Names of collections and routes are those in the code. */
export default {
  architecture: `flowchart TB
  subgraph C["Clients"]
    direction LR
    WEB["Web portal<br/>Next.js 16, React 19<br/>all eight roles"]
    APP["Patient site and Android app<br/>Flutter, one code base<br/>patient, pharmacist, paramedic"]
  end
  subgraph H["Hosting"]
    direction LR
    V["Vercel<br/>pages and /v1 proxy"]
    FH["Firebase Hosting<br/>static site, security headers"]
  end
  subgraph A["API service: Express 5, TypeScript, on Render"]
    direction LR
    MW["Middleware<br/>headers, limits, sign-in,<br/>permissions, validation"] --> MOD["Modules under /v1<br/>visits, prescriptions, clinic,<br/>payments, orders, emergency,<br/>record, administration"]
    MOD --> SEC["Security<br/>AES-256-GCM, Ed25519,<br/>linked audit log"]
    MOD --> AI["AI and rules<br/>red flags, drug safety,<br/>retrieval, vision, faces"]
    JOB["Workers<br/>messages, reminders, payment<br/>clock, daily backup"]
  end
  subgraph D["Data and outside services"]
    direction LR
    AUTH["Firebase<br/>Authentication"]
    FS[("Cloud Firestore<br/>72 collections")]
    RED[("Upstash Redis<br/>limits, one-time codes")]
    FCM["Push services<br/>OneSignal, browser (VAPID),<br/>Firebase Messaging"]
    PAY["Payment company<br/>Paymob"]
    TILL["Till of a pharmacy<br/>(optional)"]
    LLM["Gemini key pool,<br/>then Groq"]
  end
  WEB --> V
  APP --> FH
  V -->|HTTPS /v1| MW
  APP -->|HTTPS /v1| MW
  WEB -.->|sign-in only| AUTH
  APP -.->|sign-in only| AUTH
  MW --> AUTH
  MW --> RED
  SEC --> FS
  MOD --> FS
  AI -.->|only with consent,<br/>names removed| LLM
  JOB --> FCM
  JOB --> FS
  MOD -->|payment page| PAY
  PAY -.->|signed message| MW
  TILL -.->|own key| MW`,







  'sequence-registration': `sequenceDiagram
  autonumber
  actor U as New user
  participant W as Web or app
  participant A as API
  participant F as Firebase Auth
  participant D as Firestore
  U->>W: Role, name, email, password (step 1)
  U->>W: National ID or licence, consent (step 2)
  W->>A: POST /v1/auth/register
  A->>A: Rate limit, validate, check the National ID
  A->>D: Is the National ID already known?
  alt Email or National ID is taken
    A-->>W: 409 with a clear message
    W-->>U: Offer sign-in or password reset
  else New
    A->>F: Create user, set role claim
    A->>D: users, patients or practitioners, audit entry
    A-->>W: 201
    W->>F: Sign in
    F-->>W: ID token
    W->>A: GET /v1/me with the token
    A-->>W: Role and state
    Note over W,A: Only now is the push token sent
    W->>A: Save the push token
    W-->>U: Dashboard, or "waiting for approval"
  end`,

  'sequence-booking': `sequenceDiagram
  autonumber
  actor P as Patient
  participant W as Web or app
  participant A as API
  participant D as Firestore
  participant O as Outbox worker
  participant M as FCM
  P->>W: Choose doctor and day
  W->>A: Ask for free times
  A-->>W: Free times
  P->>W: Confirm
  W->>A: Book, with an idempotency key
  A->>D: Transaction: lock doctor and patient day
  alt Time taken or patient has a clash
    A-->>W: 409, choose another time
  else Free
    A->>D: Appointment, inbox entries and outbox events together
    A-->>W: 201 confirmed
    O->>D: Claim the event
    O->>M: Title, text and link, no medical words
    M-->>P: In the foreground: toast and bell
    M-->>P: In the background: system message
    P->>W: Tap
    W-->>P: The appointments page opens
  end`,

  'sequence-prescription': `sequenceDiagram
  autonumber
  actor D as Doctor
  participant A as API
  participant S as Safety engine
  participant K as Signer
  actor P as Patient
  actor F as Pharmacist
  D->>A: Check these medicines
  A->>S: Allergies, interactions, illnesses, duplicates
  S-->>D: Alerts by severity
  D->>A: Sign, with reasons for warnings
  A->>S: Check again on the server
  A->>K: Canonical JSON, Ed25519
  K-->>A: Signature and key id
  A-->>P: Message: prescription ready
  P->>A: Confirm identity, ask for a pickup code
  A-->>P: Signed code, 10 minutes, one use
  F->>A: Scan the code
  A->>K: Verify code and prescription
  alt Altered, expired or used
    A-->>F: 401 not valid, no details
    A->>A: If altered: audit entry
  else Genuine
    A-->>F: Medicines and what remains
    F->>A: Reserve, then dispense
    A->>A: Transaction updates the quantities
    A-->>P: Message, dose times created
  end`,

  'sequence-emergency': `sequenceDiagram
  autonumber
  actor E as Paramedic
  participant A as API
  participant B as Face engine
  participant D as Firestore
  participant L as Audit log
  actor P as Patient
  actor X as Administrator
  E->>A: Reason and one of: National ID, card, face
  alt National ID
    A->>D: Look up the blind index
  else Card QR
    A->>A: Verify the Ed25519 signature
  else Face
    A->>B: One photo
    B->>D: Compare with enrolled templates
    B-->>A: Score and band
  end
  A->>D: Open a session, 60 minutes
  A->>L: EMERGENCY_SESSION_OPENED
  A-->>P: Message: your profile was opened
  E->>A: Open the profile
  A-->>E: Blood type, allergies, illnesses, medicines
  opt More time
    E->>A: Extend once, 30 minutes
  end
  E->>A: Close
  X->>A: Review: appropriate or not
  A->>L: Decision`,

  'sequence-assistant': `sequenceDiagram
  autonumber
  actor P as Patient
  participant A as API
  participant R as Red-flag rules
  participant K as Knowledge base
  participant G as Gemini key pool
  participant Q as Groq
  participant V as Reply checker
  P->>A: Symptoms in Arabic or English
  A->>A: Consent? Remove names and numbers
  A->>R: Check the message and the conversation
  alt Danger sign
    R-->>P: Call 123 now. No model is asked
  else No danger sign
    A->>K: Find three passages (BM25 and vectors)
    A->>G: Question with passages, first free key
    alt Quota used up or key refused
      G-->>A: 429 or 403
      A->>G: Next key, blocked key rests
    end
    alt All keys fail
      A->>Q: Same question
    end
    A->>V: Diagnosis, medicine or dose named?
    alt Not allowed, or no provider
      V-->>P: Safe answer from our own texts
    else Allowed
      V-->>P: Level, specialty, warning signs
    end
  end`,

  'sequence-backup': `sequenceDiagram
  autonumber
  participant J as Daily job
  participant A as API
  participant D as Firestore
  actor X as Administrator
  actor O as Operator
  J->>A: Last backup older than 24 hours?
  A->>D: Read all lasting collections and accounts
  A->>A: NDJSON, compress, AES-256-GCM
  A->>D: Save the parts and the SHA-256
  A->>D: Read back and compare
  A->>D: Keep 7 daily, 4 weekly, 3 monthly
  X->>A: Test or download, password again
  A-->>X: Encrypted file
  Note over X,O: Keys are kept apart from the file
  O->>O: Stop the API
  O->>A: restore --file (dry run)
  A-->>O: What would change
  O->>A: restore --file --apply
  A->>D: Write what is missing
  O->>D: Compare counts, check the audit chain
  O->>O: Start the API`,

  'state-prescription': `stateDiagram-v2
  direction LR
  [*] --> pending: signed
  pending --> partially_dispensed: a part is given
  pending --> dispensed: all is given
  partially_dispensed --> dispensed: the rest is given
  pending --> cancelled: doctor, with a reason
  pending --> expired: date passed
  partially_dispensed --> expired: date passed
  dispensed --> [*]
  cancelled --> [*]
  expired --> [*]`,

  'state-appointment': `stateDiagram-v2
  direction LR
  [*] --> booked
  booked --> checked_in: patient arrives
  checked_in --> in_consultation: doctor starts
  in_consultation --> completed: doctor ends
  booked --> cancelled
  checked_in --> cancelled
  booked --> no_show
  checked_in --> no_show
  completed --> [*]
  cancelled --> [*]
  no_show --> [*]`,

  'ai-pipeline': `flowchart TB
  M["Message from the patient"] --> C{{"Consent given?"}}
  C -->|no| N["Ask for consent.<br/>Danger signs are still checked"]
  C -->|yes| R{{"1. Red-flag rules, Arabic and English"}}
  R -->|danger| E["Call 123<br/>fixed text, no model"]
  R -->|no danger| X["2. Remove names, phone numbers, IDs"]
  X --> H{{"3. Asked before?"}}
  H -->|yes| Z["Answer to the patient"]
  H -->|no| K["4. Search our knowledge base<br/>BM25 and stored vectors"]
  K --> G["5. Gemini, key by key"]
  G -->|all keys used up| Q["Groq"]
  G --> V{{"6. Reply checker"}}
  Q --> V
  V -->|"names a diagnosis,<br/>medicine or dose"| S["Safe text of our own"]
  Q -->|no answer| S
  V -->|allowed| Z
  S --> Z`,



  'erd-overview': `erDiagram
  direction LR
  USERS ||--o| PATIENTS : "is a"
  USERS ||--o| PRACTITIONERS : "is a"
  PRACTITIONERS }o--|{ FACILITIES : "works at"
  PATIENTS ||--o{ APPOINTMENTS : "books"
  PATIENTS ||--o{ ENCOUNTERS : "visits"
  PATIENTS ||--o{ MEDICAL_RECORDS : "has"
  PATIENTS ||--o{ ACCESS_GRANTS : "gives"
  PATIENTS ||--o{ EMERGENCY_SESSIONS : "is opened in"
  PATIENTS ||--o{ MEDICATION_SCHEDULES : "follows"
  PRACTITIONERS ||--o{ APPOINTMENTS : "receives"
  PRACTITIONERS ||--o{ ENCOUNTERS : "records"
  ENCOUNTERS ||--o{ PRESCRIPTIONS : "leads to"
  PRESCRIPTIONS ||--|{ PRESCRIPTION_ITEMS : "contains"
  PRESCRIPTIONS ||--o{ DISPENSATIONS : "filled by"
  MEDICATION_SCHEDULES ||--o{ DOSE_LOGS : "produces"`,

  'erd-identity': `erDiagram
  USERS ||--o| PATIENTS : "is a"
  USERS ||--o| PRACTITIONERS : "is a"
  PRACTITIONERS }o--|{ FACILITIES : "works at"
  USERS ||--o{ PASSKEYS : "registers"
  USERS {
    string id PK
    string role
    string status
    int session_epoch
    string full_name
    string phone_enc
  }
  PATIENTS {
    string id PK
    string mrn UK
    string id_document_blind_index UK
    string id_document_number_enc
    string date_of_birth
    string blood_type
  }
  PRACTITIONERS {
    string id PK
    string practitioner_type
    string license_number
    string license_status
    array facility_ids FK
  }
  FACILITIES {
    string id PK
    string type
    string name
    bool is_active
  }
  PASSKEYS {
    string id PK
    string user_id FK
    string public_key_b64
    int counter
  }`,

  'erd-consent': `erDiagram
  PATIENTS ||--o{ CONSENTS : "gives"
  PATIENTS ||--o{ EMERGENCY_CONTACTS : "names"
  PATIENTS ||--o| BIOMETRIC_TEMPLATES : "enrols"
  PATIENTS ||--o{ ACCESS_GRANTS : "allows"
  CONSENTS {
    string id PK
    string patient_id FK
    string type
    string version
    bool granted
  }
  EMERGENCY_CONTACTS {
    string id PK
    string patient_id FK
    string full_name_enc
    string phone_enc
    int priority
    bool share_with_emergency
  }
  BIOMETRIC_TEMPLATES {
    string id PK
    string patient_id FK
    array transformed_vector
    int key_version
    string status
  }
  ACCESS_GRANTS {
    string id PK
    string patient_id FK
    string doctor_id FK
    string scope
    string status
    string expires_at
  }`,

  'erd-clinical': `erDiagram
  PATIENTS ||--o{ APPOINTMENTS : "books"
  DOCTORS ||--o{ APPOINTMENTS : "receives"
  DOCTORS ||--|| DOCTOR_SCHEDULES : "publishes"
  PATIENTS ||--o{ ENCOUNTERS : "has"
  PATIENTS ||--o{ MEDICAL_RECORDS : "has"
  APPOINTMENTS {
    string id PK
    string patient_id FK
    string doctor_id FK
    string starts_at
    string status
    int queue_number
  }
  ENCOUNTERS {
    string id PK
    string patient_id FK
    string doctor_id FK
    string visibility
    string notes_internal_enc
    array diagnoses
  }
  MEDICAL_RECORDS {
    string id PK
    string patient_id FK
    string kind
    string severity
    string source
  }`,

  'erd-prescription': `erDiagram
  ENCOUNTERS ||--o{ PRESCRIPTIONS : "leads to"
  PRESCRIPTIONS ||--|{ PRESCRIPTION_ITEMS : "contains"
  PRESCRIPTIONS ||--o{ DISPENSATIONS : "is filled by"
  DRUG_REFERENCE ||--o{ PRESCRIPTION_ITEMS : "describes"
  PRESCRIPTIONS {
    string id PK
    string rx_number UK
    string encounter_id FK
    string status
    string signature_b64
    string signature_kid
    string expires_at
  }
  PRESCRIPTION_ITEMS {
    string id PK
    string prescription_id FK
    string drug_id FK
    string dose
    int duration_days
    int quantity_prescribed
  }
  DISPENSATIONS {
    string id PK
    string prescription_id FK
    string pharmacy_id FK
    string pharmacist_id FK
    array items
  }
  DRUG_REFERENCE {
    string id PK
    string brand_name
    string generic_name
  }`,

  'erd-medication': `erDiagram
  PATIENTS ||--o{ MEDICATION_SCHEDULES : "follows"
  MEDICATION_SCHEDULES ||--o{ DOSE_LOGS : "produces"
  USERS ||--o{ NOTIFICATIONS : "reads"
  USERS ||--o{ PUSH_TOKENS : "receives on"
  NOTIFICATIONS ||--|| OUTBOX_EVENTS : "is sent by"
  MEDICATION_SCHEDULES {
    string id PK
    string patient_id FK
    string name_enc
    array times
    string next_due_at
  }
  DOSE_LOGS {
    string id PK
    string schedule_id FK
    string due_at
    string status
  }
  NOTIFICATIONS {
    string id PK
    string user_id FK
    string template
    string read_at
  }
  PUSH_TOKENS {
    string id PK
    string user_id FK
    string token
    string platform
  }
  OUTBOX_EVENTS {
    string id PK
    string user_id FK
    string channel
    string status
    int attempts
  }`,

  'erd-operations': `erDiagram
  USERS ||--o{ EMERGENCY_SESSIONS : "opens"
  USERS ||--o{ SYSTEM_LOGS : "causes"
  AUDIT_META ||--|| SYSTEM_LOGS : "points to the last"
  BACKUPS ||--|{ BACKUP_CHUNKS : "is stored in"
  USERS ||--o{ BACKUPS : "makes"
  EMERGENCY_SESSIONS {
    string id PK
    string paramedic_id FK
    string patient_id FK
    string method
    string reason_code
    string review_status
  }
  SYSTEM_LOGS {
    int seq UK
    string actor_id FK
    string action
    string prev_hash
    string entry_hash
  }
  AUDIT_META {
    string id PK
    int seq
    string last_hash
  }
  BACKUPS {
    string id PK
    string started_at
    int size_bytes
    string sha256
    string status
  }
  BACKUP_CHUNKS {
    string backup_id FK
    int seq
  }`,

  'journey-web-entry': `flowchart TB
  L["Landing page"] --> SU["Sign up, two steps"]
  L --> SI["Sign in"]
  SI -.->|forgotten password| FP["Email with a link"]
  FP --> SI
  SU -->|patient| R
  SU -->|staff| WA["Waiting for approval"]
  WA -->|administrator approves| SI
  SI --> R{"Role"}
  R --> PD["Patient dashboard"]
  R --> DD["Doctor dashboard"]
  R --> FD["Pharmacy desk"]
  R --> ED["Emergency desk"]
  R --> AD["Admin overview"]`,

  'journey-web-patient': `flowchart TB
  PD["Patient dashboard<br/>3D health card"] --> A["Appointments"]
  PD --> B["Prescriptions"]
  PD --> C["Medicines"]
  PD --> D["Assistant"]
  PD --> E["Emergency card"]
  PD --> F["Pharmacy orders"]
  PD --> G["Measurements<br/>and lab reports"]
  A --> A1["Search a doctor"] --> A2["Choose a time"] --> A3["Confirmed"]
  B --> B1["Read each medicine"] --> B2["Confirm identity"] --> B3["Pickup code,<br/>10 minutes"]
  C --> C1["Set dose times"] --> C2["Prices and<br/>alternatives"]
  D --> D1["Agree to AI"] --> D2["Describe symptoms"] --> D3["Level and<br/>specialty"]
  D3 -->|book this specialty| A1
  E --> E1["Print or show<br/>the QR"]
  A3 --> P1["Pay: InstaPay, cash<br/>or card"]
  F --> F1["Cart from a<br/>prescription"] --> F2["Delivery or<br/>pickup"] --> P1
  P1 --> P2["Receipt with<br/>a QR check"]
  G --> G1["Chart, explanation<br/>in plain words"]`,

  'journey-web-staff': `flowchart TB
  DD["Doctor dashboard"] --> D1["Waiting list"] --> D2["Patient record"] --> D3["Visit and diagnosis"] --> D4["Signed prescription"]
  FD["Pharmacy desk"] --> F1["Scan or type a code"] --> F2["Verified medicines"] --> F3["Dispense"] --> F4["History"]
  ED["Emergency desk"] --> E1["ID, card or face"] --> E2["Critical profile"] --> E3["Call a contact"] --> E4["Close the session"]
  SD["Secretary desk"] --> S1["Queue and walk-ins"] --> S2["Payments"] --> S3["Days off"]
  MD["Pharmacy manager<br/>and staff"] --> M1["Orders"] --> M2["Stock and dates"] --> M3["Shift and cash"] --> M4["Connection<br/>to a till"]
  AD["Admin overview"] --> A1["Approvals"] --> A2["Audit log"] --> A3["Emergency reviews"] --> A4["System and backups"]`,

  'journey-mobile': `flowchart TB
  O["Open the app"] --> S{"Signed in?"}
  O -.->|no internet| OC["Emergency card<br/>works offline"]
  S -->|no| L["Sign in or sign up"]
  S -->|yes| R{"Role"}
  L --> R
  R -->|patient| H["Home, health card"]
  R -->|pharmacist| PS["Scan a prescription"]
  R -->|paramedic| ES["Find a patient"]
  R -->|doctor, secretary,<br/>pharmacy team, admin| W["Button to the<br/>web portal"]
  PS --> P1["Verified medicines"] --> P2["Dispense"]
  ES --> E1["Critical profile"] --> E2["Close the session"]`,

  'journey-mobile-patient': `flowchart LR
  N["Message on the phone"] -->|tap| H3
  N -->|tap| H4
  N -->|tap| H5
  H["Home"] --> H1["History"]
  H --> H2["Assistant"]
  H --> H3["Appointments"]
  H --> H4["Medicines"]
  H --> H5["Prescriptions"]
  H --> H6["Profile"]
  H --> H7["Orders and<br/>payments"]
  H --> H8["Measurements<br/>and lab reports"]
  H1 --> I1["Hide a visit"]
  H2 --> I2["Call 123 or<br/>book a doctor"]
  H3 --> I3["Book, move,<br/>cancel"]
  H4 --> I4["Mark a dose<br/>as taken"]
  H5 --> I5["Pickup code"]
  H6 --> I6["Contacts and<br/>signed-in devices"]
  H7 --> I7["Pay and follow<br/>the delivery"]
  H8 --> I8["Chart and<br/>explanation"]`,

  'deployment': `flowchart TB
  DEV["Developer, feature branch"] --> PR["Pull request"] --> CI{"GitHub Actions<br/>types, lint, tests,<br/>contracts, CodeQL"}
  CI -->|red| DEV
  CI -->|green| MAIN["Merge to main"]
  MAIN --> VER["Vercel builds<br/>the web portal"]
  MAIN --> REN["Render builds<br/>the API"]
  VER --> FB["Flutter web, rules and indexes<br/>go to Firebase"]
  REN --> FB
  FB --> E2E["Playwright on both live sites"]
  E2E -->|a test fails| DEV
  E2E -->|all pass| OK["Release"]`,

  failover: `flowchart TB
  Q["Question that passed the rules,<br/>names and numbers removed"] --> K{"Is a key free<br/>for the best model?"}
  K -->|yes| G["Gemini 3.5 Flash-Lite<br/>with this key"]
  G -->|limit, refusal<br/>or fault| R["Rest the key if it is to blame:<br/>per minute: about one minute<br/>per day: until midnight Pacific<br/>refused: one hour"]
  R -->|next key| K
  K -->|no key left| M["Smaller model:<br/>Gemini 3.1 Flash-Lite"]
  M -->|no key left| GR["Other provider:<br/>Groq gpt-oss-20b"]
  GR -->|failure| L["Answer from our own<br/>rules and data"]
  G -->|answer| V{"Reply rules"}
  M -->|answer| V
  GR -->|answer| V
  V -->|breaks a rule| L
  V -->|passes| P["Patient reads the answer"]
  L --> P`,

  'sequence-notification': `sequenceDiagram
  autonumber
  participant H as Module, for example prescriptions
  participant D as Firestore
  participant W as Outbox worker
  participant F as OneSignal, browser push or Firebase
  participant B as Browser or phone
  actor U as User
  H->>D: Change, inbox entry and queued message in one batch
  W->>D: Claim the queued message
  W->>D: Read the push addresses of this user
  W->>F: Title, text and target page, no medical words
  alt Open
    F->>B: onMessage
    B->>U: Toast, and the bell counts up
  else Background
    F->>B: Service worker or system
    B->>U: System notification
  else Closed
    F->>B: Service worker or system starts
    B->>U: System notification
  end
  U->>B: Tap
  B->>B: Open the page
  B->>H: Mark as read
  F-->>W: This address no longer exists
  W->>D: Delete the address`,

  'test-levels': `flowchart TB
  E["Browser journeys, Playwright<br/>eight roles, desktop and phone, both sites"]
  I["API tests, Vitest and Supertest<br/>real routes on an in-memory database"]
  C["Component and widget tests<br/>Testing Library, flutter_test"]
  U["Unit tests<br/>rules, signatures, encryption, time"]
  S["Static checks<br/>types, ESLint, contracts, contrast, CodeQL"]
  E --- I --- C --- U --- S`,

  'state-payment': `stateDiagram-v2
  [*] --> AwaitingProof: InstaPay
  [*] --> AtDesk: cash
  [*] --> AtCompany: card, wallet, Fawry
  AwaitingProof --> AwaitingVerification: proof sent
  AwaitingProof --> Expired: 30 minutes
  Expired --> AwaitingVerification: late proof
  AwaitingVerification --> Reconciliation: no answer
  Reconciliation --> Confirmed: accepted
  AwaitingVerification --> Confirmed: accepted
  AwaitingVerification --> PartlyPaid: too little
  PartlyPaid --> Confirmed: rest paid
  AwaitingVerification --> Failed: rejected
  AtDesk --> Confirmed: money taken
  AtCompany --> Confirmed: signed message
  AtCompany --> Failed: refused
  Confirmed --> RefundPending: cancelled or too much
  RefundPending --> Refunded: sent back
  Confirmed --> Disputed: patient objects`,

  'state-order': `stateDiagram-v2
  [*] --> Placed
  Placed --> Verified: pharmacist checks signature and stock
  Verified --> Preparing
  Preparing --> ReadyForPickup: pickup
  Preparing --> OutForDelivery: delivery
  ReadyForPickup --> Delivered: handed over
  OutForDelivery --> Delivered: given
  OutForDelivery --> DeliveryFailed: no one
  DeliveryFailed --> OutForDelivery: again, 3 at most
  OutForDelivery --> CashRefused: not paid at the door
  Placed --> Cancelled
  Verified --> Cancelled
  Delivered --> [*]
  Cancelled --> [*]: packs go back to the shelf`,

  'sequence-payment': `sequenceDiagram
  autonumber
  actor P as Patient
  participant W as Web or app
  participant A as API
  participant G as Paymob
  participant D as Firestore
  P->>W: Pay by card
  W->>A: Start, with an idempotency key
  A->>A: Price from the doctor's fee, never from the browser
  A->>G: Intention: amount, signed order number, addresses
  G-->>A: Client secret
  A-->>W: Address of the payment page
  P->>G: Card data, only there
  par Message from server to server
    G->>A: Result with HMAC-SHA512
    A->>A: Compare the HMAC, company, amount, order number
    A->>D: Transaction: payment, ledger line, receipt
  and Way back of the browser
    G-->>W: /payment/callback with signed fields
    W->>A: What is the state?
    A-->>W: Verified, waiting or failed
  end
  opt No message after some minutes
    A->>G: Ask for the state of this order
    G-->>A: Result, booked once only
  end
  W-->>P: Receipt, or try again, InstaPay or cash`,

  'erd-payments': `erDiagram
  PATIENTS ||--o{ PAYMENTS : "owes"
  PAYMENTS ||--|{ PAYMENT_LEDGER : "is written in"
  PAYMENTS ||--o{ PAYMENT_PROOFS : "is proven by"
  PAYMENTS ||--o{ PAYMENT_REFS : "uses once"
  PATIENTS ||--o{ PAYMENT_CREDITS : "keeps"
  PAYMENTS {
    string id PK
    string subject_type
    string subject_id FK
    string payer_id FK
    string method
    string status
    int due_pt
    int paid_pt
    array transfers
  }
  PAYMENT_LEDGER {
    string id PK
    string payment_id FK
    string type
    int amount_pt
    string prev_hash
    string hash
  }
  PAYMENT_PROOFS {
    string id PK
    string payment_id FK
    string image_enc
  }
  PAYMENT_REFS {
    string id PK
    string payment_id FK
  }
  PAYMENT_CREDITS {
    string id PK
    string patient_id FK
    int balance_pt
  }`,

  'erd-commerce': `erDiagram
  FACILITIES ||--o{ PHARMACY_STOCK : "keeps"
  PATIENTS ||--o{ PHARMACY_ORDERS : "places"
  FACILITIES ||--o{ PHARMACY_ORDERS : "fills"
  PRESCRIPTIONS |o--o{ PHARMACY_ORDERS : "is the basis of"
  PHARMACY_ORDERS ||--o| PAYMENTS : "is paid by"
  FACILITIES ||--o{ PHARMACY_SHIFTS : "counts cash in"
  PHARMACY_STOCK {
    string id PK
    string pharmacy_id FK
    string drug_id FK
    array batches
    int reserved
    int sell_price_pt
  }
  PHARMACY_ORDERS {
    string id PK
    string number UK
    string patient_id FK
    string payment_id FK
    array items
    string status
    string delivery_enc
    array timeline
  }
  PHARMACY_SHIFTS {
    string id PK
    string pharmacy_id FK
    string staff_id FK
    int opening_pt
    int cash_in_pt
    int counted_pt
  }
  `,

  'erd-clinic': `erDiagram
  USERS ||--o| CLINIC_SETTINGS : "sets"
  USERS ||--o{ STAFF_MEMBERS : "employs"
  USERS ||--o{ CLINIC_LEAVES : "takes"
  USERS ||--o{ QUEUE_ENTRIES : "sees"
  USERS ||--o| FORMULARIES : "prefers"
  CLINIC_SETTINGS {
    string id PK
    string queue_mode
    int follow_up_days
    int follow_up_limit
  }
  STAFF_MEMBERS {
    string id PK
    string employer_id FK
    array permissions
    boolean active
  }
  QUEUE_ENTRIES {
    string id PK
    string doctor_id FK
    string kind
    string name_enc
    string status
    string priority_reason
  }`,

  'erd-record': `erDiagram
  PATIENTS ||--o{ VITALS : "measures"
  PATIENTS ||--o{ LAB_REPORTS : "keeps"
  LAB_REPORTS ||--|{ LAB_REPORT_PARTS : "is stored in"
  USERS ||--o{ SIGN_INS : "is signed in at"
  VITALS {
    string id PK
    string patient_id FK
    string kind
    string at
    string data_enc
  }
  LAB_REPORTS {
    string id PK
    string patient_id FK
    string title_enc
    string explanation_enc
  }
  SIGN_INS {
    string id PK
    string user_id FK
    int auth_time
    string device
  }`,
};
