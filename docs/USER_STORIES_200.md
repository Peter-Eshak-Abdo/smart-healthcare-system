# 200 User Stories

What each person can do in SmartHealth, how we know it is finished, and what proves it. The official
`US-01`…`US-21` with their full acceptance criteria stay in `01-PRD-AND-USER-STORIES.md`; this list is wider and
describes the system **as built**, including what is not built.

**Where**: **W** web portal · **M** mobile app · **API** the server supports it but no screen does yet · **–** not built.

**Evidence**

| Mark | Meaning |
|---|---|
| **T** `file` | Automated test: `backend-api/test/unit`, `web-admin/tests/components` or `mobile-app/test` (names ending in `_test`). |
| **B** `file` | Browser test in `web-admin/e2e`, on a running system. |
| **C** | In the code and reviewed, but no test targets it on its own. |
| **GAP** | Not built. The row says what happens today. |


| Role | Stories | Proved by a test | Reviewed only | Not built |
|---|---|---|---|---|
| Patient | 75 | 68 | 3 | 4 |
| Doctor | 45 | 37 | 4 | 4 |
| Pharmacist | 28 | 22 | 4 | 2 |
| Emergency staff | 27 | 19 | 6 | 2 |
| Administrator | 25 | 17 | 5 | 3 |
| **Total** | **200** | **163** | **22** | **15** |


## Patient (PT-01 to PT-75)

### Account and identity

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-01 | As a patient, I want to sign up with my name, email, phone and National ID, so that I have one medical file under my own identity. | An invalid National ID, phone or mismatched password is refused next to its field; the account gets a unique `SH-` number. | W · M | T `register`, B `auth-flow` |
| PT-02 | As a patient, I want to be told why a sign-up failed, so that I can fix it myself. | The message names the field and what to do, in Egyptian Arabic, never a technical code. | W · M | B `status-pages`, T `auth_flow_test` |
| PT-03 | As a patient, I want to read the terms and privacy policy before I accept, so that I know what I agree to. | Both open in a new tab from the sign-up form and the typed data is kept. | W · M | B `status-pages` |
| PT-04 | As a patient, I want to sign in and land on my own portal, so that I do not search for my page. | A patient lands on the patient portal; opening another role's page is refused. | W · M | B `auth-flow`, `portals-audit` |
| PT-05 | As a patient, I want to sign out everywhere at once, so that a lost phone stops working. | After sign-out every older token on every device is rejected. | W · M | T `auth-and-rbac` |
| PT-06 | As a patient, I want to use the system in Arabic or English, so that I read in the language I know. | Both languages have the same texts; Arabic is right-to-left and is the default. | W · M | T `i18n`, B `auth-flow` |
| PT-07 | As a patient, I want to choose a dark, light or high-contrast look, so that I can read it anywhere, also in sunlight. | The choice applies to every page and status is never shown by colour alone. | W · M | T `security_and_widgets_test`, `signature_widgets_test` |
| PT-08 | As a patient, I want to add my fingerprint, face unlock or device PIN, so that I confirm sensitive actions without typing a password. | The device check is required, not only holding the device; the biometric itself never leaves the phone or laptop. | W | T `passkeys`, B `security-and-er` |
| PT-09 | As a patient, I want to use my password when the sensor fails, so that I am never locked out. | The confirmation box always offers the password as well. | W · M | B `security-and-er` |
| PT-10 | As a patient, I want to remove a device I no longer own, so that it cannot confirm anything for me. | Only the owner can remove it and it stops working at once. | W | T `passkeys`, B `security-and-er` |
| PT-11 | As a patient, I want to have the screen lock when I walk away, so that nobody reads my file on a shared computer. | The page locks, what is behind cannot be reached, and unsaved text is still there after I return. | W | T `idle-lock` |

