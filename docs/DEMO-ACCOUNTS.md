# SmartHealth — Demo Accounts & Seeding Guide

All **24 core interactive demo accounts** below are provisioned in **Firebase Auth** with verified Custom Claims when you run the Spark-safe seeder (`seed:lite` or `seed:full`). All remaining entities (`1,000` patients, `300–500` doctors, `100` pharmacies, `10` ambulance stations) live in Firestore without polluting Firebase Auth.

> **Default Demo Password:** `SmartHealth@2026!`
> _(Override via `SEED_DEMO_PASSWORD` before running the seeder.)_
> **Zero Real PII:** Every name, 14-digit Egyptian National ID, phone number, email, and clinical record is 100% synthetic.

---

> **Testing by hand?** [info.md](../info.md) has the same accounts with their National IDs, the right site for each role and click-by-click steps.

## 1. Patients (5 Demo Accounts) "https://smart-healthcare-system-cce19.web.app"

| #   | Name (AR)           | Email                           | MRN           | Key Demo Scenario                                                                                      |
| --- | ------------------- | ------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| 1   | منى محمد حسن        | `mona.patient@smarthealth.eg`   | `SH-EG000102` | `O+` · Severe Penicillin allergy (`CLS-PENICILLINS`) — triggers **Augmentin 1g** contraindicated alert |
| 2   | أحمد محمود الشافعي  | `ahmed.patient@smarthealth.eg`  | `SH-EG000204` | `A+` · AFib on **Warfarin (Marevan 5mg)** + NSAID allergy — triggers **Aspocid/Ibuprofen** DDI alerts  |
| 3   | فاطمة علي عبدالرحمن | `fatma.patient@smarthealth.eg`  | `SH-EG000306` | `B+` · Type 2 Diabetes on **Glucophage 1000mg** & **Lipitor 20mg**                                     |
| 4   | عمر حسن المنصوري    | `omar.patient@smarthealth.eg`   | `SH-EG000408` | `AB+` · Hypertension + Asthma on **Norvasc 5mg** & **Ventolin Inhaler**                                |
| 5   | مريم يوسف صادق      | `mariam.patient@smarthealth.eg` | `SH-EG000510` | `O-` · Clean baseline profile + face template enabled                                                  |

---

## 2. Doctors (5 Demo Accounts — All `verified`)

| #   | Name (AR)              | Email                          | Specialty                      | License       | Facility                         |
| --- | ---------------------- | ------------------------------ | ------------------------------ | ------------- | -------------------------------- |
| 1   | د. كريم أحمد سامي      | `karim.doctor@smarthealth.eg`  | باطنة عامة (Internal Medicine) | `EG-MD-90421` | عيادة المعادي التخصصية           |
| 2   | د. نادية محمد المنصوري | `nadia.cardio@smarthealth.eg`  | قلب وأوعية دموية (Cardiology)  | `EG-MD-90422` | مستشفى جامعة قناة السويس التخصصي |
| 3   | د. شريف خالد الشافعي   | `sherif.peds@smarthealth.eg`   | أطفال (Pediatrics)             | `EG-MD-90423` | مستشفى الإسماعيلية العام         |
| 4   | د. هبة طارق الخطيب     | `heba.neuro@smarthealth.eg`    | مخ وأعصاب (Neurology)          | `EG-MD-90424` | مستشفى القصر العيني التعليمي     |
| 5   | د. يوسف إبراهيم فهمي   | `youssef.ortho@smarthealth.eg` | عظام ومفاصل (Orthopedics)      | `EG-MD-90425` | مستشفى عين شمس التخصصي           |

---

## 3. Pharmacists (5 Demo Accounts — All `verified`)

| #   | Name (AR)            | Email                              | Chain / Branch                            | License       |
| --- | -------------------- | ---------------------------------- | ----------------------------------------- | ------------- |
| 1   | د. سلمى إبراهيم حسين | `salma.pharmacist@smarthealth.eg`  | صيدلية الأمل المركزي — التحرير (El-Ezaby) | `EG-PH-40001` |
| 2   | د. عمرو مصطفى الجندي | `amr.pharmacist@smarthealth.eg`    | صيدليات العزبي — الشيخ زايد الإسماعيلية   | `EG-PH-40002` |
| 3   | د. رانيا عادل صادق   | `rania.pharmacist@smarthealth.eg`  | صيدليات سيف — المعادي                     | `EG-PH-40003` |
| 4   | د. خالد سمير رشدي    | `khaled.pharmacist@smarthealth.eg` | صيدليات رشدي — سموحة                      | `EG-PH-40004` |
| 5   | د. دينا هشام كامل    | `dina.pharmacist@smarthealth.eg`   | صيدليات مصر — الدقي                       | `EG-PH-40005` |

---

## 4. Paramedics / ER (3 Demo Accounts — All `verified`)

