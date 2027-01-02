# Chapter 4: Deployment, Testing, Security and Performance

## 4.1 Final Deployed System Architecture

The design of section 2.2 became the deployment in {tab:deployed}. All parts run on free plans, which shaped several decisions.

[[table: deployed | 1.5,2.7,2.3]] Deployed parts
| Part | Address or place | Updated by |
|---|---|---|
| Web portal | `smart-healthcare-system-web-admin.vercel.app` | Vercel, from the main branch |
| Patient site (Flutter) | `smart-healthcare-system-cce19.web.app` | Firebase Hosting, by command or tag |
| Service | Render, Frankfurt; reached through `/v1` of the portal | Render, from the main branch |
| Database, accounts, messages | Firebase project | Rules and indexes by command |
| Counters and codes | Upstash Redis | - |
| Android application | File in the releases of the repository | By hand |

**Consequences of free plans.** The free plan of Render stops the service after a time without requests; the first request then takes up to a minute. The clients recognise this and say that the server is waking up. Reminders wait as well until the server runs. The Spark plan of Firebase has no automatic backup, which is the reason for section 3.17. It also limits reading and writing per day; short caches for the doctor list and reference data keep the number of reads low.

**Order of a release.** Database indexes go first, because new code may need them. The service and the portal follow from the main branch, then the patient site. Finally the browser tests run against the live addresses. A change that needs new data fields must work with old records too, since there is no moment at which everything changes at once.

**Configuration.** Secrets are environment variables of the hosts and never part of the repository. The service checks them at start and refuses to run in production with a missing or weak key. The endpoint `/v1/ready` reports which parts are usable without revealing any value.

## 4.2 Testing Strategy and Real QA Results

### 4.2.1 Levels

{fig:test-levels} shows the levels of testing. The lower a level, the more tests it has and the faster it runs. The upper level answers the only question that counts for a user: does it work in a browser?

![test-levels](diagrams/test-levels.png){h=3.6} Levels of testing

The tests of the service send HTTP requests to the real routes. Only the database is replaced, by one in memory that supports transactions and their conflicts. A test for double booking therefore starts two bookings at the same moment and expects one success and one conflict.

The browser tests act as real people: a patient records an allergy, a doctor tries to prescribe the forbidden medicine, is stopped, signs another one, the patient shows the code, and the pharmacist dispenses. They run on the desktop size 1440 by 900 and the phone size 390 by 844; the older ones also on a tablet size. Each test fails not only when a step fails, but also on an error in the console, a failed request, or sideways scrolling.

### 4.2.2 Results of the automated tests

[[auto: tests | 1.7,1.2,1.5,2.1]] Results of the automated tests

### 4.2.3 Matrix of roles and sites

{tab:e2e-matrix} gives the result of the browser journeys for each role. "Local" means the complete system on one computer with the Firebase emulators; "live" means the public addresses of {tab:deployed}. Both use invented data. Doctors and administrators work in the portal only, so on the patient site the test checks that they are led there.

[[auto: e2e-matrix | 2.4,1.0,1.0,1.0,1.0]] Browser journeys by role and site

[[file: 41-live-status.md]]

### 4.2.4 Defects found by testing

Testing is worth its effort when it finds something. {tab:defects} lists defects that the browser tests or the review found in the last phase and that were corrected.

