## 2.3 Part 2: System Implementation

### 2.3.1 Logical modules

The repository is one workspace with four programs and two shared packages. {tab:code-size} gives the size of each part, counted from the source files without generated code.

[[auto: code-size | 3,1,1]] Size of the source code

The service is divided by subject and not by technical layer. Each module owns its routes, its rules and its part of the data. {tab:modules} lists them.

[[table: modules | 1.3,3.2,1.8]] Modules of the service
| Module | Responsibility | Main collections |
|---|---|---|
| `auth` | Registration, devices, passkeys, renewed proof, sign-out everywhere | `users`, `devices`, `passkeys` |
| `patients` | Own record, contacts, pickup codes, access log | `patients`, `medical_records`, `emergency_contacts` |
| `access` | Share codes and grants | `share_codes`, `access_grants` |
| `biometrics` | Face consent, enrolment, deletion | `biometric_templates`, `consents` |
| `appointments` | Hours, search, booking, queue | `doctor_schedules`, `appointments`, `booking_locks` |
| `doctor` | Patient list, chart, encounters | `encounters`, `medical_records` |
| `prescriptions` | Safety check, signing, cancelling | `prescriptions`, `prescription_items` |
| `pharmacy` | Verification, dispensing, fraud report | `dispensations`, `verify_sessions` |
| `medications` | Dose schedules and reminders | `medication_schedules`, `dose_logs` |
| `emergency` | Identification, profile, session | `emergency_sessions` |
| `assistant`, `ai` | Conversation, summaries, dictation, photos | `assistant_sessions`, `ai_cache` |
| `notifications` | Inbox and push addresses | `notifications`, `push_tokens` |
| `admin` | Licences, facilities, audit, health, backup | `pending_approvals`, `system_logs`, `backups` |
| `clinic`, `team` | Queue, days off, follow-up days, medicine list, staff and their rights | `queue_entries`, `clinic_settings`, `staff_members` |
| `payments` | State machine, ledger, receipts, payment company | `payments`, `payment_ledger` |
| `commerce` | Orders, stock, shifts, tills | `pharmacy_orders`, `pharmacy_stock`, `pos_keys` |
| `record` | Measurements, laboratory reports | `vitals`, `lab_reports` |
| `me`, `system`, `operations` | Profile, settings, health of the parts | `user_profiles` |
| `ref`, `health` | Medicines, diagnoses, allergens; health and public keys | reference collections |

The package `contracts` deserves a separate mention. Each request and answer is described once as a Zod schema. The service validates against it, the web portal takes its types from it, and the OpenAPI description is generated from it. A test fails when a route exists without a description. This removed a whole group of errors in which a client and the service disagree about a field name.

### 2.3.2 Tools and runtime environment

[[table: tools | 1.5,1.9,3]] Tools and services
| Purpose | Tool | Why it was chosen |
|---|---|---|
| Service | Node.js 24, Express 5, TypeScript 5.9 | One language for service and portal; strict types shared through contracts |
| Web portal | Next.js 16, React 19, Tailwind CSS 4 | Pages can be protected on the server; logical CSS properties support right to left |
| Application | Flutter 3, Riverpod, go_router | One code base for Android and web; good Arabic text shaping |
| Database | Cloud Firestore | Free plan, transactions, no server to maintain |
| Accounts | Firebase Authentication | Tested password storage, reset by email, second factor |
| Messages | OneSignal, Web Push, Firebase Cloud Messaging | Free; the second and third work without the first |
| Payment | Paymob, and a built-in test company | Egyptian cards and wallets, no monthly fee |
| Maps | OpenStreetMap with Leaflet and flutter_map | No key and no cost |
| Short-lived data | Redis (Upstash) | Expiry and atomic counters; the service falls back to memory on one server |
| Language models | Google Gemini, Groq | Free limits, two independent providers |
| Face models | YuNet and SFace with ONNX Runtime | Open licences; run on our own server, so no photo leaves it |
| Hosting | Vercel, Firebase Hosting, Render | Free plans, deployment from Git |
| Tests | Vitest, Testing Library, Playwright, flutter_test, Firebase emulators | All run without a cloud account |
| Design source | Google Stitch with a synchronisation script | Colours and fonts come from one file |
| Quality | ESLint, CodeQL, Dependabot, GitHub Actions | Run on each pull request |

{tab:versions} lists the important libraries with the versions that the project files require.

[[auto: versions | 2,1,0.7,2.8]] Important libraries and versions

### 2.3.3 Complete system requirements

The functional requirements in {tab:functional} are a selection of the 200 user stories that the team wrote and tracked. For each story the repository records the test that proves it; stories that were not built are marked there as gaps and are listed in section 5.2.

