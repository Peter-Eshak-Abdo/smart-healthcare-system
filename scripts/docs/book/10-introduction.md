# Chapter 1: Introduction

## 1.1 Introduction and Healthcare Context in Egypt

Egypt is changing how it pays for health care and how it records it. Law No. 2 of 2018 created the Universal Health Insurance System, which is being introduced governorate by governorate [1]. The first phase covers six of them: Port Said, Ismailia, Suez, South Sinai, Luxor and Aswan [2]. The health authority is connecting facilities and introducing electronic medical records as the system moves to its second phase; in Minya alone, 265 primary care facilities were digitised [3]. A national compact with the World Bank aims to extend coverage to about 18.5 million more people by 2030 [2]. Suez Canal University stands in one of the first governorates to live with this change, so the subject of this project is close to home.

Inside the public insurance system, then, digital records are arriving. Outside it, much of daily care happens in private clinics and neighbourhood pharmacies and is paid directly by the patient. The World Health Organization's regional profile put out-of-pocket payments at 62 per cent of current health expenditure in Egypt in 2017 [4]. A person may therefore see a cardiologist in one city, a dentist in another and a pharmacist on every corner, and none of them is connected to the others.

Paper is the normal link between them. A report about the Egyptian company Yodawy states that more than 90 per cent of prescriptions and insurance claims in the country are recorded on paper [5]. Paper has costs that go beyond inconvenience. The World Health Organization estimates that medication errors cost the world about 42 billion US dollars a year, almost one per cent of global health expenditure [6]. In a hospital in Riyadh, researchers compared 398 prescriptions and found errors in 35.7 per cent of the handwritten ones and in 2.5 per cent of the electronic ones [7]. We found no comparable measurement for Egyptian pharmacies, and we do not claim one; but the way prescriptions are written here gives no reason to expect a better figure. A benchmark published in 2026 describes Egyptian prescriptions as a mixture of Latin medicine names and colloquial Arabic instructions that changes script and direction on the same line [8].

The third element of the context is the telephone in the patient's hand. A system that wants to reach Egyptian patients must work on a phone, speak Egyptian Arabic, tolerate a weak connection, and be understandable to a person who has never used a medical application. These conditions shaped the design as much as any technical choice.

## 1.2 Problem Statement

The project addresses one central problem: **medical information in Egypt does not follow the patient, and nobody along the way can check whether it is true.** It appears in six concrete forms.

1. **The scattered record.** Allergies, chronic illnesses and current medicines are known only to the patient's memory. A doctor who does not know about a penicillin allergy can prescribe a medicine that contains penicillin under another name.
2. **The prescription that cannot be verified.** A paper prescription can be photocopied, edited, or dispensed twice. The pharmacist has no means of confirming who wrote it.
3. **The silent emergency.** When a patient is unconscious, the crew cannot ask about blood type, allergies or anticoagulants, exactly when the answer matters most.
4. **Uncontrolled access.** Where digital records exist, the patient often does not know who opened them. A record without visible control is a new risk and not only a solution.
5. **Medical questions answered by strangers.** People describe symptoms in Egyptian Arabic to search engines and general chat programs that may play down a danger, or give a dose with confidence and without a source.
6. **Fragile operation.** Student and small commercial systems often fail for ordinary reasons: a free service reaches its limit, a key expires, a database is lost and there is no copy of it. A medical system must plan for these events.

## 1.3 The Proposed Solution: an Ecosystem of Eight Roles

The Smart Healthcare System places one medical record in the middle and gives eight roles different doors to it. {tab:roles} shows what each door opens, and what it keeps closed.

