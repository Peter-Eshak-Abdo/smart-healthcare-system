# Compliance and Licensing (Egypt)

What Egyptian law asks of a system like SmartHealth, what the code already does, and what is still missing.

> **Not legal advice.** This was written by the project team from law-firm and government summaries (section 9), not
> from the Arabic text of the laws. A lawyer must check it, and the Personal Data Protection Centre (PDPC) must be
> consulted, before any real patient uses the system.
>
> **Status: a graduation project with fictitious data.** SmartHealth has no PDPC licence, no registered data
> protection officer and no health-authority approval. **No real patient data may be entered.**

## 1. Which rules apply

| Rule | Why it matters here |
|---|---|
| Personal Data Protection Law 151/2020 and its Executive Regulations (Decree 816/2025) | Health, genetic, biometric and children's data are "sensitive": a specific licence and written explicit consent are needed. The one-year grace period after the regulations ended around 1 November 2026, so **the law is fully enforceable now** |
| Cybercrime Law 175/2018 | Unauthorised access, and the duties of whoever runs the system |
| E-Signature Law 15/2004 | Legal weight of signed prescriptions. Our Ed25519 signature proves integrity, but it is **not** issued by a licensed Egyptian certificate provider |
| Medical Syndicate Law 45/1969 | Only licensed doctors diagnose and prescribe; medical confidentiality |
| Universal Health Insurance Law 2/2018 | Applies if the system is linked to public insurance |
| Ministry of Health, the National Digital Health Strategy 2025–2029, GAHAR | Facility licences and accreditation; expected standards for digital records |
| Egyptian Drug Authority (EDA) | Medicine data and prices; may treat clinical decision software as a medical device. **Confirm with the EDA** |
| Telemedicine | We found no dedicated licensing law; the framework was described as still evolving. SmartHealth offers no video consultation |

Penalties under Law 151/2020 reach EGP 5 million, and unlawful processing of sensitive data can mean prison. Managers
can be personally liable.

## 2. Requirement by requirement

**Done** = in the code. **Part** = partly. **Missing** = must be solved before real use.

| Requirement | State | How, or what is missing |
|---|---|---|
| Licence for sensitive data (controller and processor) | Missing | Apply to the PDPC; the review can take 90 working days |
| Registered data protection officer | Missing | Appoint and register one |
| Explicit, separate and informed consent | Done | Separate consent for terms, face data, sharing contacts, AI assistant and AI photo reading; boxes are empty by default; version and time are stored |
| Withdrawing is as easy as agreeing | Done | One button each for AI and face data. Revoking a doctor ends all of that doctor's access |
| Consent of a parent for a child | Missing | No parent accounts. AI is refused for anyone under 16. Do not register minors |
| Right to see the data and who opened it | Done | The patient's own file and access log |
| Right to correct | Part | The patient corrects what they reported; confirmed facts are corrected by a doctor. Phone and language change through the API only |
| Right to a copy of the data | Missing | No export function |
| Right to erasure | Part | Face template, reminders, contacts and unconfirmed allergies can be erased. **No function closes a whole account** |
| Answer requests in 6 working days | Part | A manual process is described in section 6 |
| Collect only what is needed | Done | A pharmacist sees one prescription; a paramedic sees the emergency profile only; logs and push messages carry no medical details |
| Security measures | Done | Section 3 |
| Record of processing activities | Done | Section 4 |
| Retention periods | Part | Written in section 5; **nothing is deleted automatically** |
| Breach notice: PDPC within 72 hours, people affected within 3 working days | Part | Plan in section 7, never rehearsed |
| Permit for sending data abroad | Missing | Firebase, Render, Vercel, Gemini and Groq may process data outside Egypt. Get a permit, or host in Egypt |
| Contracts with processors | Missing | Sign data processing agreements with every provider in use |

## 3. Protection in the code

- **In transit:** HTTPS with HSTS. **At rest:** Google encrypts Firestore; on top of that the server encrypts the National ID, phone
  numbers, clinical notes, complaints, free-text allergies and reactions, contacts, reminder names and doses with
  AES-256-GCM, each bound to its own record so that a value cannot be moved to another patient.