### My medical file

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-12 | As a patient, I want to see my blood type, allergies, illnesses and medicines on one page, so that I can show it to anyone treating me. | Real data only; anything unknown is written as unknown, never guessed. | W · M | B `patient-journey` |
| PT-13 | As a patient, I want to fill in my basic medical data after sign-up, so that my file is useful from day one. | Nothing is pre-filled; a wrong birth date is refused; blood type may stay unknown. | M | T `onboarding_legal_test` |
| PT-14 | As a patient, I want to add an allergy by choosing it from a list, so that the safety checks recognise it exactly. | Typing two letters in Arabic or English offers matches; the choice is stored as a code. | W · M | T `add_allergy_test`, B `care-journey` |
| PT-15 | As a patient, I want to add an allergy that is not in the list, so that nothing important is left out. | My own words are kept, shown to the doctor and pharmacist, and checked against medicine names. | W · M | T `ai-safety`, B `care-journey` |
| PT-16 | As a patient, I want to say how serious an allergy is, so that doctors treat it with the right care. | A severity must be chosen before saving; the most serious are listed first. | W · M | T `add_allergy_test` |
| PT-17 | As a patient, I want to not record the same allergy twice, so that my file stays short and clear. | Adding it again updates the entry; I cannot weaken one a doctor confirmed. | W · M | T `record-allergy` |
| PT-18 | As a patient, I want to correct my own blood type until a doctor confirms it, so that a typing mistake does not stay. | After a doctor confirms it, only a doctor can change it. | API | T `access-control` |
| PT-19 | As a patient, I want to delete an allergy I added by mistake, so that my file is right. | Only my own unconfirmed entries can be deleted; the deletion is logged. | API | T `access-control` |
| PT-20 | As a patient, I want to see my past visits and diagnoses, so that I remember what each doctor said. | Newest first, with doctor, place, date and diagnosis. | W · M | B `patient-journey` |
| PT-21 | As a patient, I want to hide one visit from other doctors, so that a private matter stays private. | The doctor sees that a record is hidden, not what it is; safety alerts still use it without naming it. | W · M | T `safety-and-rx`, `patient-summary` |
| PT-22 | As a patient, I want to have a doctor's correction shown beside the original note, so that I can trust the history. | Closed notes are never rewritten; the correction is added with its own date. | W · M | T `access-control` |
| PT-23 | As a patient, I want to download all my data as a file, so that I can take it to another system. | Not built: no export exists yet. | – | GAP |
| PT-24 | As a patient, I want to close my account and have my data deleted, so that I can leave the service. | Not built: today it needs an administrator and a legal check of what must be kept. | – | GAP |

### Who can see my file

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-25 | As a patient, I want to give a doctor a 6-digit code, so that they can open my file only because I chose to. | The code works once, for 15 minutes, together with my file number. | W · M | T `access-control`, B `care-journey` |
| PT-26 | As a patient, I want to choose reading only, or reading and writing, so that a second opinion cannot change my file. | A read-only doctor is refused when writing or prescribing. | W · M | T `access-control`, `record-allergy` |
| PT-27 | As a patient, I want to choose how long the access lasts, so that it ends without me remembering. | After the last day the doctor is refused. | W · M | T `access-control` |
| PT-28 | As a patient, I want to stop a doctor's access at any moment, so that I stay in control. | Every permission that doctor holds from me ends, even if I gave several codes. | W · M | T `revoke-access` |
| PT-29 | As a patient, I want to see everyone who opened my file, so that I notice something strange. | Name, role, action and time for each opening, emergency included. | W · M | B `patient-journey`, `security-and-er` |
| PT-30 | As a patient, I want to be notified when my file is opened in an emergency, so that I or my family know at once. | A push message is sent when the emergency session opens; it has no medical details. | M | T `notifier` |
| PT-31 | As a patient, I want to stop my data going to an AI company, so that I decide about my data. | One button withdraws both consents; from then on answers are made on our own server. | W · M | T `ai-consent` |
| PT-32 | As a patient, I want to be asked before my photo is sent to an AI, so that I do not share a paper by accident. | Nothing is sent before I agree, and nothing after I refuse. | W · M | T `scanner-consent`, `smart_vision_test`, `vision` |

### Booking and visits

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-33 | As a patient, I want to search doctors by specialty, name or city, so that I find the right one near me. | "احمد" finds "أحمد"; a doctor with a suspended licence is not shown. | W · M | T `appointments` |
| PT-34 | As a patient, I want to see the fee and the clinic address before booking, so that there are no surprises. | Both are on the doctor's card; an unknown value is not shown as zero. | W · M | T `appointments` |
| PT-35 | As a patient, I want to pick a free time in the next 60 days, so that I plan ahead. | Only real free times are shown, at least 30 minutes from now, in Cairo time also in summer. | W · M | T `appointments` |
| PT-36 | As a patient, I want to be sure my time is really mine, so that I do not arrive and find someone else. | If many people press at once, one gets it and the others are told to choose another. | W · M | T `appointments`, B `clinic-and-medicines` |
| PT-37 | As a patient, I want to not be booked twice at the same hour, so that I do not miss a visit. | A second overlapping visit is refused, also with another doctor. | W · M | T `appointments` |
| PT-38 | As a patient, I want to move my visit to another time, so that I do not lose my place entirely. | The old time is freed only if the new one is available. | W · M | T `appointments` |
| PT-39 | As a patient, I want to cancel a visit, so that someone else can use the time. | A confirmation is asked, then the time is free again. | W · M | T `appointments`, `appointments_medicines_test` |
| PT-40 | As a patient, I want to be reminded two hours before, so that I do not forget. | One reminder is sent, and none for a cancelled visit. | M | T `medications` |
| PT-41 | As a patient, I want to say "I have arrived" and see my number, so that I know when my turn comes. | The number follows arrival and shows how many are before me; it updates by itself. | W · M | T `appointments`, B `clinic-and-medicines` |
| PT-42 | As a patient, I want to decide if the doctor may open my file for this visit, so that booking does not mean sharing. | The box is empty by default; access starts when the visit starts and ends after 24 hours. | W · M | T `clinic-and-medicines`, `appointments` |
| PT-43 | As a patient, I want to write the reason for my visit, so that the doctor is prepared. | It is stored encrypted and only that doctor sees it. | W · M | C |
| PT-44 | As a patient, I want to know how long I will wait in minutes, so that I can go and come back. | Not built: only the number of people before me is shown. | – | GAP |