| #   | Name (AR)                         | Email                            | Unit Code    | Station                        |
| --- | --------------------------------- | -------------------------------- | ------------ | ------------------------------ |
| 1   | أ. طارق محمود (إسعاف)             | `tarek.paramedic@smarthealth.eg` | `AMB-ISM-01` | إسعاف الإسماعيلية الرئيسي      |
| 2   | أ. مصطفى سعيد (طوارئ قناة السويس) | `mostafa.ems@smarthealth.eg`     | `AMB-ISM-02` | طوارئ مستشفى جامعة قناة السويس |
| 3   | أ. سارة علي (إسعاف القاهرة)       | `sara.ems@smarthealth.eg`        | `AMB-ISM-03` | طوارئ مستشفى الإسماعيلية العام |

---

## 5. System Admins (2 Demo Accounts)

| #   | Name (AR)                    | Email                           | Role    |
| --- | ---------------------------- | ------------------------------- | ------- |
| 1   | مسؤول النظام الرئيسي         | `admin@smarthealth.eg`          | `admin` |
| 2   | م. عمر الشناوي (مشرف الأمان) | `security.admin@smarthealth.eg` | `admin` |

---

## 5b. Secretaries and pharmacy team (4 Demo Accounts, web portal only)

| #   | Name (AR)             | Email                           | Role               | Works for                    |
| --- | --------------------- | ------------------------------- | ------------------ | ---------------------------- |
| 1   | نهى محمود عبد الله    | `noha.secretary@smarthealth.eg` | `secretary`        | د. كريم أحمد سامي            |
| 2   | هبة سعيد فؤاد         | `heba.secretary@smarthealth.eg` | `secretary`        | د. شريف خالد الشافعي         |
| 3   | د. هاني فتحي جرجس     | `hany.manager@smarthealth.eg`   | `pharmacy_manager` | صيدلية الأمل المركزي، التحرير |
| 4   | مي أشرف السيد         | `mai.staff@smarthealth.eg`      | `pharmacy_staff`   | صيدلية الأمل المركزي، التحرير |

They come with `npm run seed:commerce -w backend-api -- --apply`, after `seed:lite`. It overwrites nothing that exists.

### Data for every page, on the morning of a demonstration

`npm run demo:day -w backend-api` works through the API as these people and fills today's queue, payments in every state, orders in every stage, shifts, days off,
measurements, lab reports and medicine times. The queue belongs to one day, so run it again on each day you want to show. A second run on the same day adds nothing.
The commands for the live sites are in `AI_HANDOFF.md`, section 9.

| Sign in as | What is there |
|---|---|
| `noha.secretary`, `karim.doctor` | Ten visits today: finished, with the doctor, waiting, urgent, absent, a representative. A transfer to check, one paid too little, a refund to send, a complaint. Two days off |
| `heba.neuro`, `youssef.ortho`, `nadia.cardio` | A small queue (nobody waits at Dr. Nadia's), money of today, days off, own medicine list |
| `salma.pharmacist`, `hany.manager`, `mai.staff` | Orders from "new" to "delivered", one nobody opened the door for, a transfer to check, a complaint, an open shift and the next three days |
| `amr`, `khaled`, `rania`, `dina` (`.pharmacist`) | A new order and a delivered one |
| The five patients | Address, lab report, measurements, bookings, payments, orders. Mariam also has credit at Dr. Karim's clinic |
| `admin` | The payments, refunds and complaints of all of them, and a report about a doubtful prescription |

---

## 6. Copy-Paste Seeding Commands (Firebase-Spark Safe)

```powershell
# 1. Build / refresh the real Egyptian drug dataset (1,550 real EDA-registered SKUs, CC0-1.0)
npm run seed:drugs -w backend-api

# 2. Generate deterministic synthetic Egyptian fixtures (1,000 patients, 300 doctors, 100 pharmacies, 10 ambulances)
npm run seed:generate -w backend-api

# 3. Validate schemas, AES-256-GCM encryption, Ed25519 signing, and Spark write budget (no DB writes)
npm run seed:dry-run -w backend-api

# 4. Rebuild RAG embeddings index (uses GEMINI_API_KEY if set; BM25 stays active offline)
npm run ai:index -w backend-api

# 5a. Fast dev reset (875 Firestore writes — 4.4% of Spark daily limit)
$env:SEED_CONFIRM_PROJECT="smart-healthcare-system-cce19"
npm run seed:lite -w backend-api

# 5b. Full realistic dataset (9,432 Firestore writes — 47.2% of Spark daily limit)
$env:SEED_CONFIRM_PROJECT="smart-healthcare-system-cce19"
npm run seed:full -w backend-api

# Optional: selective re-seeding
npx tsx backend-api/scripts/seed/seed-firestore.ts --preset=full --only=drugs
npx tsx backend-api/scripts/seed/seed-firestore.ts --preset=full --only=doctors,pharmacies,ambulances
```