- **Not encrypted field by field:** name, email, date of birth, blood type, and allergy, illness and medicine codes. Safety checks and
  search need them; they rely on Google's encryption and on access control.
- **National ID search** uses a keyed hash, never the number itself.
- **Access:** 33 permissions in 5 roles, plus the patient's permission for each doctor. Administrators have no medical permission.
  The database refuses every direct connection from a browser or phone.
- **Audit:** every sensitive action is written to a chained log; changing or removing an entry is detected.
- **Accounts:** Firebase Authentication; authenticator codes for staff (`STAFF_MFA_REQUIRED=true` makes them compulsory and is **off by default**);
  passkeys, or the password again, for sensitive actions.
- **Face data:** the photo is deleted after a template is made; the template is transformed with a secret (so a stolen one is useless elsewhere and can be replaced) and erased when consent is withdrawn.

Details: `ARCHITECTURE.md` and `QUALITY-SECURITY-MATRIX-150.md`.

## 4. Record of processing activities

| Purpose | Data | Basis | Who receives it |
|---|---|---|---|
| Account and identity | Name, email, phone, National ID, birth date, sex | Consent and contract | Firebase Authentication, Firestore |
| Medical record | Allergies, illnesses, visits, medicines, prescriptions | Explicit consent; medical care | Doctors chosen by the patient; Firestore |
| Dispensing | One prescription, allergies, age, sex | Medical care | The pharmacist the patient goes to |
| Emergency | Emergency profile, contacts the patient allowed | Protection of life; every use reviewed | The paramedic on the case |
| Face identification | Protected face template | Separate explicit consent | Nobody outside the server |
| AI assistant, summaries, explanations | The question or the medical facts, after names and numbers are removed | Separate explicit consent | Google Gemini or Groq |
| AI photo reading | The photo **as it is**, which may show a name | Separate explicit consent | Google Gemini or Groq |
| Reminders | Device token; text without medical details | Contract | Firebase Cloud Messaging; an SMS company if configured |
| Security and accountability | Who did what, when, IP address | Legal duty | Administrators; the patient sees their own |

Without AI consent, the same functions answer from rules on our own server and nothing is sent out.

## 5. Data governance and retention

| Data | Keep for (proposal, to be confirmed by a lawyer) | Then |
|---|---|---|
| Medical record, prescriptions, dispensing | The period health law requires; until confirmed, do not delete | Delete or anonymise |
| Audit log | 6 years | Archive the chain head, then delete |
| Emergency sessions | 6 years | Delete |
| Face template | Until consent is withdrawn or the account closes | Erased at once |
| Assistant conversations | 90 days | Delete |
| AI cache | 30 days | Delete |
| Share codes, one-time codes, sessions | Minutes to days; they stop working by themselves | Delete old rows monthly |
| Backups | 3 months at most (7 daily, 4 weekly, 3 monthly) | Deleted |

Rules for the team:

1. Every kind of data has an owner: medical content, the medical director; accounts and logs, the security lead; AI, the AI lead.
2. Real data never leaves production. Development and tests use generated people only (the seeders refuse a cloud project unless its name is confirmed).
3. Production access is personal, uses a second factor, and is reviewed every 3 months.
4. A new use of data, or a new provider, needs an updated section 4, the officer's approval, and new consent if the purpose changes.
5. Keys are rotated as in `runbooks/key-rotation.md`; keys and passwords never enter the repository.
6. Emergency openings and security flags are reviewed every week in the administrator portal.

## 6. Handling a request from a person (6 working days)

1. Write down the date and confirm identity: signed-in account, or National ID in person.
2. **Copy of data:** an authorised engineer exports the person's documents and decrypts them on the server; send through the account, never by email. *(No tool exists yet.)*
3. **Correction:** the person or their doctor does it in the system, and the original stays in the history.
4. **Erasure:** delete what no law requires us to keep. For the rest, close the account, remove identifiers where possible, and explain in writing.
5. Record the request, the decision and the date. If refused, say how to complain to the PDPC.

## 7. If data leaks