### Medicines and prescriptions

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-45 | As a patient, I want to see all my prescriptions with their state, so that I know what is still waiting. | New, partly dispensed, dispensed, cancelled or expired, in words. | W · M | B `patient-journey` |
| PT-46 | As a patient, I want to show a code to the pharmacy, so that I do not need paper. | I confirm my identity, then a QR appears that works once within 10 minutes. | W · M | T `pharmacy-security`, B `care-journey` |
| PT-47 | As a patient, I want to use a prescription without a smartphone, so that older people are served too. | The paper has a 6-character code, checked together with a message to the phone or a face check. | paper | T `stage4-prescriptions-pharmacy`, `access-control` |
| PT-48 | As a patient, I want to have my prescription explained in simple words, so that I take it correctly. | The times and doses are copied from the prescription, never written by the AI. | W · M | T `ai-safety` |
| PT-49 | As a patient, I want to search a medicine and see its price in pounds, so that I know what I will pay. | The date of the price list is shown; an unknown price says unknown. | W · M | T `medications`, `clinic-and-medicines` |
| PT-50 | As a patient, I want to see cheaper medicines with the same ingredient, so that I can ask the pharmacist about them. | Same ingredient, strength and form only, and only products on the market. | W · M | T `medications` |
| PT-51 | As a patient, I want to get a reminder for each dose, so that I do not miss one. | Reminders come at the clock times I set; the locked screen does not name the medicine. | M | T `medications` |
| PT-52 | As a patient, I want to have reminders set up from my prescription, so that I do not type it all. | After dispensing, a schedule is made with the right number of doses and no duplicates. | W · M | T `medications`, B `clinic-and-medicines` |
| PT-53 | As a patient, I want to add a reminder for a medicine I buy myself, so that everything is in one place. | Name, dose and up to 8 times; an end date before the start is refused. | W · M | T `medications`, `appointments_medicines_test` |
| PT-54 | As a patient, I want to mark a dose as taken or skipped, and undo it, so that my record is true. | Only doses that were really due can be marked. | W · M | T `medications` |
| PT-55 | As a patient, I want to pause reminders, so that they stop while I do not need them. | No message is sent while paused. | W · M | T `medications` |

### Assistant and scanner

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-56 | As a patient, I want to describe my complaint in Egyptian Arabic, so that I know which specialty to visit. | A specialty is suggested and I can book it; the answer says it is not a diagnosis. | W · M | T `ai-safety`, B `patient-journey` |
| PT-57 | As a patient, I want to be told to call 123 when it is dangerous, so that no time is lost chatting. | Chest pain, stroke signs and similar open a full-screen call button, decided by fixed rules and not by the AI. | W · M | T `red-flags`, B `patient-journey` |
| PT-58 | As a patient, I want to be given a help line in a mental-health crisis, so that I reach a person quickly. | The hotline, 123 and a message to a trusted contact are offered. | W · M | T `red-flags`, `assistant-fallbacks` |
| PT-59 | As a patient, I want to never be told a dose or to stop a medicine by the assistant, so that a machine does not treat me. | Such a reply is replaced and I am sent to a doctor or pharmacist. | W · M | T `ai-safety` |
| PT-60 | As a patient, I want to still get help when the AI is down, so that the service does not depend on one company. | Local rules answer, and a list of seven specialties is offered; it says so openly. | W · M | T `assistant-fallbacks`, `vision` |
| PT-61 | As a patient, I want to photograph a medicine box, so that I learn if it clashes with my allergies or medicines. | A warning appears for an allergy or a repeated ingredient; an unclear name stays "unknown". | W · M | T `vision`, `smart_vision_test` |
| PT-62 | As a patient, I want to photograph a lab result, so that I understand which values are off. | Abnormal values are marked and explained, with a note to see the doctor. | W · M | T `vision`, `smart_vision_test` |
| PT-63 | As a patient, I want to photograph an old paper prescription, so that I do not lose it. | The medicines found are listed and marked as read by AI, not as a real prescription. | W · M | T `vision` |