[[table: defects | 2.3,2.4,1.8]] Selected defects, causes and corrections
| Defect | Cause | Correction |
|---|---|---|
| Nobody could sign in from some networks; the message blamed the user's connection | The address of the service on Render could not be reached from there | The portal forwards `/v1`; the messages distinguish the causes |
| The second step of registration had no way forward | Hidden required fields blocked the form silently; the button lay below the visible area | Each step checks its own fields; the button stays visible |
| The start page was drawn twice | The 3D card asked for properties of the device while the server rendered, so that both sides disagreed | Server and first drawing use the same value |
| Allergies appeared in English in the Arabic emergency profile | The service returned one language only | The service uses the language of the request |
| The QR scanner did not work under the strict content policy | The library loaded its decoder from a foreign server | The decoder is part of the site |
| A failed medicine check looked like "no danger" | An error was treated as an empty result | Signing is blocked and the reason is shown |
| Two bookings could take one time | Check and writing were separate steps | Lock documents in one transaction |
| A withdrawn doctor could still read | Only one of several grants was ended | All grants of the doctor end |
| Nothing could be signed on the live system | The keys on the host had kept the quotation marks of the settings file | Keys are read with or without them; the readiness check names an unreadable key |
| The administrator's start page failed on the live system | A query ran against the direction of its index, which the emulator does not check | The query follows the index |
| A new doctor could wait for approval unseen | The list read the first 100 of 1,300 users in no order; the small local system had fewer | The service lists the waiting licences, the longest wait first |
| The next prescription covered half of the pickup code on the desktop | A window inside a glass card stays trapped in this card; the test only asked whether the code was visible | Windows are drawn above all cards; the test checks the four corners |
| The demo data held a penicillin for an allergic patient | The generator wrote past the check of the doctor | The generator skips medicines that match an allergy |
| The free daily database limit was used up; nobody could sign in | Many test runs on one day, and questions that cost reads without need | Fewer reads; a clear message instead of "internal error" |
| A failed answer stayed for five minutes | The route allowed caching before it failed | Errors are never cached |
| The emergency card did not open, with or without internet | The button opened another section; the data was saved only after visits to certain pages | The card is saved at sign-in and after each change; its page is part of the offline copy |
| "Call 123" did nothing on a computer | A link for telephones, without any visible reaction | A bar with the number, a copy button and the contact |
| Follow-up visits without an examination | The right was not checked when a visit was moved or changed | One rule, checked before and inside each transaction |
| Keys of pharmacy tills stood in the request log | The log wrote all headers | The log has no headers and no typed values |
| An unsigned order number of the payment company was trusted | The documents were read too quickly | Only signed fields are used |
| The app could be found closed after a short call | Its icon changed while the telephone was in front, and Android closes such a window | The icon changes only when the person leaves the app |
| The backup drill failed in the cloud | The emulators needed Java 25 | The workflow installs it |

### 4.2.5 User acceptance testing

Acceptance criteria were written for each of the 200 user stories. {tab:uat} shows a selection with the way it was checked. The scenarios are carried out by automated tests that can be repeated at any time. **No patient, doctor or pharmacist from outside the team took part.** A study with real users is therefore part of the future work and not a result of this book.

[[table: uat | 0.6,1.0,2.9,1.2,0.8]] Acceptance scenarios
| No. | Role | Scenario and expected result | Checked by | Result |
|---|---|---|---|---|
| A01 | Guest | Opens a protected address and is led to sign-in, then back to the wanted page | Browser test | Passed |
| A02 | Patient | Registers with an address that exists already; the field and the way out are named | Browser and API test | Passed |
| A03 | Patient | Books; another patient takes the time first; the page explains it | Browser and API test | Passed |
| A04 | Patient | Writes "chest pain and sweating"; the number 123 appears without a model | Browser and unit test | Passed |
| A05 | Patient | Withdraws a doctor's access; the doctor's next request is refused | API test | Passed |
| A06 | Doctor | Prescribes amoxicillin to a patient with a penicillin allergy; signing is blocked | Browser test | Passed |
| A07 | Doctor | The medicine check does not answer; signing is blocked with a reason | Component test | Passed |
| A08 | Pharmacist | Scans a code with one changed character; it is refused | Browser test | Passed |
| A09 | Pharmacist | Scans a used code; it is refused | API test | Passed |
| A10 | Pharmacist | Dispenses 10 of 20 tablets; 10 remain for another pharmacy | API test | Passed |
| A11 | Crew | Types a National ID with Arabic digits; the profile opens | Browser and API test | Passed |
| A12 | Crew | Continues after 60 minutes; the data disappears from the screen | Browser test | Passed |
| A13 | Admin | Opens the list of practitioners who wait, with their licence numbers | Browser test | Passed |
| A14 | Admin | Changes a stored audit entry; the check names the place | API test | Passed |
| A15 | Admin | Creates and tests a backup | Browser test | Passed |
| A16 | Patient | Books a follow-up without an examination; it is refused and an examination is offered | Browser and API test | Passed |
| A17 | Patient | Opens the emergency card in flight mode | Browser test | Passed |
| A18 | Patient | Presses "pay" twice; one payment exists | API test | Passed |
| A19 | Secretary | Tries to open a medical record; it is refused | API test | Passed |
| A20 | Guest | Scans a printed prescription; sees genuine or not, and no patient | Browser test | Passed |
| A21 | All | Receives a push message on a real Android phone | - | Open |

