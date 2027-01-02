# Chapter 2: Project Design and Implementation

## 2.1 Market Landscape and Competitive Benchmark

### 2.1.1 Existing products

**Vezeeta** is the best-known booking platform in the region. Its application offers doctor search and booking, ordering from pharmacies, home visits and laboratory tests, in Egypt, Jordan, Lebanon, Saudi Arabia, Kenya and Nigeria [9]. A report on its fourth large funding round described about four million patients and more than 30,000 health care providers [10]. Verified reviews and a clear price are its strengths. Its centre is the **appointment**, not a medical record that a pharmacist and an ambulance crew can also use.

**Yodawy** connects insurers, doctors and pharmacies. A patient chooses the insurer and orders medicines; the company introduced a gateway for electronic prescriptions in which seven insurers and health organisations took part [5]. It is the closest product to our prescription module. It serves the insured order; we found no public description of a signature that a third party can verify, or of an emergency function.

**Chefaa** describes itself as a pharmacy benefits platform with more than 1.5 million users and 1,500 pharmacies [11]. It solves availability and delivery.

**Clinic management programs** (local EMRs) are sold by many small companies. They store visits, invoices and prescriptions of one clinic. The record belongs to the clinic, stays in it, and is printed on paper when the patient leaves.

**The national insurance system** introduces unified electronic records in its own facilities [3]. It is the natural long-term home of a national record. It does not yet cover the private clinic and the pharmacy around the corner.

### 2.1.2 Comparison

{tab:benchmark} compares these groups with our system. The comparison uses public descriptions that we read in December 2026. A dash means that we found no public mention; it does not prove that the function is missing.

[[table: benchmark | 2.2,0.9,0.9,0.9,1.0,1.1]] Functional comparison with existing products
| Function | Vezeeta | Yodawy | Chefaa | Clinic EMR | This project |
|---|---|---|---|---|---|
| Doctor search and booking | Yes | - | - | Own clinic | Yes |
| Record that follows the patient | - | - | - | - | Yes |
| Patient decides who opens the record | - | - | - | - | Yes |
| Electronic prescription | - | Yes | Photo or order | Printed | Yes |
| Signature that others can verify | - | - | - | - | Yes, Ed25519 |
| Check for allergies and interactions | - | - | - | Some products | Yes, by rules |
| Emergency identification | - | - | - | - | Yes |
| Assistant in Egyptian Arabic | - | - | - | - | Yes |
| Medicine delivery | Yes | Yes | Yes | - | Orders and tracking; no own couriers |
| Payment in the program | Yes | Yes | Yes | Some products | Yes; the card company not yet with a real contract |
| Insurance approval | - | Yes | Yes | Some products | No |
| Real users and commercial partners | Yes | Yes | Yes | Yes | No, demonstration |

### 2.1.3 Strengths and gaps

The commercial products are far ahead in everything that needs partners: a network of doctors, deliveries, insurance contracts and customer service. The gap they leave is **continuity and proof**: the same facts available to the doctor, the pharmacist and the crew, with the consent of the patient, and in a form whose origin can be checked. This is the gap that the project fills. The benchmark also taught us two design lessons. Booking must be simple, because Vezeeta has set the expectation; and a medicine must be shown with its Egyptian trade name and price, because that is how patients speak about it.

## 2.2 Part 1: System Design

The design follows one rule from which most others can be derived: **no client is trusted.** A browser or phone may show data and collect input, but each decision about permission, safety or time is made by the service.

### 2.2.1 System architecture

{fig:architecture} shows the parts of the system and the paths between them.

**Clients.** The web portal (Next.js) serves all eight roles. The Flutter application serves patients, pharmacists and emergency crews, as an Android application and as a web page. Both use Firebase only to sign in and to receive push messages. All medical data comes through the interface of the service, under the path `/v1`.

**The service.** One Express application contains 23 modules with 273 operations. A request passes a fixed chain of checks before it reaches a module: request number, security headers, permitted origins, size limit, sign-in, limit per user, permission of the role, and validation of the content. Workers run beside the modules: they send messages from a queue, find due reminders, close payments whose time is over, and inform the tills of pharmacies.

![architecture](diagrams/architecture.png){land} System architecture: clients, service, data and outside services