### Ready for an emergency

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PT-64 | As a patient, I want to carry an emergency card that works without internet, so that a paramedic can help me anywhere. | It opens from the sign-in screen and shows my real stored data with its age. | M | T `offline_card_test`, `widget_test` |
| PT-65 | As a patient, I want to have that card be impossible to forge, so that nobody is treated on false data. | The QR is signed; an edited one is refused. | M | T `stage4-emergency-assistant` |
| PT-66 | As a patient, I want to list up to five people to call, so that my family is told quickly. | Egyptian numbers are checked; the order can be changed. | W · M | T `emergency_contacts_test`, B `patient-journey` |
| PT-67 | As a patient, I want to choose which of them a paramedic may see, so that their numbers are not given to everyone. | Only those marked are shown in an emergency. | W · M | T `offline_card_test`, `emergency_contacts_test` |
| PT-68 | As a patient, I want to register my face for emergencies, so that I am identified if I cannot speak. | I agree first; three poses are asked for; the pictures are deleted and a protected template is kept. | W · M | T `face-engine` |
| PT-69 | As a patient, I want to delete my face data, so that I can change my mind. | The stored template is erased, not only hidden. | W · M | T `access-control` |
| PT-70 | As a patient, I want to change my phone number or language on my account, so that messages reach me. | The server supports it with a confirmation; no screen offers it yet. | API | C |
| PT-71 | As a patient, I want to not be spoken to by the AI if I am under 16, so that children are protected. | The assistant and scanner refuse, and nothing is sent to an AI company. | W · M | T `vision` |
| PT-72 | As a patient, I want to manage my child's file as a parent, so that my child is covered too. | Not built: there is no parent account or parental consent; needed before real use with minors. | – | GAP |
| PT-73 | As a patient, I want to know when the internet is gone and when it is back, so that I understand why a page is empty. | A clear offline page or band appears and leaves by itself. | W · M | B `status-pages`, T `errors_and_status_test` |
| PT-74 | As a patient, I want to see a clear page when a link is wrong, so that I find my way back. | A friendly page in my language with ways out. | W | B `status-pages` |
| PT-75 | As a patient, I want to use my home readings of pressure and sugar, so that I am warned early. | The check exists on the server, but no screen uses it yet. | API | C |

## Doctor (DR-01 to DR-45)

### Account and licence

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| DR-01 | As a doctor, I want to register with my licence number and specialty, so that patients can trust the profile. | I see a waiting page until an administrator checks the licence, and cannot open any file. | W | T `auth-and-rbac`, B `auth-flow` |
| DR-02 | As a doctor, I want to sign in with an authenticator app, so that a stolen password is not enough. | Required for all staff when the setting is on; it is off for the demo accounts. | W | T `access-control`, `idle-lock` |
| DR-03 | As a doctor, I want to be blocked at once if my licence is suspended, so that the system stays lawful. | My next request is refused and patients no longer find me. | W | T `auth-and-rbac`, `appointments` |
| DR-04 | As a doctor, I want to have the screen lock on a shared computer, so that nobody writes in my name. | My unsaved note is still there after I sign in again. | W | T `idle-lock` |

### Clinic hours and queue

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| DR-05 | As a doctor, I want to publish my weekly hours and visit length, so that patients can book me. | Overlapping periods are refused, and only my own clinics can be chosen. | W | T `appointments` |
| DR-06 | As a doctor, I want to set my fee, so that patients know it before they come. | It is shown on my card and copied to each booking. | W | T `appointments` |
| DR-07 | As a doctor, I want to change my hours without breaking bookings, so that nobody loses a visit. | Existing visits stay, also if the visit length changes. | W | T `appointments` |
| DR-08 | As a doctor, I want to see today's visits and who has arrived, so that I run the clinic in order. | Numbers follow arrival; the list refreshes by itself. | W | T `appointments`, B `clinic-and-medicines` |
| DR-09 | As a doctor, I want to start, finish or mark a no-show, so that the queue moves. | Only allowed steps are offered; the patients behind move up. | W | T `appointments`, B `clinic-and-medicines` |
| DR-10 | As a doctor, I want to have the patient's file open when the visit starts, so that I do not ask for a code. | Only if the patient agreed at booking; it closes after 24 hours. | W | T `appointments` |
| DR-11 | As a doctor, I want to have a receptionist manage my queue, so that I focus on patients. | Not built: there is no receptionist role; the doctor manages the queue. | – | GAP |

### Opening a patient file

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| DR-12 | As a doctor, I want to open a file with the patient's code, so that access is by consent. | The file number and the 6-digit code are both needed; five wrong tries block me for 15 minutes. | W | T `access-control`, B `care-journey` |
| DR-13 | As a doctor, I want to see all patients who gave me access, so that I return to them easily. | Each patient appears once with the date access ends. | W | T `revoke-access` |
| DR-14 | As a doctor, I want to search my patients by name or number, so that I find one quickly. | Only patients who gave me access are searched. | W | C |
| DR-15 | As a doctor, I want to see allergies and blood type at the top of every page, so that I never miss them. | Severe ones stand out; "confirmed" and "said by the patient" are different; on a phone the header does not cover the page. | W | T `safety-and-rx`, B `care-journey` |
| DR-16 | As a doctor, I want to be told that some records are hidden, so that I can ask the patient. | A count is shown without any content. | W | T `patient-summary` |
| DR-17 | As a doctor, I want to get a short summary of a long file, so that I prepare in a minute. | Allergies, medicines and visits are copied from the file, not written by the AI; it is marked as AI. | W | T `patient-summary`, `ai-safety` |
| DR-18 | As a doctor, I want to have that summary respect the patient's choice about AI, so that consent is real. | Without consent it is built on our server and nothing is sent out. | W | T `ai-consent` |
| DR-19 | As a doctor, I want to be moved out of the file when access is withdrawn, so that I do not work on something I may not see. | The page closes with an explanation. | W | T `access-control` |