## 4.3 Cybersecurity and Data Integrity Analysis

### 4.3.1 Threat model

We asked for each part of the system what could go wrong, following the six categories of STRIDE, and used the OWASP list of common risks [16] as a second checklist.

[[table: threats | 1.1,2.5,2.9]] Threats and countermeasures
| Category | Example in this system | Countermeasure |
|---|---|---|
| Spoofing | Somebody uses the open computer of a doctor | Lock after inactivity, renewed proof for sensitive actions, sign-out on all devices |
| Spoofing | Somebody sends a forged "paid" message | HMAC-SHA512 over the signed fields, amount and order compared, limit for forged messages |
| Spoofing | A person registers as a doctor | No rights before an administrator has reviewed the licence |
| Tampering | A patient changes the quantity on a prescription | Ed25519 signature over the canonical document |
| Tampering | Somebody with access to the database edits the log | Linked entries; number and last hash kept apart |
| Repudiation | A crew member denies having opened a profile | Entry with name, role, reason and time before the profile is shown |
| Repudiation | A patient says the visit was paid | Ledger with linked lines, receipt with a public check |
| Information disclosure | A secretary opens a record | The role has no permission that could |
| Information disclosure | The database is copied | Encrypted fields; the keys are not in the database |
| Information disclosure | A lock screen shows a diagnosis | Messages contain no medical words |
| Information disclosure | A model provider learns who asks | Names and numbers removed; separate consent |
| Denial of service | Many identification attempts | Limits by address, user and purpose |
| Elevation of privilege | A pharmacist calls a doctor's operation | Permission check on every route; a test tries the roles |
| Elevation of privilege | A message to the assistant contains instructions | The model has no tools; its answer is checked by rules |

### 4.3.2 Security layers

[[table: layers | 0.4,1.5,4.6]] Layers that a request must pass
| No. | Layer | Content |
|---|---|---|
| 1 | Transport | HTTPS only, HSTS, list of permitted origins |
| 2 | Limits | Size of the body; requests by address, user and purpose |
| 3 | Identity | Signature and age of the token, status of the account, session epoch |
| 4 | Role | 45 permissions; what is not permitted is refused |
| 5 | Content | Schema for body, query and path; unknown fields are refused |
| 6 | Relation to the patient | Live grant, membership in the pharmacy, or open emergency session |
| 7 | Renewed proof | Passkey, device key or password, valid for five minutes and one purpose |
| 8 | Business rule | Checked inside the transaction that writes |
| 9 | Storage | Encrypted fields; database closed to clients |
| 10 | Evidence | Linked audit log; notice to the patient |

### 4.3.3 Matrix of permissions

{tab:permissions} was generated from the code. The column of the administrator contains no medical permission; a test fails if somebody adds one.

[[auto: permissions | 2.0,0.55,0.55,0.55,0.6,0.55,0.55,0.55,0.6]] Permissions of the eight roles

### 4.3.4 Authentication and session