**Data and outside services.** Firestore stores the documents, Redis stores short-lived codes and counters, Firebase Authentication stores passwords, and Cloud Messaging delivers notifications. Gemini and Groq supply language models. The service works without Redis, without a model and without an SMS company in a reduced form.

We considered three alternatives. A relational database would have given joins and constraints; the original plan was PostgreSQL. We chose Firestore because its free plan and its integration with sign-in and messaging let the team reach a deployed system early. The price is paid in code: relations and uniqueness are enforced by transactions in the service, and each such rule has a test. A separate Python service for artificial intelligence was planned and dropped, because the two face models run in Node.js through ONNX Runtime and a second server would double the operating effort. Finally, direct access from clients to Firestore is the usual style of small Firebase projects. We rejected it since permission, consent, rate limits and the audit log would then be spread over rules files and two client programs.

### 2.2.2 Cloud deployment

{fig:deployment} shows where the parts run. The web portal is deployed by Vercel and the application's web version by Firebase Hosting. The service runs on Render in Frankfurt. Each push to the main branch is tested by GitHub Actions; Render and Vercel deploy from that branch. Hosting, database rules and indexes are deployed to Firebase by a workflow or by a command.

The browser never needs to know the address of the service. The portal forwards every request under `/v1` to it. This decision came from a real fault: some networks in Egypt could open the Vercel site and not the Render address, so that sign-in failed with a misleading network message. Since the portal forwards the calls, one reachable host is enough. The same path also removes a class of cross-origin errors.

![deployment](diagrams/deployment.png){h=5.2} Cloud deployment and the path of a release

### 2.2.3 Use case diagrams

{fig:usecase-global} gives the overview. Each actor has a separate group of use cases; the shared ones are signing in, receiving notifications and changing language or theme. Two relations deserve attention. Dispensing **includes** verifying the signature, so there is no path that dispenses without a check. Opening an emergency profile **includes** notifying the patient, so there is no silent opening.

![usecase-global](diagrams/usecase-global.png){h=3.25} Global use case diagram

**Patient** ({fig:usecase-patient}). The patient has the longest list since the record belongs to them. The use cases form four groups: the record itself (allergies, history, who opened it), sharing (code, grants, contacts), visits (search, book, move, cancel, arrive) and medicines (prescriptions, pickup code, reminders). Actions that expose the record, such as creating a share code or showing a pickup code, include a renewed proof of identity.

![usecase-patient](diagrams/usecase-patient.png){h=3.6} Use cases of the patient

**Doctor** ({fig:usecase-doctor}). The doctor's cases begin with a grant. Without it, the record cannot be opened. Signing a prescription includes a safety check, and the check runs again on the server at the moment of signing. The doctor can override a serious warning only with a reason and an explanation of at least 15 characters, which are stored with the prescription.

![usecase-doctor](diagrams/usecase-doctor.png){h=3.25} Use cases of the doctor

**Pharmacist** ({fig:usecase-pharmacist}). The pharmacist can verify in three ways: by scanning the patient's code, by typing the number of a paper copy with its code, or by a one-time code sent to the patient. Each way ends in the same check of signature, state, expiry and remaining quantity. Reporting a suspected forgery creates a flag for the administrator.

![usecase-pharmacist](diagrams/usecase-pharmacist.png){h=3.25} Use cases of the pharmacist

**Emergency crew** ({fig:usecase-paramedic}). Identification by National ID, card or face leads to the same result: a session of 60 minutes. A session can be extended once by 30 minutes. The crew can call the emergency contacts that the patient allowed to be shared.

![usecase-paramedic](diagrams/usecase-paramedic.png){h=3.25} Use cases of the emergency crew

**Secretary and pharmacy team.** Their use cases are shown with their work in section 3.21 ({fig:usecase-secretary} and {fig:usecase-pharmacy-team}).

**Administrator** ({fig:usecase-admin}). The administrator approves licences, manages facilities, reviews emergency openings and flags, checks the audit log, and watches health and backups. No use case leads to a medical record. This is a deliberate separation: the person who controls accounts must not be able to read them.

![usecase-admin](diagrams/usecase-admin.png){h=3.25} Use cases of the administrator

### 2.2.4 Data flow diagrams