### The visit

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| DR-20 | As a doctor, I want to open a visit at my clinic, so that my notes belong to a place and time. | A clinic I do not belong to is refused. | W | T `pharmacy-security`, B `care-journey` |
| DR-21 | As a doctor, I want to write the complaint, notes and plan, so that the next doctor understands. | Saved as I work; each change is logged. | W | T `access-control` |
| DR-22 | As a doctor, I want to dictate and get a draft in SOAP form, so that I type less. | It is only a draft I must accept; no audio is sent; a permission from that patient is needed. | W | T `ai-consent` |
| DR-23 | As a doctor, I want to search a diagnosis by code or name, so that it is recorded in a standard way. | "E11" or an Arabic name finds the ICD-10 entry. | W | B `care-journey` |
| DR-24 | As a doctor, I want to add a long-term illness to the patient's list, so that safety checks use it later. | It is listed once however many visits record it. | W | T `record-allergy`, B `care-journey` |
| DR-25 | As a doctor, I want to record an allergy I discovered, so that every later prescription is checked against it. | It is saved as confirmed; I need permission to write. | W | T `record-allergy`, B `care-journey` |
| DR-26 | As a doctor, I want to confirm or reject an allergy the patient reported, so that the file becomes reliable. | A rejected one no longer raises alerts; both are logged. | W | T `access-control` |
| DR-27 | As a doctor, I want to confirm the blood type, so that emergency teams can rely on it. | It changes from "reported" to "confirmed" with the date. | W | T `access-control` |
| DR-28 | As a doctor, I want to close a visit, so that the record becomes final. | After 24 hours only an added correction is possible. | W | T `access-control` |
| DR-29 | As a doctor, I want to add a correction to an old visit, so that mistakes are fixed openly. | The original stays; corrections written together are all kept. | W | T `access-control` |
| DR-30 | As a doctor, I want to mark a visit as entered in error, so that a note in the wrong file does no harm. | Works on the server; no screen offers it yet. | API | C |

### Prescribing

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| DR-31 | As a doctor, I want to search medicines by brand or ingredient, so that I write quickly. | Brand, ingredient, strength, form and "controlled" are shown. | W | B `care-journey` |
| DR-32 | As a doctor, I want to be stopped when a medicine hits an allergy, so that I do not harm the patient. | A blocking alert appears before signing, for sister medicines and hand-written allergies too. | W | T `ai-safety`, B `care-journey` |
| DR-33 | As a doctor, I want to be warned about interactions with current medicines, so that I choose something safer. | Every ingredient of a combination is checked; the source of the rule is shown. | W | T `ai-safety` |
| DR-34 | As a doctor, I want to be warned about a repeated ingredient, so that the patient does not take it twice. | A renewal is told apart from a real duplicate. | W | T `ai-safety` |
| DR-35 | As a doctor, I want to be warned about an illness that forbids a medicine, so that kidneys and stomach are protected. | For example, an NSAID with kidney disease raises an alert. | W | T `ai-rag-engine` |
| DR-36 | As a doctor, I want to sign over an alert with a written reason, so that I keep the medical decision. | Major alerts need a reason, which is stored with the prescription. | W | T `safety-and-rx` |
| DR-37 | As a doctor, I want to know when the check did not run or is incomplete, so that silence is never read as "safe". | Signing is blocked with a retry; an incomplete check says so. | W | T `rx-check-failure`, `unreadable-records` |
| DR-38 | As a doctor, I want to sign the prescription digitally, so that nobody can change it. | Any edit after signing breaks the signature. | W | T `stage4-prescriptions-pharmacy` |
| DR-39 | As a doctor, I want to not send it twice by double-clicking, so that the patient gets one. | The same request returns the same prescription. | W | T `idempotency-and-errors`, `rx-store` |
| DR-40 | As a doctor, I want to print it with a code, so that patients without a phone are served. | A clean black-and-white page in the patient's language. | W | C |
| DR-41 | As a doctor, I want to cancel a prescription that was not dispensed, so that a mistake does not reach the pharmacy. | Only its own doctor can; if part was dispensed, only the remaining lines are cancelled. | W | C |
| DR-42 | As a doctor, I want to see the state of my prescriptions, so that I know if the patient got them. | Filtered by state, newest first. | W | B `portals-audit` |
| DR-43 | As a doctor, I want to be warned about a dose that is too high, so that errors in numbers are caught. | Not built: doses are not compared with a maximum. | – | GAP |
| DR-44 | As a doctor, I want to get a dose by weight for a child, so that children are treated safely. | Not built: no weight-based calculation. | – | GAP |
| DR-45 | As a doctor, I want to be warned about pregnancy, so that the baby is protected. | Not built: pregnancy is not a field in the file. | – | GAP |

