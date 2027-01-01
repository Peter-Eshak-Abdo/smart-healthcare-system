<div align="center">

<img src="docs/assets/readme/hero.svg" width="100%" alt="SmartHealth: one identity, one medical record, one secure healthcare system">

<table>
<tr>
<td align="center" width="200"><img src="docs/assets/readme/logo-university.png" width="112" alt="Suez Canal University"><br><b>Suez Canal University</b></td>
<td align="center" width="320"><h3>Graduation project<br>2026 / 2027</h3>سمارت هيلث<br>هوية واحدة · ملف طبي واحد · نظام صحي آمن</td>
<td align="center" width="200"><img src="docs/assets/readme/logo-faculty.png" width="112" alt="Faculty of Computers and Information"><br><b>Faculty of Computers and Information</b></td>
</tr>
</table>

<img src="docs/assets/readme/typing.svg" alt="Five roles, one medical record. Prescriptions signed with Ed25519. AI assistant with RAG and automatic failover. Emergency profile in seconds. Arabic and English, web and Android.">

[![CI](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/ci.yml)
[![Nightly security](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/nightly.yml/badge.svg)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/nightly.yml)
[![Backup drill](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/backup-drill.yml/badge.svg)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/backup-drill.yml)
[![Release](https://img.shields.io/github/v/release/Peter-Eshak-Abdo/smart-healthcare-system?label=release&color=1d6fd8)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-1d6fd8.svg)](LICENSE)

![API tests](https://img.shields.io/badge/API_tests-551%2F551-2ea44f)
![Web tests](https://img.shields.io/badge/web_tests-357%2F357-2ea44f)
![Flutter tests](https://img.shields.io/badge/Flutter_tests-181%2F181-2ea44f)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Flutter](https://img.shields.io/badge/Flutter-3.47-02569B?logo=flutter&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%7C%20Firestore%20%7C%20FCM-DD2C00?logo=firebase&logoColor=white)
![Android](https://img.shields.io/badge/Android-APK-34A853?logo=android&logoColor=white)

<img src="docs/assets/readme/numbers.svg" alt="8 roles, 1,089 automated tests, 2 live sites and an Android app, AES-256 field encryption, Ed25519 signed prescriptions">

</div>

## Try it now

| | Link | For |
|---|---|---|
| 🌐 **Web portal** | **[smart-healthcare-system-web-admin.vercel.app](https://smart-healthcare-system-web-admin.vercel.app)** | All eight roles |
| 📱 **Patient site** | **[smart-healthcare-system-cce19.web.app](https://smart-healthcare-system-cce19.web.app)** | Patient, pharmacist, emergency crew |
| 🤖 **Android app** | **[Download smarthealth.apk](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/releases/latest/download/smarthealth.apk)** | Same as the patient site, plus camera, notifications and an offline emergency card |
| 🧪 **Testing guide** | **[info.md](info.md)** | Demo accounts and click-by-click steps for every role |
| 📘 **Graduation book** | **[PDF](docs/Smart-Healthcare-System-Documentation.pdf)** · [Word](docs/Smart-Healthcare-System-Documentation.docx) | 170 pages, 136 figures |

> [!NOTE]
> A demonstration with fictitious people. It has no licence for real patient data. If the patient site does not open on your network, use the web portal: it does the same.

## What it does

A patient has one medical record. A doctor opens it only with the patient's permission and signs prescriptions that nobody can forge. A pharmacist checks the
signature and dispenses once. An emergency crew sees blood type, allergies and medicines in seconds. An administrator sees who did what, but never a diagnosis.

| | |
|---|---|
| 👥 **Eight roles** | Patient, doctor, secretary, pharmacist, pharmacy manager and staff, emergency crew and administrator. Each has its own portal, its own icon, and permissions checked by the server |
| ✍️ **Sealed prescriptions** | Every prescription is signed with **Ed25519**. One changed letter and the pharmacist sees "do not dispense" |
| 💳 **Payments** | InstaPay with a check by the receiver, cash, or a payment company (test mode). A ledger that only grows, refunds, disputes, and receipts with a QR check. [30 special cases, each with a test](docs/payment_edge_cases_and_stories.md) |
| 🛵 **Medicine to the door** | The cart is filled from the prescription; stock, delivery fee by district, map and a live timeline |
| 🏥 **Clinic and pharmacy teams** | A queue with waiting times, days off that move or refund everybody, shifts with the cash drawer, stock with dates, and [a connection for the till a pharmacy already has](docs/pharmacy_integration_api.md) |
| 🛡️ **Safety by rules, not by AI** | Interactions, allergies and danger signs are checked by fixed rules. "Chest pain" always leads to 123, without asking a model |
| 🤖 **AI with a safety net** | Answers come from our own sources (RAG), are checked by a second model call and by rules, and show the source. Several Gemini keys in turn, then Groq, then a local answer |
| 🚑 **Emergency identification** | National ID, signed QR card or face. Each opening is logged and the patient is told |
| 🔔 **Notifications in three states** | App open, in the background or closed; a tap opens the right page. No medical detail on the lock screen |
| 📶 **Works without internet** | Both sites install like an app. The assistant, the saved medical card and today's medicines open with no connection; changes wait and go on by themselves |
| ⏰ **Medicine reminders** | Own times, "later", and progress of the week. The Android app rings even when it is closed and offline |
| 👵 **For every age** | One press for Senior Comfort or a simple layout; text size, colour-blind colours, voice. Every page has a guide with steps, numbered pictures, a film, a voice and a walk over the real page |
| 💾 **Backup and restore** | Daily, encrypted and read back. A weekly drill restores everything on GitHub |
| 🔐 **Hardening** | AES-256-GCM fields, tamper-evident audit chain, rate limits, strict content policy, no stack traces |

## See it

<table>
<tr>
<td width="50%"><img src="docs/assets/readme/rx-blocked.webp" alt="Doctor: a penicillin is blocked because of an allergy"><br><b>Doctor.</b> Augmentin is stopped: the patient is allergic to penicillin</td>
<td width="50%"><img src="docs/assets/readme/dispense.webp" alt="Pharmacist: signature verified, allergies shown"><br><b>Pharmacist.</b> The seal is genuine; allergies are in view before dispensing</td>
</tr>
<tr>
<td><img src="docs/assets/readme/emergency.webp" alt="Emergency console with blood type and allergies"><br><b>Emergency.</b> High contrast, only what saves a life</td>
<td><img src="docs/assets/readme/assistant.webp" alt="The assistant turns chest pain into a call to 123"><br><b>Assistant.</b> A danger sign becomes a call to 123</td>
</tr>
</table>

<details>
<summary><b>📱 On the phone</b></summary>
<br>
<table>
<tr>
<td align="center"><img src="docs/assets/readme/m-patient.webp" width="210" alt="Patient home with the medical card"><br>Medical card</td>
<td align="center"><img src="docs/assets/readme/m-booking.webp" width="210" alt="Booking a doctor"><br>Booking</td>
<td align="center"><img src="docs/assets/readme/m-pickup.webp" width="210" alt="Pickup QR code"><br>Pickup code</td>
</tr>
<tr>
<td align="center"><img src="docs/assets/readme/m-pharmacy.webp" width="210" alt="Pharmacist: genuine prescription"><br>Genuine prescription</td>
<td align="center"><img src="docs/assets/readme/m-emergency.webp" width="210" alt="Emergency profile"><br>Emergency profile</td>
<td align="center"><img src="docs/assets/readme/m-assistant.webp" width="210" alt="Assistant: call 123"><br>Danger sign</td>
</tr>
</table>
</details>

<details>
<summary><b>🖥️ More of the web portal</b></summary>
<br>
<table>
<tr>
<td width="50%"><img src="docs/assets/readme/landing.webp" alt="Start page in English"><br>Start page</td>
<td width="50%"><img src="docs/assets/readme/patient.webp" alt="Patient overview"><br>Patient overview</td>
</tr>
<tr>
<td><img src="docs/assets/readme/rx-signed.webp" alt="Prescription signed"><br>Prescription signed</td>
<td><img src="docs/assets/readme/forged.webp" alt="A forged code is refused"><br>A forged code is refused</td>
</tr>
<tr>
<td><img src="docs/assets/readme/admin.webp" alt="Administrator overview"><br>Administrator overview</td>
<td><img src="docs/assets/readme/system.webp" alt="Health of every service"><br>Health of every service</td>
</tr>
</table>
</details>

All pictures were taken on the live sites.

## How it works

```mermaid
flowchart LR
  WEB["Web portal<br/>Next.js 16 · Vercel"] --> API
  APP["Patient site and Android app<br/>Flutter"] --> API
  API["API<br/>Express 5 · Render"] --> SAFE["Safety rules<br/>Ed25519 · AES-256-GCM"]
  API --> AI["Assistant with RAG<br/>Gemini → Groq → local"]
  API --> FS[("Firestore")]
  API --> REDIS[("Redis<br/>one-time codes, limits")]
  API --> FCM["Push notifications"]
  WEB -. sign-in .-> AUTH["Firebase Auth"]
  APP -. sign-in .-> AUTH
```

The apps never read the database themselves. Every request passes one place that checks the role, the patient's permission and the limits, and writes the audit log.

<details>
<summary><b>📐 Architecture and flow diagrams</b></summary>
<br>

**System architecture**

<img src="docs/assets/readme/d-architecture.webp" width="760" alt="System architecture">

**A prescription, from the doctor to the pharmacy**

<img src="docs/assets/readme/d-sequence-prescription.webp" width="700" alt="Sequence diagram of a prescription">

**What happens when an AI key fails**

<img src="docs/assets/readme/d-failover.webp" width="600" alt="Failover between AI providers">

**Notifications**

<img src="docs/assets/readme/d-sequence-notification.webp" width="700" alt="Sequence diagram of a notification">

**Data model**

<img src="docs/assets/readme/d-erd-overview.webp" width="760" alt="Overview of the data model">

All 39 diagrams: [docs/assets/diagrams](docs/assets/diagrams).
</details>

<details>
<summary><b>🔐 Security in detail</b></summary>
<br>

- **Permissions:** each route names the permission it needs. A doctor also needs the patient's, and withdrawing it ends all access at once.
- **Encryption:** National IDs, phone numbers, notes and free-text allergies are encrypted field by field, each bound to its own record.
- **Prescriptions:** signed in canonical form. A signed one cannot be edited, and dispensing is one transaction, so two pharmacies cannot both hand it out.
- **Audit:** each entry holds the SHA-256 of the one before. A changed or missing entry is found by the administrator page and by the nightly check.
- **Faces:** pictures are never stored, only an encrypted template, and only with consent.
- **AI and privacy:** nothing goes to a model before the patient agrees; names, phones and IDs are removed first.

Reporting a weakness: [SECURITY.md](SECURITY.md).
</details>

<details>
<summary><b>⚙️ Run it on your computer</b></summary>
<br>

Needs Node.js 24, Flutter 3.47 and Java 21. No Docker, no cloud account and no real keys.

```bash
npm install
npm run build -w @smarthealth/ui-tokens && npm run build -w @smarthealth/contracts

npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth   # terminal 1
npm run dev:emulator -w backend-api -- --seed-lite                                    # terminal 2, API :4000
npm run dev:emulator -w web-admin                                                     # terminal 3, web :3000
cd mobile-app && flutter pub get && flutter gen-l10n && flutter run -d chrome         # terminal 4
```

Windows notes and cloud setup: [req.md](req.md). Settings: [env.example](env.example).
</details>

<details>
<summary><b>✅ Tests</b></summary>
<br>

| Suite | Command | Result |
|---|---|---|
| API | `npm test -w backend-api` | 551 of 551 |
| Web | `npm test -w web-admin` | 357 of 357 |
| Flutter | `cd mobile-app && flutter test` | 181 of 181 |
| Browser, local | `cd web-admin && npx playwright test --workers=2` | Every role on desktop, tablet and phone |
| Browser, live sites | `gh workflow run live-e2e.yml` | [Test report](docs/qa_e2e_report.md) |

The live run spends part of the daily free database reads: once a day at most, never the day before a presentation.
</details>

<details>
<summary><b>🗂️ Folders and documents</b></summary>
<br>

```text
backend-api/    API, safety rules, AI and RAG, backup      (Express 5, TypeScript)
web-admin/      web portal for all roles                   (Next.js 16, Tailwind 4)
mobile-app/     patient site and Android app               (Flutter)
packages/       contracts (Zod, OpenAPI) and design tokens
firebase/       database rules and indexes
scripts/docs/   text and tools of the graduation book
docs/           documents, pictures, runbooks
```

| Read | For |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System, data, AI and security as built |
| [payment_edge_cases_and_stories.md](docs/payment_edge_cases_and_stories.md) | How money moves, 30 special cases and 30 user stories with their tests |
| [pharmacy_integration_api.md](docs/pharmacy_integration_api.md) | Connecting a pharmacy's own till |
| [HANDOFF.md](docs/HANDOFF.md) | Current state, known limits, defence checklist |
| [qa_e2e_report.md](docs/qa_e2e_report.md) | Test evidence for both live sites |
| [github_research_improvements.md](docs/github_research_improvements.md) | Open-source research, measured speed, plans after the defence |
| [DEMO-ACCOUNTS.md](docs/DEMO-ACCOUNTS.md) | The 24 demo accounts |
| [COMPLIANCE_AND_LICENSING.md](docs/COMPLIANCE_AND_LICENSING.md) | Egyptian law, consent texts, licences |
| [USER_STORIES_200.md](docs/USER_STORIES_200.md) · [EDGE_CASES_200.md](docs/EDGE_CASES_200.md) | What it does and what can go wrong, with evidence |
| [runbooks](docs/runbooks) | Deploy, roll back, keys, backup, incidents |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute |
</details>

## Supervision

With gratitude to our supervisors at the **Faculty of Computers and Information, Suez Canal University**:

<table>
<tr>
<td align="center" width="360"><h3>Dr. Sara Mongy</h3>Supervisor<br><sub>Faculty of Computers and Information<br>Suez Canal University</sub></td>
<td align="center" width="360"><h3>Dr. Mohamed Abdallah</h3>Teaching Assistant<br><sub>Faculty of Computers and Information<br>Suez Canal University</sub></td>
</tr>
</table>

## Team

<table>
<tr>
<td align="center" width="25%"><b>Mariam Ibrahim Farouk Ashour</b><br>مريم ابراهيم فاروق عاشور<br><sub>Team member</sub></td>
<td align="center" width="25%"><b>Mariam El-Sayed Abd Rabbo</b><br>مريم السيد عبدربه<br><sub>Team member</sub></td>
<td align="center" width="25%"><b>Dareen Shady Hussein</b><br>دارين شادي حسين<br><sub>Team member</sub></td>
<td align="center" width="25%"><b>Peter Eshak Abdo Gabra</b><br>بيتر اسحاق عبده جبره<br><sub>Team member, repository owner<br><a href="https://github.com/Peter-Eshak-Abdo">@Peter-Eshak-Abdo</a></sub></td>
</tr>
<tr>
<td align="center"><b>John Khalil Tawfik Khalil</b><br>جون خليل توفيق خليل<br><sub>Team member</sub></td>
<td align="center"><b>Peter Emad Armanious Mohareb</b><br>بيتر عماد ارمانيوس محارب<br><sub>Team member</sub></td>
<td align="center"><b>Maher Romany Helmy Farhan</b><br>ماهر روماني حلمي فرحان<br><sub>Team member</sub></td>
<td align="center"><b>Mohamed Saged Hamed Abdelsalam</b><br>محمد ساجد حامد عبدالسلام<br><sub>Team member</sub></td>
</tr>
</table>

<div align="center">

Released under the [MIT License](LICENSE) · [Report a problem](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues)

<img src="docs/assets/readme/footer.svg" width="100%" alt="">

</div>