[[table: functional | 0.6,1.0,4.2,0.8]] Functional requirements
| No. | Role | Requirement | Priority |
|---|---|---|---|
| F01 | All | Register in two steps with validation next to each field; an address or number that is already used is explained | Must |
| F02 | All | Sign in, sign out on all devices, reset the password by email | Must |
| F03 | All | Use the system in Egyptian Arabic or English, in a dark, light or high-contrast theme | Must |
| F04 | All | Receive notifications in the page and as push messages that open the right page | Must |
| F05 | Patient | See blood type, allergies, illnesses and medicines; add an allergy | Must |
| F06 | Patient | Search for a doctor, book, move and cancel a visit; a taken time is refused | Must |
| F07 | Patient | Create a share code; see and end each doctor's access; see who opened the file | Must |
| F08 | Patient | Show a pickup code that is valid for ten minutes and once | Must |
| F09 | Patient | Receive dose reminders and record a dose as taken or skipped | Should |
| F10 | Patient | Ask the assistant in Egyptian Arabic; a danger sign leads to the emergency number at once | Must |
| F11 | Patient | Open the emergency card without internet | Must |
| F12 | Doctor | Publish hours, see the queue, start and finish a visit | Must |
| F13 | Doctor | Open a record only with a live grant | Must |
| F14 | Doctor | Record complaint, examination, diagnosis (ICD-10) and notes; dictate a draft | Must |
| F15 | Doctor | Have each medicine checked against allergies, medicines and illnesses | Must |
| F16 | Doctor | Sign, print and cancel a prescription | Must |
| F17 | Pharmacist | Verify a prescription by code, by paper number or by one-time code | Must |
| F18 | Pharmacist | Dispense all or part; never more than prescribed | Must |
| F19 | Pharmacist | Report a suspected forgery | Should |
| F20 | Crew | Identify by National ID, card or face; see the critical profile | Must |
| F21 | Crew | End or extend a session; call shared contacts | Must |
| F22 | Admin | Approve, refuse, suspend and restore practitioners | Must |
| F23 | Admin | Verify and export the audit log; review emergency openings and flags | Must |
| F24 | Admin | See the health of each part; create, test and download backups | Must |
| F25 | Patient | Book a follow-up only after a completed examination with the same doctor and within the doctor's days | Must |
| F26 | Patient | Pay by InstaPay, cash or card; receive a receipt that anybody can check | Must |
| F27 | Patient | Order medicines from a pharmacy and follow the delivery | Should |
| F28 | Patient | Record measurements and laboratory reports; have a report explained | Should |
| F29 | Patient | Speak to the assistant and hear the answer | Should |
| F30 | Patient | See every signed-in device and end one | Must |
| F31 | Secretary | Run the queue, take payments, enter days off; never see a record | Must |
| F32 | Pharmacy | Keep stock and dates, prepare orders, close a shift, connect a till | Should |
| F33 | Guest | Check a printed prescription without an account | Must |

[[table: nonfunctional | 0.6,1.3,3.2,1.5]] Non-functional requirements
| No. | Quality | Requirement | Verified by |
|---|---|---|---|
| N01 | Safety | Danger signs are recognised without a model and before any other step | Unit tests of the rules |
| N02 | Security | Every route checks sign-in, permission and content | Access tests, OpenAPI test |
| N03 | Privacy | No name, number or medical word in logs, push messages or error texts | Unit tests, review |
| N04 | Integrity | A changed prescription, card or audit entry is detected | Tamper tests |
| N05 | Consistency | No double booking, double dispensing or double use of a code | Concurrency tests |
| N06 | Availability | A failed outside service reduces a function and never stops the system | Failover tests, health page |
| N07 | Recovery | At most 24 hours of work can be lost; restore within 30 minutes | Weekly restore drill |
| N08 | Performance | Typical requests below half a second on a local server | Table of measurements, section 4.4 |
| N09 | Accessibility | Text contrast of at least 4.5 to 1; state never shown by colour alone | Contrast script |
| N10 | Responsive design | No sideways scrolling from 390 to 1440 pixels | Browser tests |
| N11 | Maintainability | Types, style and contracts are checked on each change | Continuous integration |

[[table: hardware | 1.7,2.3,2.4]] Hardware and software needed
| Who | Minimum | Recommended |
|---|---|---|
| Web user | Current Chrome, Edge, Firefox or Safari; screen from 390 pixels | Desktop with 1440 pixels for doctors and administrators |
| Android user | Android 7, camera for codes | Android 13 or later, fingerprint or face unlock |
| Pharmacist or crew | Camera on phone or computer | Phone with autofocus |
| Service | 1 processor core, 512 MB memory, Node.js 24 | 2 cores, 1 GB, Redis |
| Developer | 8 GB memory, Node.js 24, Java 21, Flutter 3 | 16 GB memory |