## Pharmacist (PH-01 to PH-28)

### Account and pharmacy

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PH-01 | As a pharmacist, I want to register with my licence, so that only pharmacists dispense. | Nothing can be opened until the licence is checked. | W · M | T `auth-and-rbac`, `register` |
| PH-02 | As a pharmacist, I want to work only at my own pharmacy, so that each dispensing has a true place. | A pharmacy I do not belong to is refused. | W · M | T `pharmacy-security` |
| PH-03 | As a pharmacist, I want to stay out of files that were not shown to me, so that patients are not browsed. | A prescription opens only after the patient's code or identity check. | W · M | T `access-control` |

### Checking the prescription

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PH-04 | As a pharmacist, I want to scan the patient's QR, so that I start in one second. | A valid code opens the prescription; the camera or a pasted code both work. | W · M | B `care-journey` |
| PH-05 | As a pharmacist, I want to be told when a code is false, old or already used, so that I am not deceived. | Each case has its own message; a used code cannot be used again. | W · M | T `pharmacy-security`, `stage4-prescriptions-pharmacy` |
| PH-06 | As a pharmacist, I want to serve a patient with a paper prescription, so that a phone is not a condition. | The number and 6-character code, then a message to the patient's phone. | W | T `access-control`, `notifier` |
| PH-07 | As a pharmacist, I want to check the patient by face when they have no phone, so that they are still served. | Works on the server if the patient registered a face; no screen offers it yet. | API | T `pharmacy-security` |
| PH-08 | As a pharmacist, I want to know that the doctor signed it, so that the prescription is real. | The signature is checked again at the moment of dispensing. | W · M | T `stage4-prescriptions-pharmacy`, `access-control` |
| PH-09 | As a pharmacist, I want to be stopped if the doctor's licence was withdrawn, so that I do not dispense an invalid prescription. | Refused even if it was checked a minute before. | W · M | T `access-control` |
| PH-10 | As a pharmacist, I want to see if it is expired or cancelled, so that I explain it to the patient. | The state is written in words and nothing can be dispensed. | W · M | C |
| PH-11 | As a pharmacist, I want to report a suspected forgery, so that administrators act. | A reason is required and a security flag is created. | W | C |

### Dispensing

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PH-12 | As a pharmacist, I want to see allergies before I hand anything over, so that I am the last check. | Coded and hand-written allergies with severity. | W · M | T `access-control`, B `care-journey` |
| PH-13 | As a pharmacist, I want to read the dose and frequency in words, so that I explain it correctly. | "مرتين في اليوم", not a code. | W | B `care-journey` |
| PH-14 | As a pharmacist, I want to dispense everything, so that the prescription is closed. | Each quantity is confirmed and the patient's list changes to dispensed. | W · M | T `access-control`, B `care-journey` |
| PH-15 | As a pharmacist, I want to dispense a part when stock is short, so that the patient takes what there is. | The rest stays open for later, here or at another pharmacy. | W · M | T `access-control` |
| PH-16 | As a pharmacist, I want to never give more than was prescribed, so that medicines are not misused. | More than the remainder is refused, also with repeated lines. | W · M | T `access-control` |
| PH-17 | As a pharmacist, I want to be sure another pharmacy is not dispensing it now, so that it is not given twice. | The first holds it for a short time; the second is told. | W | T `access-control` |
| PH-18 | As a pharmacist, I want to offer a cheaper equal, so that the patient saves money. | Same ingredient, strength and form only, and only if the doctor allowed it; never for a controlled medicine. | W | T `medications` |
| PH-19 | As a pharmacist, I want to record the batch number, so that a recall can be traced. | The server stores it with the dispensing; no screen asks for it yet. | API | C |
| PH-20 | As a pharmacist, I want to not lose the work if the network drops, so that I do not repeat it. | Sending again gives the same result, not a second dispensing. | W · M | T `idempotency-and-errors` |
| PH-21 | As a pharmacist, I want to be told clearly when I am offline, so that I do not dispense blindly. | Dispensing needs a connection; there is no offline mode by decision. | W · M | T `errors_and_status_test` |
| PH-22 | As a pharmacist, I want to have the verification end after a while, so that an open screen is not misused. | After 15 minutes the check is asked for again. | W · M | C |