| When | Do | Who |
|---|---|---|
| Hour 0–4 | Stop the leak: suspend accounts, end sessions, rotate keys, keep the logs | Security lead |
| Hour 4–24 | Find out whose data, what kind and how many; check the audit chain | Security lead, officer |
| **Within 72 hours of knowing** | Notify the PDPC: what happened, data and numbers, likely harm, measures taken | Officer |
| **Within 3 working days after that** | Tell the people affected in clear Arabic what to do | Officer, medical director |
| Within 14 days | Written review with fixes and dates | Everyone |

Technical steps: `runbooks/incident-response.md`.

## 8. Medical AI disclaimer and consent texts

These are drafts for a lawyer. The short versions are already in the app; the Arabic text is the binding one.

### 8.1 Medical AI disclaimer

> **تنبيه مهم.** المساعد الذكي في سمارت هيلث أداة معلومات فقط، ومش بديل عن الدكتور أو الصيدلي. هو مابيشخّصش، ومابيكتبش روشتة،
> ومابيحددش جرعات، وممكن يغلط. ماتوقفش دواء ولا تغيّر جرعته بناءً على كلامه. لو فيه ألم في الصدر، صعوبة في التنفس، ضعف مفاجئ في ناحية من
> الجسم، نزيف شديد أو فقدان وعي: **اتصل بـ123 فوراً** وماتستناش رد.

> **Important.** The SmartHealth assistant gives information only and does not replace a doctor or pharmacist. It does not diagnose,
> prescribe or set doses, and it can be wrong. Never stop or change a medicine because of what it says. For chest pain, trouble
> breathing, sudden weakness on one side, heavy bleeding or loss of consciousness, **call 123 at once**.

For staff: alerts, summaries, dictated notes and fraud flags support a decision and never make it. The rule tables are incomplete and were
**not reviewed by a clinical pharmacist**; no alert does not mean no danger.

### 8.2 Processing medical data

> أوافق بكامل إرادتي على إن سمارت هيلث يجمع ويحفظ بياناتي الشخصية والصحية (الاسم، الرقم القومي، الموبايل، الحساسية، الأمراض، الزيارات،
> الأدوية والروشتات) عشان يقدّملي ملف طبي وروشتات وحجز، وعشان الطوارئ. فاهم إن الدكتور مابيشوفش ملفي إلا بإذني ولمدة محددة، وإن المسعف يقدر يشوف
> بيانات الطوارئ لإنقاذ حياتي وهيوصلني إشعار بكده، وإن بياناتي ممكن تتخزن خارج مصر بتصريح من الجهة المختصة. أقدر أشوف بياناتي وأصححها وأطلب نسخة منها أو
> مسحها، وأسحب موافقتي في أي وقت، وأشتكي لمركز حماية البيانات الشخصية.

> I freely agree that SmartHealth collects and keeps my personal and health data (name, National ID, phone, allergies, illnesses,
> visits, medicines and prescriptions) to give me a medical file, prescriptions and booking, and for emergencies. A doctor sees my file only
> with my permission and for a limited time; a paramedic may see my emergency data to save my life, and I will be told. My data may be
> stored outside Egypt under a permit. I may see, correct, copy or erase my data, withdraw at any time, and complain to the PDPC.

### 8.3 Face data

> أوافق على إن سمارت هيلث يحوّل صور وشي لبصمة رقمية مشفّرة، **لغرض واحد: التعرّف عليّ في الطوارئ أو عند صرف الدواء**. الصور بتتمسح بعد كده على طول.
> الموافقة دي اختيارية، ورفضي مابيمنعنيش من أي خدمة، وأقدر أمسح البصمة في أي وقت.

> I agree that SmartHealth turns pictures of my face into an encrypted template **for one purpose: recognising me in an emergency or when
> medicine is dispensed**. The pictures are then deleted. This is optional, refusing does not limit any service, and I can erase the template at any time.

### 8.4 AI services

> **المساعد:** أوافق على إرسال أسئلتي ومعلوماتي الطبية اللازمة، بعد شيل اسمي وأرقامي، لخدمة ذكاء اصطناعي ممكن تكون خارج مصر.
> **الصور:** أوافق على إرسال الصورة **زي ما هي**، وعارف إنها ممكن يكون فيها اسمي. كل موافقة لوحدها، وأقدر ألغيها من صفحة الأمان، والخدمة بتكمل من غيرهم بإجابات من السيرفر بتاعنا.

