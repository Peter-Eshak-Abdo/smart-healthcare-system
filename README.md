# SmartHealth — Digital Healthcare Platform

> **One Identity. One Medical Record. One Secure Healthcare System.**
> **سمارت هيلث — هوية واحدة. ملف طبي واحد. نظام صحي آمن واحد.**

[![SmartHealth CI](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/ci.yml)
[![Nightly Security](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/nightly.yml/badge.svg)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/actions/workflows/nightly.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js 24](https://img.shields.io/badge/Node.js-24%20LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Flutter 3.47](https://img.shields.io/badge/Flutter-3.47%206--Platform-02569B?logo=flutter&logoColor=white)](https://flutter.dev)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%7C%20Firestore%20%7C%20Hosting-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com)

SmartHealth is an integrated, zero-trust digital healthcare monorepo connecting **Patients, Doctors, Pharmacists, Paramedics / ER, and System Administrators** — built with **npm workspaces**, **Express 5 + Integrated AI/RAG Engine (zero Python microservice)**, **Next.js 16**, **6-platform Flutter**, and **Firebase (Auth, Cloud Firestore, Storage, Hosting)**.

---

## Live Deployments

| Surface | URL | Purpose |
|---|---|---|
| **Web Portal (Next.js 16 · Vercel)** | [smart-healthcare-system-web-admin.vercel.app](https://smart-healthcare-system-web-admin.vercel.app) | Patient, Doctor, Pharmacist, ER Sunlight & Admin Command Center |
| **Flutter Web App (Firebase Hosting)** | [smart-healthcare-system-cce19.web.app](https://smart-healthcare-system-cce19.web.app) | Cross-platform Patient, Pharmacist & Paramedic PWA |
| **Android APK Download** | [GitHub Releases (`smarthealth.apk`)](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/releases/latest) | Direct Android release download (79.7 MB, published via GitHub Releases to respect Firebase Spark limits) |
| **Backend API + AI/RAG (Render)** | [smart-healthcare-system-huyh.onrender.com/health](https://smart-healthcare-system-huyh.onrender.com/health) | Express 5 REST API, Ed25519 signing, field encryption & AI/RAG engine |
| **Design System (Google Stitch)** | [Stitch Project](https://stitch.google.com/projects/1437344202955287653) | Unified 4-theme clinical UI (Dark, Light, Emergency Tier E, Sunlight AAA) |

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph Clients["Clients (Arabic RTL & English LTR)"]
    MOB["Flutter 6-Platform<br/>(Android · iOS · Web · Windows · macOS · Linux)"]
    WEB["Next.js 16 Web Portal<br/>(Patient · Doctor · Pharmacist · ER · Admin)"]
  end

  subgraph Core["Backend API + Integrated AI/RAG (Express 5 · TypeScript)"]
    API["REST API (/v1)<br/>RBAC · Audit Chain · Rate Limits"]
    SEC["Crypto & Safety<br/>AES-256-GCM · Ed25519/JCS · Deterministic DDI"]
    AI["In-Process AI/RAG Engine<br/>BM25 Local Index · Cache · Gemini/Groq Router · Vision"]
  end

  subgraph Data["Firebase & Edge Infrastructure"]
    FAUTH["Firebase Auth<br/>Custom Claims + MFA"]
    FS["Cloud Firestore<br/>Zero-Trust Rules + Composite Indexes"]
    ST["Cloud Storage<br/>Encrypted Assets"]
    REDIS["Upstash Redis<br/>Idempotency · Single-Use JTI · Quotas"]
  end

  MOB --> API
  WEB --> API
  MOB --> FAUTH
  WEB --> FAUTH
  API --> SEC
  API --> AI
  API --> FAUTH
  API --> FS
  API --> ST
  API --> REDIS
```

## Monorepo Structure

```text
smart-healthcare-system/
├── AGENTS.md                  # Root AI agent instructions & Stitch sync rules
├── .agents/rules/             # Core, security, boundary, web, mobile, DB & contract rules
├── .github/                   # CI/CD workflows, Dependabot, CODEOWNERS, PR & Issue templates
├── firebase.json              # Firebase Hosting, Emulator, Firestore & Storage config
├── firebase/                  # firestore.rules, firestore.indexes.json, storage.rules
├── render.yaml                # Render Free Tier blueprint for backend-api
├── stitch.config.json         # Google Stitch design-to-code sync configuration
├── packages/
│   ├── ui-tokens/             # DTCG design tokens → CSS & Dart (4 themes, WCAG checked)
│   └── contracts/             # Single source of truth: Zod schemas, OpenAPI v1
├── backend-api/               # Express 5 + TypeScript + Integrated AI/RAG + Firebase Admin
│   └── scripts/seed/          # Real Egyptian drugs builder, synthetic generator & Spark-safe seeder
├── web-admin/                 # Next.js 16 + Tailwind v4 + self-hosted Arabic/Latin fonts
├── mobile-app/                # Flutter (Android, iOS, Web, Windows, macOS, Linux) + Encrypted Hive
├── e2e/                       # Live cross-role API & Flutter Web end-to-end suites
├── docs/                      # Architecture, PRD, API contracts, DEMO-ACCOUNTS.md & Stitch exports
├── env.example                # Documented environment variable template
└── req.md                     # Windows 11 local setup & free-tier cloud deployment guide
```

---

## Security Highlights

- **Zero-Trust RBAC & Custom Claims:** Every backend route declares `requirePermission(...)`; a doctor also needs the patient's own permission, and revoking it ends all access at once.
- **Tier-3 Field Encryption:** Sensitive fields (`*_enc`, including 14-digit National IDs, phone numbers, notes and free-text allergies) are encrypted with **AES-256-GCM** using per-field AAD (`table|column|rowId`).
- **Cryptographically Signed E-Prescriptions & Emergency Cards:** Canonicalized (JCS) and signed with **Ed25519** (`SH1.` / `SHEC1.`). Signed rows are immutable; dispensing is atomic and lock-protected against race conditions (`409`).
- **Tamper-Evident Audit Chain:** Sensitive reads and all mutations are logged into a SHA-256 hash-chained `system_logs` collection verified in the Admin Command Center and nightly CI.
- **Deterministic Clinical Safety (0 LLM Tokens):** Drug-drug interactions, allergy cross-reactivity, and red-flag emergency triage (`123` / calm-crisis `08008880700`) never delegate safety decisions to an LLM.
- **Biometric Privacy:** Raw face images are never persisted; embeddings are never logged or returned.

---

## Quick Start (No Docker Required)

### Prerequisites
- **Node.js 24 LTS** & **npm 10+**
- **Flutter 3.47.x stable** & **Dart 3.13.x**
- **Java 21+** (for local Firebase Auth + Firestore emulators)

### 1. Install Dependencies
```powershell
npm install
cd mobile-app; flutter pub get; flutter gen-l10n; cd ..
```

### 2. Build Contracts, Generate Keys & Index Local Egyptian Drug Dataset
```powershell
npm run keys:dev
npm run contracts:openapi
npm run seed:drugs
npm run ai:index -w backend-api
npm run build
```

### 3. Run Locally with Firebase Emulators
```powershell
# Terminal 1 — Firebase Auth & Firestore Emulators
npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth

# Terminal 2 — Backend API + Integrated AI/RAG Engine (http://localhost:4000)
npm run dev:emulator -w backend-api -- --seed

# Terminal 3 — Next.js Web Portal (http://localhost:3000)
npm run dev:emulator -w web-admin

# Terminal 4 — Flutter Multi-Platform App
cd mobile-app; flutter run -d chrome   # or -d windows / android emulator
```

---

## Role Demo Walkthrough (All 5 Roles)

Seeded local accounts (default password: `SmartHealth@2026!`, see [docs/DEMO-ACCOUNTS.md](./docs/DEMO-ACCOUNTS.md) for full defense script):

| Role | Email | Portal Route | Key Demo Flow |
|---|---|---|---|
| **Patient** | `mona.patient@smarthealth.eg` | `/patient` (Web & Flutter) | 3D Medical ID Card flip, dose tracker, E-Rx + AI Explainer + Pickup QR, AI Assistant (RAG + `123` Red Flag + Calm-Crisis `08008880700`), Smart Vision Scanner, Emergency Contacts reorder, Offline Emergency Card + Sunlight mode |
| **Doctor** | `karim.doctor@smarthealth.eg` | `/doctor` (Web) | Redeem single-use patient share code, Patient Chart + AI Summary, E-Prescription Builder with live Penicillin allergy / DDI blocks (`Augmentin 1g`, `Marevan`/`Aspocid`), Ed25519 sign & issue, Idle-Lock Re-Auth |
| **Pharmacist** | `salma.pharmacist@smarthealth.eg` | `/pharmacy` (Web & Flutter) | Verify Ed25519 seal (valid + cracked forged state), partial & complete dispensing, race-condition `409` lock protection |
| **Paramedic / ER** | `tarek.paramedic@smarthealth.eg` | `/er` (Web Sunlight & Flutter) | QR / National ID emergency lookup, strictly closed Emergency Profile schema, break-glass audit trail, steps for an unregistered patient |
| **Admin** | `admin@smarthealth.eg` | `/admin` (Web Desktop & Mobile) | KPI Command Center + AI Token/Cache gauge, Users & License verification, Facilities, SHA-256 Immutable Audit Chain, Break-Glass Review, Security/Fraud Flags |

---

## Verification Suite

```powershell
npm run build
npm run contracts:openapi && npm run contracts:check
npm run lint
npm run typecheck
npm run test && npm run test:scripts
npm run stitch:sync
npm run tokens:contrast
cd mobile-app; flutter pub get; flutter gen-l10n; flutter analyze --fatal-warnings --no-fatal-infos; flutter test; flutter build web --release; cd ..
```

**Browser tests** (servers running, in `web-admin`): `npx playwright test --workers=3`.

## Documentation

| Read | For |
|---|---|
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System, data, AI and security as built |
| [HANDOFF.md](./docs/HANDOFF.md) | Current state, tests, known limits, defence checklist |
| [COMPLIANCE_AND_LICENSING.md](./docs/COMPLIANCE_AND_LICENSING.md) | Egyptian law, consent texts, data governance, licences |
| [USER_STORIES_200.md](./docs/USER_STORIES_200.md) · [EDGE_CASES_200.md](./docs/EDGE_CASES_200.md) | What it does and what can go wrong, with evidence |
| [DEMO-ACCOUNTS.md](./docs/DEMO-ACCOUNTS.md) | The 20 demo accounts |
| [runbooks](./docs/runbooks) | Deploy, roll back, keys, backup, incidents |

> Demonstration system with fictitious data. It has no licence to process real patient data.

See [SECURITY.md](./SECURITY.md), [CONTRIBUTING.md](./CONTRIBUTING.md), and [req.md](./req.md) for more details.

## License

Licensed under the [MIT License](./LICENSE).