### Afterwards

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| PH-23 | As a pharmacist, I want to see what I dispensed, so that I answer questions later. | Page by page, newest first, my own only. | W | T `page-window`, B `portals-audit` |
| PH-24 | As a pharmacist, I want to have a patient's reminders set up by dispensing, so that the treatment is followed. | Schedules are made from what was given; dispensing the rest does not duplicate them. | W · M | T `medications` |
| PH-25 | As a pharmacist, I want to see the equals of a medicine while dispensing, so that I answer the patient. | They come from the catalogue; if none is on the market the screen says so. | W | T `medications` |
| PH-26 | As a pharmacist, I want to ask for a missing medicine to be added, so that the catalogue grows. | Not built: the administrator's answer is not implemented. | – | GAP |
| PH-27 | As a pharmacist, I want to see my stock in the system, so that I know what I can dispense. | Not built: stock is outside this project. | – | GAP |
| PH-28 | As a pharmacist, I want to use the page on a tablet at the counter, so that I do not need a computer. | No sideways scrolling and no hidden buttons at phone, tablet and desktop sizes. | W | B `care-journey`, `portals-audit` |

## Emergency staff (ER-01 to ER-27)

### Identifying the patient

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| ER-01 | As a paramedic, I want to find a patient by National ID, so that I know their history in seconds. | Arabic digits, spaces and dashes are accepted; one search opens the profile. | W · M | T `emergency-identify`, B `security-and-er` |
| ER-02 | As a paramedic, I want to be told if the number is mistyped or unknown, so that I retype instead of giving up. | Two different messages. | W · M | T `emergency-identify` |
| ER-03 | As a paramedic, I want to scan the patient's emergency card, so that I do not type under pressure. | A genuine card opens the live profile; a false one is refused. | W · M | T `stage4-emergency-assistant` |
| ER-04 | As a paramedic, I want to find an unconscious patient by face, so that a person without papers is helped. | A clear match opens the file; a possible one asks me to compare first. | W · M | T `face-engine`, `stage4-emergency-assistant` |
| ER-05 | As a paramedic, I want to see possible matches without their medical data, so that a wrong match reveals nothing. | Only what is needed to compare is shown, for 2 minutes. | W · M | C |
| ER-06 | As a paramedic, I want to be told when the picture is too dark or has no face, so that I retake it. | The reason is named. | W · M | T `face-engine` |
| ER-07 | As a paramedic, I want to switch to another way when one fails, so that I am never stuck. | ID, card and face are always side by side. | W · M | B `security-and-er` |
| ER-08 | As a paramedic, I want to search a stored fingerprint of an unconscious patient, so that I have another way. | Not possible: phones do not release fingerprints; face and ID replace it. | – | GAP (by design) |
| ER-09 | As a paramedic, I want to follow a protocol for an unregistered patient, so that I treat safely without history. | The app says to treat everything as unknown and lists the steps; no temporary file is created. | M | C |

### Treating

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| ER-10 | As a paramedic, I want to see blood type, allergies, illnesses and medicines first, so that I decide in seconds. | The most serious allergy is on top; unconfirmed facts are marked. | W · M | T `emergency-identify`, B `security-and-er` |
| ER-11 | As a paramedic, I want to see only what an emergency needs, so that private matters stay private. | No address, notes or visit details are in the answer. | W · M | T `stage4-emergency-assistant` |
| ER-12 | As a paramedic, I want to call the family with one tap, so that they come quickly. | Only contacts the patient allowed, in their order; one damaged entry does not hide the rest. | W · M | C |
| ER-13 | As a paramedic, I want to have the file for the length of the case, so that I do not search again. | 60 minutes with a visible countdown. | W · M | T `emergency-identify`, `signature-widgets` |
| ER-14 | As a paramedic, I want to extend it once, so that a long case is covered. | 30 more minutes, one time. | W · M | T `emergency-identify` |
| ER-15 | As a paramedic, I want to close the case, so that the data leaves my screen. | Going back shows nothing. | W · M | B `security-and-er` |
| ER-16 | As a paramedic, I want to read the screen in the sun or at night, so that light does not matter. | A high-contrast mode with large text. | W · M | T `security_and_widgets_test`, `offline_card_test` |
| ER-17 | As a paramedic, I want to work with gloves on a small screen, so that I do not miss buttons. | Large buttons, and nothing runs off the screen on a phone. | W · M | B `security-and-er` |
| ER-18 | As a paramedic, I want to send the history to the hospital before arrival, so that they are ready. | Not built. | – | GAP |

### Without a connection

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| ER-19 | As a paramedic, I want to read the patient's own phone without internet, so that tunnels and villages are covered. | The patient's app opens the card from the sign-in screen, offline; scanning its QR into my app needs a connection. | M | T `offline_card_test` |
| ER-20 | As a paramedic, I want to know how old the offline data is, so that I judge how far to trust it. | The age is shown and a week-old card is marked. | M | T `offline_card_test` |
| ER-21 | As a paramedic, I want to have offline openings recorded later, so that accountability is complete. | They can be sent to the server when the connection returns. | API | C |