> **Assistant:** I agree that my questions and the medical facts needed, with my name and numbers removed, go to an AI service that may be outside
> Egypt. **Photos:** I agree that the photo is sent **as it is** and know it may show my name. Each is separate, can be withdrawn on the security
> page, and the service continues without them with answers from our own server.

### 8.5 Parent or guardian (not used yet)

> أنا ولي أمر الطفل ........ ورقمي القومي ........، وأوافق على معالجة بياناته الصحية للأغراض المذكورة فوق فقط، ومن غير أي خدمات ذكاء اصطناعي.

> I, the legal guardian of ........, National ID ........, agree to the processing of the child's health data for the purposes above only, without any AI service.

## 9. Sources

- CMS: [Executive Regulations issued, one-year countdown](https://cms.law/en/are/legal-updates/egypt-s-pdpl-executive-regulations-issued-one-year-compliance-countdown-begins)
- A&O Shearman: [Grace period ends](https://www.aoshearman.com/en/insights/ao-shearman-on-data/egypt-personal-data-protection-law-grace-period-ends-and-full-compliance-is-required)
- Clyde & Co: [Regulatory update on data privacy, January 2026](https://www.clydeco.com/en/insights/2026/01/egypt-regulatory-update-on-data-privacy)
- Andersen: [Telemedicine in Egypt](https://eg.andersen.com/telemedicine-in-egypt/)
- US Trade Administration: [Medical device registration](https://www.trade.gov/market-intelligence/egypt-registration-medical-devices)
- Ahram Online: [report on digital health](https://english.ahram.org.eg/News/586471.aspx)

The sources disagree on two points: the last day of the grace period (31 October or 1 November 2026) and the lowest fine (EGP 50,000 or 200,000).

## 10. Software and data licences

| Part | Licence | Duty |
|---|---|---|
| SmartHealth code | MIT (`LICENSE`) | Keep the notice |
| About 820 npm packages | MIT, Apache-2.0, ISC, BSD, 0BSD and similar | Keep notices when distributing |
| `sharp` / libvips | LGPL-3.0-or-later | Used unmodified as a separate library; name it and allow replacement |
| `lightningcss` | MPL-2.0 | Build tool only |
| `caniuse-lite` data | CC-BY-4.0 | Attribution |
| Flutter and its packages | Mostly BSD-3-Clause, MIT, Apache-2.0 | The app must show Flutter's licence page; **no screen opens it yet**. Not checked package by package |
| zxing-wasm (QR reading in the browser) | MIT | `mobile-app/web/vendor/zxing/LICENSE` |
| YuNet face detector | MIT | `backend-api/models/face/LICENSE-yunet-MIT.txt` |
| SFace recognition model | Apache-2.0 | `backend-api/models/face/LICENSE-sface-Apache-2.0.txt` |
| Egyptian medicine names and prices | CC0 ([karem505/egyptian-drug-database](https://github.com/karem505/egyptian-drug-database), 20 June 2026) | None, but it is **not an official EDA price list**; the date is always shown |
| Interaction, allergy and triage tables | Written by the team | Need a clinical pharmacist's review. The design planned to import DDInter 2.0 (non-commercial licence, CC BY-NC-SA 4.0). It was not imported; one seed row still carries the label `ddinter` |
| ICD-10 codes | World Health Organization | Commercial or national use needs WHO's terms |
| Fonts from Google Fonts | OFL or Apache-2.0 | Keep the licence |
| Hospital and pharmacy names in the demo data | Real names, fictitious links | No partnership exists. Replace them before any public launch |

## 11. Before the first real patient

- [ ] A lawyer reviews this file and the consent texts
- [ ] PDPC licence, registered officer, permit for data abroad or hosting in Egypt
- [ ] Data processing agreements with Google, Render, Vercel, Groq and the SMS company
- [ ] EDA answer on whether the software is a medical device; Ministry of Health and facility approvals
- [ ] A clinical pharmacist reviews the safety rules; the face engine is tested on a large Egyptian sample
- [ ] Build: data export, account closure, automatic deletion, parental consent
- [ ] `STAFF_MFA_REQUIRED=true`; demo accounts removed; a security test by an outside company
- [ ] One rehearsal of the leak plan and one restore from backup