The context diagram in {fig:dfd-level-0} treats the system as a single process. It shows the people and the outside services that give and receive data. It makes one privacy decision visible: only a question from which names and numbers were removed flows to the language model, and only a title without medical content flows to the messaging service.

![dfd-level-0](diagrams/dfd-level-0.png){h=3.25} Data flow diagram, level 0 (context)

Level 1 in {fig:dfd-level-1} divides the system into its main processes and data stores. Accounts and consent come first because the other processes read their results. The visit process writes encounters and prescriptions; the dispensing process reads prescriptions and changes the remaining quantity. The emergency process reads a small part of the record and writes a session. Every process writes to the audit store, and no process except administration reads it. The notification process receives short event names and combines them with prepared texts, so that a medical detail cannot reach a lock screen by accident.

![dfd-level-1](diagrams/dfd-level-1.png) Data flow diagram, level 1

### 2.2.5 Data model and normalisation

The database holds 72 collections. {fig:erd-overview} shows the important entities of the medical core; the six diagrams that follow show the attributes by subject. The data of clinic, payments, orders and measurements follow in Part V of Chapter 3.

![erd-overview](diagrams/erd-overview.png){land} Entity-relationship overview

**Identity** ({fig:erd-identity}). A row in `users` holds what is common to all roles. A patient or a practitioner has a second document **with the same identifier**, which is a one-to-one relation without a foreign key. A practitioner can work in several facilities, and a facility has several practitioners; `practitioner_facilities` resolves this many-to-many relation.

![erd-identity](diagrams/erd-identity.png){h=3.6} Data model: accounts, practitioners and facilities

**Consent and access** ({fig:erd-consent}). A grant connects one patient with one doctor, has a level (read, or read and write), an end and an optional time of withdrawal. A share code leads to a grant and can be used once. Consent to a purpose, for example to the assistant, is stored with the version of the text and the time. Emergency sessions are a separate entity since they are not based on consent but on the protection of life.

![erd-consent](diagrams/erd-consent.png){h=3.6} Data model: consent, grants and emergency sessions

**Clinical data** ({fig:erd-clinical}). Allergies, conditions and medicines are entries of `medical_records` with a type, a code and a source. The source tells whether the patient reported the fact or a doctor confirmed it. Encounters hold the visit, with notes encrypted.

![erd-clinical](diagrams/erd-clinical.png){h=3.6} Data model: clinical records and encounters

**Prescriptions** ({fig:erd-prescription}). A prescription has items, and each item has a prescribed and a dispensed quantity. A dispensation records one visit to a pharmacy. The signature and the number of the signing key are part of the prescription, so that a change of key does not invalidate old documents.

![erd-prescription](diagrams/erd-prescription.png){h=3.6} Data model: prescriptions and dispensing

**Appointments and medicines at home** ({fig:erd-medication}). A doctor has one schedule. A booking is stored with its start and end. The collection `booking_locks` holds one document for each doctor and day and one for each patient; section 3.12.3 explains how these prevent a double booking. A medication schedule produces dose entries.

![erd-medication](diagrams/erd-medication.png){h=3.6} Data model: appointments, schedules and doses

**Operation** ({fig:erd-operations}). Audit entries, notifications, the message queue, push addresses, backups and security flags support the running of the system.

![erd-operations](diagrams/erd-operations.png){h=3.6} Data model: audit, messages and backup

**Normalisation.** The logical model was designed in third normal form and then changed on purpose where a document database reads faster with a copy. {tab:normalisation} follows one prescription through the normal forms.

[[table: normalisation | 0.9,2.8,2.8]] Normalisation of a prescription
| Form | Problem that is removed | Result |
|---|---|---|
| Unnormalised | One sheet repeats a list of medicines and the data of doctor, patient and pharmacy | - |
| First | Repeating group of medicines | `prescriptions` and `prescription_items`, one medicine per item |
| Second | Medicine name and strength depend on the medicine only, not on the item | `drug_reference`, referred to by a code |
| Third | Name and licence of the doctor depend on the doctor; name of the pharmacy on the pharmacy | `users`, `practitioners` and `facilities`, referred to by identifiers |