### Accountability

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| ER-22 | As a paramedic, I want to write why I opened a file without consent, so that the act is justified. | A reason is part of the session and goes to review. | W · M | T `emergency-identify` |
| ER-23 | As a paramedic, I want to know that every opening is recorded, so that nobody uses this out of curiosity. | The search, the opening and each read are logged, misses too, without the number typed. | W · M | T `emergency-identify` |
| ER-24 | As a paramedic, I want to be limited in searches, so that a stolen account cannot collect files. | 20 an hour, then a pause. | W · M | C |
| ER-25 | As a paramedic, I want to be the only one who can use my session, so that my name is on what I did. | Another paramedic gets "not found". | W · M | C |
| ER-26 | As a paramedic, I want to be blocked if my licence is suspended, so that only valid staff enter. | The next request is refused. | W · M | T `auth-and-rbac` |
| ER-27 | As a paramedic, I want to know that the patient will be told, so that trust is mutual. | A message is sent and my name shows in the patient's log. | W · M | B `security-and-er` |

## Administrator (AD-01 to AD-25)

### People

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| AD-01 | As an administrator, I want to check and approve licences, so that only real professionals work. | Until then the person can open nothing; each decision is logged. | W | T `auth-and-rbac` |
| AD-02 | As an administrator, I want to suspend or restore a licence, so that the public is protected. | It takes effect on the next request. | W | T `auth-and-rbac` |
| AD-03 | As an administrator, I want to suspend an account, so that a stolen account stops. | Open sessions are ended. | W | T `auth-and-rbac` |
| AD-04 | As an administrator, I want to invite a member of staff, so that they start quickly. | The invitation carries the role; self-registration as an administrator is refused. | W | T `register` |
| AD-05 | As an administrator, I want to change a role only with a second administrator, so that no single person can take over. | The request waits, and the one who asked cannot approve it. | W | T `two-person-rule` |
| AD-06 | As an administrator, I want to be unable to approve my own promotion, so that the rule cannot be avoided. | Refused. | W | T `two-person-rule` |
| AD-07 | As an administrator, I want to see everyone with their role and state, so that I handle a request quickly. | Role and state are written in words. | W | B `portals-audit` |

### Places

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| AD-08 | As an administrator, I want to add a hospital, clinic or pharmacy, so that staff can be linked to it. | Name and type are required; the address is optional. | W | C |
| AD-09 | As an administrator, I want to close or reopen a place, so that the list is true. | It is one switch; the change is logged. | W | C |
| AD-10 | As an administrator, I want to link staff to a place, so that membership checks work. | Works on the server; no screen offers it yet. | API | C |

### Oversight

| ID | Story | Accepted when | Where | Evidence |
|---|---|---|---|---|
| AD-11 | As an administrator, I want to be unable to read medical files, so that managing the system is not treating patients. | No medical permission exists for this role, and every attempt is refused. | W | T `auth-and-rbac` |
| AD-12 | As an administrator, I want to search the audit log, so that I can answer "who did what and when". | By action and by result (success or refused), newest first. | W | C |
| AD-13 | As an administrator, I want to know if the log was changed, so that it can be used as evidence. | A removed or edited entry is found, even the last one. | W | T `access-control` |
| AD-14 | As an administrator, I want to export the log, so that an auditor can work with it. | CSV that cannot run formulas when opened. | W | T `security-hardening-150` |
| AD-15 | As an administrator, I want to review emergency openings, so that misuse is found. | Each has its reason; I mark it justified or not. | W | B `portals-audit` |
| AD-16 | As an administrator, I want to see security flags, so that I react the same day. | Newest first, with type and time. | W | B `portals-audit` |
| AD-17 | As an administrator, I want to see unusual prescriptions, so that forgery is noticed. | Fixed rules look at a sample of 200 prescriptions; no screen shows it yet. | API | C |
| AD-18 | As an administrator, I want to get a weekly number of patients, prescriptions and dispensing, so that I follow how it is used. | Counts only, no names. | W | B `portals-audit` |
| AD-19 | As an administrator, I want to see AI use and cost, so that it stays within the budget. | Tokens, cache use and share of local answers per feature. | W | T `token-optimization` |
| AD-20 | As an administrator, I want to limit AI use per person per day, so that the cost cannot run away. | After the limit, local answers continue; danger signs always work. | server | T `token-optimization`, `vision` |
| AD-21 | As an administrator, I want to be sure no key or password is in the code, so that a public repository is safe. | Keys come from the environment and the server refuses to start in production without them. | server | T `crypto-readiness` |
| AD-22 | As an administrator, I want to keep the service up when a part is down, so that a failure is not a disaster. | `/ready` tells what is missing; a message explains it to users. | server | T `crypto-readiness`, `errors_and_status_test` |
| AD-23 | As an administrator, I want to handle a deletion request by law, so that we meet the deadline of 6 working days. | Not built as a function: the steps are in `COMPLIANCE_AND_LICENSING.md`. | – | GAP |
| AD-24 | As an administrator, I want to have old data removed by itself, so that we keep nothing longer than needed. | Not built: the periods are written down but nothing deletes automatically. | – | GAP |
| AD-25 | As an administrator, I want to manage medicine requests from pharmacies, so that the catalogue is complete. | Not built: the call answers "not implemented". | – | GAP |