[[table: roles | 1.0,2.7,2.4,1.2]] The eight roles of the system
| Role | What the role does | What it cannot do | Where |
|---|---|---|---|
| Patient | Keeps the record, books visits, shares the record with a code, shows a pickup QR code, follows medicines, asks the assistant, sees who opened the file | See another patient; change a fact confirmed by a doctor | Web and app |
| Doctor | Publishes clinic hours, runs the queue, records visits, checks medicines, signs prescriptions | Open a record without the patient's grant | Web |
| Secretary | Runs the queue, confirms payments, enters days off | Open any medical record | Web |
| Pharmacist | Verifies a prescription and records what was dispensed | Read visit notes or other prescriptions | Web and app |
| Pharmacy manager, pharmacy staff | Prepare orders, keep stock, count the cash; the manager also sets fees and staff rights | Read a record; staff do only what the manager allows | Web |
| Emergency crew | Identifies a patient and reads the critical profile for one hour | Read the full record; keep access after the session | Web and app |
| Administrator | Reviews licences, facilities, the audit log, health and backups | Read any medical data | Web |

Four ideas connect the roles:

- **The patient grants access.** A doctor needs a live grant, given by a booking or by a six-digit share code. The patient can end it at any moment.
- **A prescription is a signed document.** Its content is signed by the server when the doctor confirms it. A pharmacist, or any other program with the public key, can prove that no letter was changed.
- **An emergency opens a small window, and rings a bell.** The crew needs no permission from an unconscious patient, but sees only the critical facts, for a limited time, and both the patient and the administrator learn about it.
- **Rules decide safety; a language model only helps with words.** Danger signs and dangerous medicines are recognised by rules that can be read, tested and corrected.

## 1.4 Project Objectives and Scope

### 1.4.1 Objectives

[[table: objectives | 0.5,3.6,2.4]] Objectives and how each one is judged
| No. | Objective | Evidence in this book |
|---|---|---|
| O1 | One record per patient that is available to every permitted role | Sections 2.2.5 and 3.12 |
| O2 | Access controlled by the patient and by role, with a log that reveals changes | Sections 3.12, 4.3.3 and 4.3.4 |
| O3 | Prescriptions that cannot be altered unnoticed or dispensed twice | Sections 3.14 and 4.3.5 |
| O4 | Critical facts available to an ambulance crew within seconds | Sections 3.20.4 and 4.4 |
| O5 | An assistant in Egyptian Arabic that never plays down a danger sign | Sections 3.1 to 3.4 |
| O6 | A complete interface in Arabic, right to left, on desktop and phone | Sections 3.6, 3.10 and 3.19 |
| O7 | Operation that survives limits, lost keys and a lost database | Sections 3.4, 3.16 and 3.17 |
| O8 | Evidence from automated tests for every role | Section 4.2 and Appendix V |
| O9 | The daily work of a clinic and a pharmacy: queue, payment, orders | Sections 3.21 to 3.23 |

### 1.4.2 Scope

Inside the scope are registration and licence review, the medical record, appointments and the clinic queue, encounters and diagnoses, prescriptions and dispensing, dose reminders, emergency identification, the assistant, reading a photographed prescription or medicine box, notifications, administration, and backup. Versions 1.4.0 and 1.5.0 added the clinic queue, payment, medicine orders with stock and delivery, a link for the tills of pharmacies, measurements, and laboratory reports that the patient uploads.

Outside the scope are bookkeeping and suppliers of a pharmacy, a direct link to laboratories and imaging, video consultation, and a link with the national insurance system. Doctors, secretaries, pharmacy teams and administrators work on the web portal only: their tasks need a keyboard and a wide screen, and the application shows them a page that leads to the portal.

The project uses **fictitious data only**. It has no licence from the Personal Data Protection Centre, which the law on personal data requires for medical data [21], and no approval from a health authority; section 5.2 explains what would be needed before a real patient could register.

## 1.5 Project Outline

Chapter 2 studies existing products and presents the design: architecture, use cases, data flows, the data model, activities and sequences, followed by the modules, tools and requirements. Chapter 3 describes the implementation in five parts: artificial intelligence, web, back end, mobile, and the daily work of clinic and pharmacy. Chapter 4 describes the deployed system, the test strategy and its results, the security analysis and the measured speed. Chapter 5 summarises the achievements and states the limitations and the plan for future work. The appendices contain the central parts of the source code with explanations, and the full test results. An Arabic summary closes the book.