- The web portal keeps the token in a cookie that scripts cannot read and that is sent only to its own site. A request from a foreign page to the session route is refused.
- An account has a **session epoch**. Signing out everywhere, suspension and a change of role raise it, and all older tokens become useless at once instead of after an hour.
- A second factor with an authenticator application is available for staff. It is **not** compulsory in the demonstration, because the demonstration accounts must be usable by examiners. A setting makes it compulsory.
- A sensitive action needs a proof that is at most five minutes old and bound to its purpose. A proof for a share code cannot be used to sign.

{tab:limits} lists the limits. They are chosen so that a person never meets them in normal use.

[[auto: limits | 1.8,2.3,1.2,1.2]] Limits against misuse

### 4.3.5 Tamper tests

The tests in {tab:tamper} change data on purpose and expect the change to be noticed.

[[table: tamper | 2.9,2.6,1.0]] Tamper tests
| Change | Expected reaction | Result |
|---|---|---|
| One character of a pickup code | Refused in the client and by the service with 401 | Passed |
| A code signed with another key | Refused | Passed |
| Any field of a signed prescription, one after the other | Verification fails | Passed |
| The same code twice | Second use refused as `pickup_token_reused` | Passed |
| An encrypted field copied to another patient | Decryption fails; the safety check reports an unreadable entry | Passed |
| A name or address in an audit entry | The check of the chain names the entry | Passed |
| The last audit entries deleted | Count and last hash no longer fit | Passed |
| One byte of a backup | The backup is reported as damaged and is not restored | Passed |
| An emergency card older than 30 days | The patient is identified; the live profile is loaded instead of the card | Passed |

### 4.3.6 Hardening

The content security policy permits scripts only from the own site, and those of Firebase that sign-in needs. The headers do not name the server program. In production an error contains a code and a request number and no stack trace; the details are in the log under the same number. The log leaves out headers, bodies and names. An automated check searches the finished web bundle for secrets. GitHub reviews dependencies: during the final phase a new weakness in the library `ws` was published and stopped the build until the library was updated.

### 4.3.7 Remaining risks

- The public file with demonstration accounts contains their password. This is intended for a demonstration project. Before real use, these accounts must be closed or given new passwords.
- Name, email, birth date, blood type and the codes of allergies and illnesses are not encrypted field by field, since checks and searches need them. They rely on the encryption of Google and on access control.
- A photo held in front of the camera could be matched during an emergency search, because the crew scans once without asking for a movement. The crew must confirm the person, and the opening is reviewed.
- No external company has tested the system.

The file `docs/security_audit.md` in the repository lists the findings of the last review, all limits and headers, and what is still open.

## 4.4 Performance and Reliability

### 4.4.1 Speed

The values in {tab:benchmark-speed} were measured on the development computer against the local service. They show the cost of the code itself. They do **not** contain the distance to the cloud or the time in which a sleeping server wakes up.

[[auto: benchmark-speed | 3.2,0.7,1.1,1.5]] Measured times

Three conclusions follow. The safety rules cost less than a millisecond, so there is no reason ever to skip them. Signing and encryption are far cheaper than one database query. And the network will dominate what a user feels, which is why screens load their parts at the same time and show their form before the data arrives.

### 4.4.2 Reliability

[[table: reliability | 2.0,2.7,1.8]] Behaviour when a part fails
| Failure | Behaviour | Evidence |
|---|---|---|
| Redis is not reachable | Limits and codes move to memory of the one server; the health page warns | Unit test |
| All model keys are used up | Answers from rules and data | Unit test |
| Messaging service fails | The message stays in the queue and is repeated; the inbox has it already | Unit test |
| The service stops in the middle of sending | The claim ends after a time and the work continues | Unit test |
| The phone has no network | The emergency card opens; other pages say so and repeat later | Widget and browser test |
| A stored field cannot be decrypted | The rest of the page works; the safety check warns | Unit test |
| The database is lost | Restore from the last backup | Weekly drill |