Three copies were then introduced deliberately. A signed prescription keeps the name and strength of each medicine as they were at signing, because a signed document must not change when the medicine list is updated. The doctor's schedule keeps the doctor's name so that a search reads one collection. A notification keeps its target page. In each case the copy is either historical or refreshed by the same module that changes the original.

**State of a document.** Four documents have a life that must be controlled: prescription, appointment, payment and order. The last two are described in Part V. {fig:state-prescription} shows that a prescription moves from issued to partly or fully dispensed, or ends by cancellation or expiry. A partly dispensed prescription can no longer be cancelled by the doctor. {fig:state-appointment} shows an appointment. A booking is confirmed at once: there is no approval step, because the published hours already express the doctor's agreement.

![state-prescription](diagrams/state-prescription.png){h=4.2} States of a prescription

![state-appointment](diagrams/state-appointment.png){h=4.2} States of an appointment

### 2.2.6 Activity diagrams

The activity diagrams use one lane for each participant. They show where work passes from one person to another, and what the service does in between.

**Patient** ({fig:activity-patient}). A patient searches for a doctor, chooses a free time and decides whether to share the record. If another patient takes the time first, the service answers with a conflict and the patient chooses again. On the day of the visit the patient reports arrival and sees the place in the queue.

![activity-patient](diagrams/activity-patient.png) Activity diagram: booking and attending a visit

**Doctor** ({fig:activity-doctor}). The decisive branch is the medicine check. A dangerous combination stops the signature. The doctor either chooses another medicine or writes a reason. If the check itself cannot run, signing is blocked as well: an unavailable check is never shown as an absence of warnings.

![activity-doctor](diagrams/activity-doctor.png) Activity diagram: examining and prescribing

**Pharmacist** ({fig:activity-pharmacist}). A code passes four questions in order: is the signature genuine, was the code used before, is the prescription still valid, and is something left to dispense. Only then does the pharmacist see the medicines and the allergies.

![activity-pharmacist](diagrams/activity-pharmacist.png) Activity diagram: verifying and dispensing

**Emergency crew** ({fig:activity-paramedic}). If no patient is found, the crew is told to treat the history as unknown. The system never guesses. A face match always asks the crew to confirm the person.

![activity-paramedic](diagrams/activity-paramedic.png) Activity diagram: identifying a patient in an emergency

**Administrator** ({fig:activity-admin}). A practitioner's account waits until an administrator compares the licence number. A refusal carries a reason that the applicant can read.

![activity-admin](diagrams/activity-admin.png) Activity diagram: reviewing a licence

### 2.2.7 Sequence diagrams

**Registration and sign-in** ({fig:sequence-registration}). The service creates the account, not the browser, because the role must be fixed by a trusted party. If a later step fails, the half-made account is removed. After sign-in, the client passes the token of Firebase to the service with every request, and the service compares role, status and session epoch.

![sequence-registration](diagrams/sequence-registration.png) Sequence diagram: registration and sign-in

**Booking** ({fig:sequence-booking}). The transaction reads the lock documents of the doctor's day and of the patient, compares the times and writes both. If two patients press the button together, Firestore repeats the second transaction, which then sees the first booking and answers `409`.

![sequence-booking](diagrams/sequence-booking.png) Sequence diagram: booking without conflict

**Prescription** ({fig:sequence-prescription}). The diagram follows a medicine from the doctor's choice to the pharmacy. The signature is created after the second safety check, on the server, over a canonical form of the document.

![sequence-prescription](diagrams/sequence-prescription.png) Sequence diagram: from prescribing to dispensing

**Emergency** ({fig:sequence-emergency}). The entry in the audit log is written before the profile is returned. If the log cannot be written, the profile is not shown.

![sequence-emergency](diagrams/sequence-emergency.png) Sequence diagram: emergency identification

**Assistant** ({fig:sequence-assistant}). The order is the safety argument. The rules run first, consent is checked second, personal data is removed third, and only then is a model asked. Its answer passes a further set of rules before the patient sees it.

![sequence-assistant](diagrams/sequence-assistant.png) Sequence diagram: a question to the assistant

**Backup** ({fig:sequence-backup}). A backup counts as successful only after it was read back and its numbers were compared.

![sequence-backup](diagrams/sequence-backup.png) Sequence diagram: daily backup and restore
