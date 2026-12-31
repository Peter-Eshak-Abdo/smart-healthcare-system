## 3.10 Final Web Showcase

The pictures in this section were taken by the automated browser tests while they acted as each role on the live site with the demo data. The desktop size is 1440 by 900 pixels and the phone size 390 by 844.

### 3.10.1 Entrance

The start page names the promise of the system before its functions: the patient decides who opens the file. Each portal has a card, and registration is one press away ({fig:web-landing-desktop}). The same page exists in English, from left to right ({fig:web-landing-en-desktop}).

![web-landing-desktop](screenshots/web-landing-desktop.png){h=2.35} Start page in Arabic, desktop

![web-landing-en-desktop](screenshots/web-landing-en-desktop.png){h=2.35} Start page in English, desktop

The sign-in page ({fig:web-login-desktop}) has two fields, the link to reset a password and the link to register.

![web-login-desktop](screenshots/web-login-desktop.png){h=2.35} Sign-in page, desktop

In the first step of registration ({fig:web-signup-step1-desktop}) the role is chosen with four cards. The second step ({fig:web-signup-patient-desktop}) shows the fields of the chosen role; both buttons, back and create, stay visible.

![web-signup-step1-desktop](screenshots/web-signup-step1-desktop.png){h=2.35} Registration, step 1

![web-signup-patient-desktop](screenshots/web-signup-patient-desktop.png){h=2.35} Registration, step 2 for a patient

A doctor gives a licence number and specialty instead ({fig:web-signup-doctor-desktop}). The reset page ({fig:web-reset-desktop}) gives the same answer for a known and an unknown address.

![web-signup-doctor-desktop](screenshots/web-signup-doctor-desktop.png){h=2.35} Registration, step 2 for a doctor

![web-reset-desktop](screenshots/web-reset-desktop.png){h=2.35} Password reset

[[phones: web-landing-mobile, web-login-mobile, web-signup-patient-mobile, web-reset-mobile]] Entrance on a phone: start page, sign-in, registration and password reset

### 3.10.2 Patient

The overview ({fig:web-patient-home-desktop}) puts the facts that matter in an emergency first: blood type, allergies and chronic illnesses. A fact that the patient reported and a fact that a doctor confirmed carry different labels.

![web-patient-home-desktop](screenshots/web-patient-home-desktop.png){h=2.35} Patient: overview with critical facts

The appointments page ({fig:web-patient-appointments-desktop}) combines search, free times and the list of visits. {fig:web-booking-taken-desktop} shows what happens when another patient takes the time a moment earlier: the service refuses with `APPT_SLOT_TAKEN`, the page explains it in plain words, and the list of free times is loaded again.

![web-patient-appointments-desktop](screenshots/web-patient-appointments-desktop.png){h=2.35} Patient: appointments

![web-booking-taken-desktop](screenshots/web-booking-taken-desktop.png){h=2.35} Patient: the chosen time was taken by somebody else

Prescriptions ({fig:web-patient-prescriptions-desktop}) are grouped by state. The pickup code ({fig:web-patient-pickup-desktop}) appears after the patient has confirmed the identity; a ring shows the ten minutes that remain.

![web-patient-prescriptions-desktop](screenshots/web-patient-prescriptions-desktop.png){h=2.35} Patient: prescriptions

![web-patient-pickup-desktop](screenshots/web-patient-pickup-desktop.png){h=2.35} Patient: pickup code with remaining time

The medicines page ({fig:web-patient-medicines-desktop}) shows the doses of the day. The sharing page ({fig:web-patient-share-code-desktop}) creates a six-digit code and lists doctors who have access, with a button that ends it.

![web-patient-medicines-desktop](screenshots/web-patient-medicines-desktop.png){h=2.35} Patient: medicine schedule

![web-patient-share-code-desktop](screenshots/web-patient-share-code-desktop.png){h=2.35} Patient: share code and access control

{fig:web-patient-assistant-desktop}, {fig:web-assistant-thinking-desktop} and {fig:web-assistant-reply-desktop} show the assistant before, during and after a harmless question. In {fig:web-assistant-emergency-desktop} the patient wrote about chest pain and a numb arm; the emergency view replaced the conversation without asking a model.

![web-patient-assistant-desktop](screenshots/web-patient-assistant-desktop.png){h=2.35} Assistant: start

![web-assistant-thinking-desktop](screenshots/web-assistant-thinking-desktop.png){h=2.35} Assistant: the answer is being prepared

![web-assistant-reply-desktop](screenshots/web-assistant-reply-desktop.png){h=2.35} Assistant: answer to a harmless question

![web-assistant-emergency-desktop](screenshots/web-assistant-emergency-desktop.png){h=2.35} Assistant: danger signs lead to the emergency number

[[phones: web-patient-home-mobile, web-patient-appointments-mobile, web-booking-taken-mobile, web-patient-prescriptions-mobile]] Patient on a phone: overview, appointments, refused booking and prescriptions

[[phones: web-patient-pickup-mobile, web-patient-medicines-mobile, web-assistant-reply-mobile, web-assistant-emergency-mobile]] Patient on a phone: pickup code, medicines, assistant and emergency view

[[phones: web-patient-access-mobile, web-patient-security-mobile, web-patient-history-mobile, web-notifications-mobile]] Patient on a phone: access, security, history and notifications

### 3.10.3 Doctor

The doctor's start page ({fig:web-doctor-home-desktop}) shows the queue of the day. The clinic page ({fig:web-doctor-clinic-desktop}) holds the published hours, the length of a visit and the fee, from which the free times are computed.

![web-doctor-home-desktop](screenshots/web-doctor-home-desktop.png){h=2.35} Doctor: start page

![web-doctor-clinic-desktop](screenshots/web-doctor-clinic-desktop.png){h=2.35} Doctor: clinic hours and appointments

The chart ({fig:web-doctor-chart-desktop}) keeps allergies in view while the doctor moves between the sections. In the visit form ({fig:web-doctor-encounter-desktop}) the complaint, examination, diagnosis and plan have separate fields.

![web-doctor-chart-desktop](screenshots/web-doctor-chart-desktop.png){h=2.35} Doctor: chart of a patient

![web-doctor-encounter-desktop](screenshots/web-doctor-encounter-desktop.png){h=2.35} Doctor: recording a visit

{fig:web-doctor-rx-blocked-desktop} shows the most important moment of the system. The patient is allergic to penicillin and the doctor chose a medicine that contains amoxicillin. The signature is blocked and the reason is named. After a change of medicine the prescription is signed ({fig:web-doctor-rx-signed-desktop}).

![web-doctor-rx-blocked-desktop](screenshots/web-doctor-rx-blocked-desktop.png){h=2.35} Doctor: a dangerous medicine blocks the signature

![web-doctor-rx-signed-desktop](screenshots/web-doctor-rx-signed-desktop.png){h=2.35} Doctor: signed prescription

[[phones: web-doctor-home-mobile, web-doctor-chart-mobile, web-doctor-rx-blocked-mobile, web-doctor-rx-signed-mobile]] Doctor on a phone: start page, chart, blocked medicine and signed prescription

### 3.10.4 Pharmacist

The pharmacist scans a code or types the number of a paper copy ({fig:web-pharmacy-desktop}). A genuine code opens the prescription with a green seal ({fig:web-pharmacy-genuine-desktop}). In {fig:web-pharmacy-forged-desktop} one character of the code was changed; the signature no longer fits, and nothing about the prescription is shown.

![web-pharmacy-desktop](screenshots/web-pharmacy-desktop.png){h=2.35} Pharmacist: start page

![web-pharmacy-genuine-desktop](screenshots/web-pharmacy-genuine-desktop.png){h=2.35} Pharmacist: verified signature

![web-pharmacy-forged-desktop](screenshots/web-pharmacy-forged-desktop.png){h=2.35} Pharmacist: invalid signature

The dispensing form ({fig:web-pharmacy-dispense-desktop}) proposes the remaining quantity for each medicine and accepts less. The confirmation is in {fig:web-pharmacy-done-desktop}.

![web-pharmacy-dispense-desktop](screenshots/web-pharmacy-dispense-desktop.png){h=2.35} Pharmacist: dispensing form

![web-pharmacy-done-desktop](screenshots/web-pharmacy-done-desktop.png){h=2.35} Pharmacist: dispensing recorded

[[phones: web-pharmacy-mobile, web-pharmacy-genuine-mobile, web-pharmacy-forged-mobile, web-pharmacy-dispense-mobile]] Pharmacist on a phone: start page, genuine code, forged code and dispensing

### 3.10.5 Emergency crew

The console ({fig:web-er-desktop}) offers three ways to identify a patient. The profile ({fig:web-er-profile-desktop}) starts with blood type and allergies in the largest text; a counter shows the time that remains.

![web-er-desktop](screenshots/web-er-desktop.png){h=2.35} Emergency crew: identification by face, card or National ID

![web-er-profile-desktop](screenshots/web-er-profile-desktop.png){h=2.35} Emergency crew: critical profile

[[phones: web-er-mobile, web-er-profile-mobile]] Emergency crew on a phone: identification and critical profile

### 3.10.6 Administrator

The overview ({fig:web-admin-home-desktop}) shows numbers without names of patients. Licences are reviewed on the users page ({fig:web-admin-users-desktop}).

![web-admin-home-desktop](screenshots/web-admin-home-desktop.png){h=2.35} Administrator: overview

![web-admin-users-desktop](screenshots/web-admin-users-desktop.png){h=2.35} Administrator: users and licences

The system page ({fig:web-admin-system-desktop}) joins health and backup. Each part of the system has a state, and the list of backups shows size, content and the result of the last check.

![web-admin-system-desktop](screenshots/web-admin-system-desktop.png){h=2.35} Administrator: system health and backups

The audit page ({fig:web-admin-audit-desktop}) can check the whole chain. Emergency openings wait for a review ({fig:web-admin-emergency-review-desktop}).

![web-admin-audit-desktop](screenshots/web-admin-audit-desktop.png){h=2.35} Administrator: audit log

![web-admin-emergency-review-desktop](screenshots/web-admin-emergency-review-desktop.png){h=2.35} Administrator: review of emergency openings

The bell in the header exists in every portal ({fig:web-notifications-desktop}). Its texts name an event and not a medical fact.

![web-notifications-desktop](screenshots/web-notifications-desktop.png){h=2.35} Notifications panel

[[phones: web-admin-home-mobile, web-admin-users-mobile, web-admin-system-mobile, web-admin-audit-mobile]] Administrator on a phone: overview, users, system and audit log
