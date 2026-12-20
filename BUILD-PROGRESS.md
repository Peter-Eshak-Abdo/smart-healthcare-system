# SmartHealth — Build Progress Log

| Stage | Description | Status | Verification |
|-------|-------------|--------|--------------|
| Stage 0 | Monorepo Setup, npm Workspaces, Env Templates, Linters & Antigravity Rules | Done | `npm install`, `npm run lint --workspaces`, root `npx eslint -c ...`, `npm run typecheck --workspaces`, `npm run contracts:check`, `.agents/{rules,workflows}` updated |
| Stage 1 | Cloud Firestore Schema, Zero-Trust Security Rules, Indexes & Seed Script | Done | `firebase.json`, `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `firebase/storage.rules`, `backend-api/src/firebase/*`, `backend-api/scripts/seed-firebase.ts` |
| Stage 2 | Security Layer & Backend Core (Firebase Auth, RBAC, Audit Chain, APIs) | Done | `npm run build` (`@smarthealth/contracts` ESM `dist/` + `backend-api`), `backend-api` ESLint (0 errors), `tsc --noEmit` (0 errors), Vitest (7 files / 30 tests passed), live `node backend-api/dist/main.js` `/health` check |
| Stage 3 | Ultra-Low-Token AI + RAG + Multimodal Engine inside `backend-api` (Gemini Free-Tier Optimized) | Done | 7-Pillar Token-Saving Architecture (`local-first.ts`, `cache.ts` LRU+Firestore, `llm-router.ts` Tier1/Tier2 + `GEMINI_API_KEYS` 429 pool rotation + Groq failover, `prompt-compressor.ts`, `quota-guard.ts`, `telemetry.ts`), Vision (Lab/OCR/MedBox), Voice SOAP Scribe, Chronic Anomalies & Fraud Detection (0 tokens), Admin AI Telemetry Card |
| Stage 4 | E-Prescription & Pharmacy Transactional Engine + Emergency API | Done | Atomic Firestore `runTransaction` Rx dispense locks, JCS+Ed25519 `SH1.`/`SHEC1.` signing, closed emergency schema, offline fallback |
| Stage 5 | Web Portal (Next.js 16 + Firebase Auth + Doctor, Pharmacist, ER, Admin) | Done | `web-admin/vercel.json`, Firebase client SDK + HTTP-only `/api/auth/session`, ESLint clean, `tsc --noEmit` clean, Vitest (3 files / 7 tests passed), `next build` (all routes compiled cleanly) |
| Stage 6 | Flutter 6-Platform App (Android, iOS, Web, Windows, macOS, Linux) + Firebase | Done | Scaffolded `web`, `windows`, `macos`, `linux`; replaced Supabase with `firebase_core`/`firebase_auth`/`cloud_firestore`; `PlatformServices` abstractions; `flutter gen-l10n`, `flutter analyze --fatal-warnings` (0 issues), `flutter test` (4/4 passed), `flutter build web --release` |
| Stage 7 | Free-Tier Cloud Deployment, GitHub Actions & Local No-Docker Runbook | Done | `render.yaml`, `web-admin/vercel.json`, `firebase.json` Hosting + APK downloads, `.github/workflows/{ci,deploy-staging,deploy-prod,nightly}.yml` (Python CI job removed), `env.example`, `req.md`, `README.md` |


---

## Auth / Sign-Up Repair & Full Audit — 2026-11-29

Branch `worktree-auth-signup-audit`. Everything below was verified live against the Firebase
Auth + Firestore emulators (no production data touched).

### Baseline (before the fix)

| Check | Result |
|---|---|
| `npm run build -w backend-api` / `typecheck` | **FAILED** — `modules/auth/routes.ts` imported missing `security/crypto.js` and `deps.firebaseAuth` → backend could not compile or boot |
| `npm run test` (backend) | **2 test files failed to load** (same import) |
| contracts / web build, lint, web tests, `flutter analyze`, `flutter test` | passed |
| Web `/register` and mobile `RegisterScreen` | **fake** — showed "account created" without calling Firebase or the API; mobile screen not even routed |

### Bugs found and fixed

**Authentication & sign-up (backend-api + contracts)**
1. `/v1/auth/register` could not compile (missing module, wrong `deps` field, undefined `FIELD_ENCRYPTION_KEY`) → rewritten in `modules/auth/register.ts`.
2. Anyone could self-register as **`admin`** → `SelfRegisterRoleSchema` excludes admin.
3. New users got `session_epoch: 1` while their token claim was `0` → every request after sign-up returned `AUTH_SESSION_REVOKED`.
4. **Logout locked the account forever**: Firestore `session_epoch` was bumped but the custom claim was not, so every later token was "revoked". Claim is now updated with it.
5. Invalid account status `'pending'` written (not in `account_status`); patients created without MRN/blind index.
6. Phone numbers not normalised (Firebase rejects non-E.164) → `libphonenumber-js` normalises `01001234567` → `+201001234567`.
7. No rollback: a failed Firestore write left an orphan Auth user → Auth user deleted on failure.
8. Pending-licence staff got `LICENSE_NOT_VALID` even on `GET /me`, so apps could not show a status screen → `/me` + `/auth/logout` allowed; clinical routes still gated.
9. `StepUpVerifyRequestSchema` rejected `device_id` that the route requires → step-up could never succeed.
10. **Every Firestore id was validated as a UUID** (Firebase UIDs, `fac-…`, `drug-…` are not) → admin licence approval, doctor patient routes, prescribing and facility edits all returned 422 → `DocIdSchema`.
11. MRN format `SH-EG-######` violated `docs/00-INDEX §10` → canonical `SH-` + 8 Crockford base32.
12. CORS allowed a single origin → `WEB_ORIGIN` is a comma-separated allowlist (+ any localhost in `local`/`test`).
13. Step-up signature format: server now accepts DER and raw `r‖s` ECDSA.
14. `/v1/auth/register` missing from OpenAPI → registered and regenerated (`contracts:check` passes).

**web-admin**
15. Real `/register` page (patient + doctor/pharmacist/paramedic) → backend register → sign-in → force-refreshed token → role home.
16. Login routed patients to `/not-authorized` and any `/me` failure to "pending approval"; one shared `resolvePortalHome` now drives login, MFA verify, register and pending.
17. Redirect loop `/login → /doctor → /not-authorized → /login` for unverified staff → they land on `/pending-approval` (with "check again").
18. `requireRole` rejected **patients** (licence check applied to everyone) and redirected on backend outages → patient allowed; 5xx/network now renders the error boundary instead of looping.
19. MFA-enrolled users got a raw error → `auth/multi-factor-auth-required` goes to `/mfa/verify`.
20. `sh_id_token` cookie was never refreshed (dead after 1 h) → `onIdTokenChanged` keeps it in sync; login silently resumes a live Firebase session; a 401 during resume signs out (no dead-session loop).
21. Logout only cleared the client: now revokes on the backend, signs out, deletes the cookie and storage — and is visible on mobile widths (sidebar was `hidden` below `md`).
22. New patient portal `/patient` (no web dashboard existed for patients).
23. `proxy.ts` matched protected portals by substring (`/er` matched `/en/errors`) and missed `/patient` → segment match.
24. `ProblemAlert` showed raw keys / generic text for most codes (next-intl returns the key path instead of throwing) → existence-checked keys + Egyptian-Arabic copy for Firebase and backend errors.
25. `/api/staff-requests` could grant **admin** to any signed-in Google user and created no Firestore profile → removed; admins verify licences through `PATCH /v1/admin/practitioners/:id/license` (audited).
26. CSP blocked the Auth emulator and broke `next dev` (`unsafe-eval`) → emulator origin only when configured; `unsafe-eval` only in development.

**mobile-app (Flutter)**
27. Register screen wired to the backend, all copy in ARB (ar/en), date picker, contract-accurate validation.
28. Login routed by a UI toggle (a patient could open pharmacist mode) → routes by `/v1/me` role; doctor/admin see a "use the web portal" screen; pending staff see a status screen.
29. No logout on ER / pharmacist screens → `SignOutButton` (backend revoke + wipe encrypted storage + Firebase sign-out) everywhere; router guard for signed-out users.
30. Step-up client omitted `purpose`, read a non-existent `challenge_token` and signed the wrong bytes → follows the server protocol.

**Config / docs**
31. `env.example` now matches 100% of variables read in code (removed dead Python-service block; added `DEV_AUTO_VERIFY_STAFF`, `SEED_DEMO_PASSWORD`, `GEMINI_MODEL`, `GROQ_MODEL`, emulator vars). Per-app `.env.example` files no longer list Supabase variables.
32. `seed:firebase` never exited (open gRPC handles) → exits on success.

### Verification (final)

| Gate | Result |
|---|---|
| `npm run build -w @smarthealth/contracts` / `-w backend-api` / `-w web-admin` | ✅ |
| `node backend-api/dist/main.js` boot (emulators) | ✅ `/health` 200, `/v1/health` 200, CORS preflight 204 |
| `npm run lint --workspaces --if-present` | ✅ 0 errors, 0 `tsconfigRootDir` errors |
| `npm run typecheck --workspaces --if-present` | ✅ 0 errors |
| `npm run test --workspaces --if-present` | ✅ contracts 3/3 · backend 50/50 · web 7/7 |
| `node e2e/auth-api.e2e.mjs` (live API E2E) | ✅ 17/17 |
| `npm run test:e2e -w web-admin` (Playwright, Chrome) | ✅ 9/9 — sign-up → portal → logout → guard → login, all 5 roles, zero console/HTTP/hydration errors, zero raw i18n keys |
| `flutter analyze --fatal-warnings` / `flutter test` / `flutter build web --release` | ✅ 0 issues · 14/14 · built |

### Run it locally and log in immediately (no production credentials needed)

```powershell
npm install
# 1) Firebase emulators (needs Java)
npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth
# 2) backend-api on :4000, seeded with the 5 demo accounts
npm run dev:emulator -w backend-api -- --seed
# 3) web-admin on :3000
npm run dev:emulator -w web-admin
# 4) optional checks
node e2e/auth-api.e2e.mjs
npm run test:e2e -w web-admin
```

Open `http://localhost:3000/login` — or `/register` to create a new account.
Set `DEV_AUTO_VERIFY_STAFF=true` before step 2 to let new doctor/pharmacist/paramedic accounts in
without admin approval (local/test only).

| Role | Email | Password (seed default) | Lands on |
|---|---|---|---|
| Patient | `mona.patient@smarthealth.eg` | `SmartHealth@2026!` | `/patient` |
| Doctor | `karim.doctor@smarthealth.eg` | `SmartHealth@2026!` | `/doctor` |
| Pharmacist | `salma.pharmacist@smarthealth.eg` | `SmartHealth@2026!` | `/pharmacy` |
| Paramedic | `tarek.paramedic@smarthealth.eg` | `SmartHealth@2026!` | `/er` |
| Admin | `admin@smarthealth.eg` | `SmartHealth@2026!` | `/admin` |

On the real Firebase project the password is whatever `SEED_DEMO_PASSWORD` was when `npm run seed:firebase`
last ran. Re-running the seed also repairs accounts locked by the old logout bug (resets `session_epoch`).

Mobile against the emulators:
`flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:4000 --dart-define=FIREBASE_API_KEY=fake-api-key --dart-define=FIREBASE_APP_ID=1:000000000000:web:emulator --dart-define=FIREBASE_MESSAGING_SENDER_ID=000000000000 --dart-define=FIREBASE_PROJECT_ID=demo-smarthealth --dart-define=FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`

### Known gaps / decisions for the team
- **Docs vs code:** `docs/*` still describe the Supabase/Postgres design; the code is Firebase. Docs were not rewritten (AGENTS.md: report, don't silently change).
- Admin user/licence actions require a sign-in within the last 10 minutes (`requireRecentAuth(600)`); after that the UI asks to re-authenticate — sign out/in again.
- `smart-healthcare-systemai-service/` (old Python service) is still in the repo but unused.
- Staff TOTP MFA is optional (enrol at `/mfa/enroll`); the backend does not require `aal2`, by design, to avoid lock-out.
- Mobile biometric step-up is protocol-correct but not yet called from any screen.


---

## Live E2E Repair on the REAL Firebase project — 2026-11-29 (branch `worktree-e2e-auth-repair`)

The previous run was verified only against emulators. This run reproduced the login blocker
against the real project `smart-healthcare-system-cce19` and verified everything there.

### Login / sign-up root causes (fixed)

| # | Root cause | Evidence | Fix |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_FIREBASE_*` values were pasted from the Firebase console JS snippet with trailing commas (`AIza…,`). | Identity Toolkit returned `API key not valid` for the value as written and 200 once the comma was removed. | `web-admin/lib/env.ts` sanitises every public env var; all reads go through it (Firebase client, API clients, CSP, Admin SDK). |
| 2 | The deployed Flutter Web build embedded the same comma-suffixed key, so mobile-web login failed in production. | The live `main.dart.js` contains `AIzaSyAD…0,"`. | `FirebaseConfig.clean()` sanitises every `--dart-define` value (`API_BASE_URL` too). |
| 3 | Backend CORS answered **401** to preflights from origins outside the allowlist, including the project's own Firebase Hosting origin (Flutter Web) and `localhost:3000` talking to Render. | `OPTIONS /v1/me` with `Origin: https://…web.app` → 401. | `*.web.app` / `*.firebaseapp.com` of `FIREBASE_PROJECT_ID` are always allowed; every preflight ends with 204. |
| 4 | Hydration mismatch on every portal page: `OfflineRibbon` read `navigator.onLine` during render. | Playwright `pageerror: Hydration failed`. | `useSyncExternalStore` with a server snapshot. |
| 5 | Patient logout on mobile was an unlabeled icon (no tooltip / accessibility name). Backend logout took ~2.3 s with no feedback. | Flutter Web E2E could not find a sign-out control. | Shared `SignOutButton`; logout round-trips run in parallel (~1.6 s); client revoke capped at 5 s. |

### Bugs found by the live cross-role suite (fixed)
- **Security:** pharmacy verify accepted *any random UUID* as `face_1to1` presence proof, so a paper code alone could dispense. It now requires a server-stored 1:1 match (#20 tracks the missing face-verify endpoint).
- Missing Firestore composite indexes caused the patient access-log to fail and the notification outbox worker to fail every 10 s. Added `system_logs(patient_id,seq)`, `system_logs(action,seq)`, `access_grants(patient_id,granted_at)` and `outbox_events(status,created_at)`, and deployed them.
- A missing index was reported to users as 409 "someone else updated this record". It is now a logged 500.
- The admin audit search only filtered the newest `limit` rows, so older events were invisible. Exact action names are now filtered in Firestore.
- The AI assistant charged the daily quota **twice** per message, and charged it **before** red-flag triage, so an exhausted quota could block the "call 123" takeover. It is now charged once per message and never for emergencies.
- The safety engine never resolved catalogue drugs (`drug-aspirin-81`, `drug-amoxil-500`), so no DDI or allergy alerts fired for them. Firestore drug ids are now mapped to the engine dataset.
- Seed fixes:
  - The demo MRN `SH-EG-000102` failed `MrnSchema`, so share codes could not work for the demo patient. It is now `SH-EG000102`.
  - The allergy code `PENICILLIN` never matched. It is now `CLS-PENICILLINS`.
  - The allergy id is now stable, so re-seeding no longer duplicates it.
  - The live project was re-seeded.
- UI copy:
  - 6 Flutter screens showed raw `ApiException(...)` text. They now show localised messages.
  - English-only labels on the onboarding, ER, pharmacy and contacts screens are now Egyptian Arabic ARB strings.
  - The web error boundaries now use Egyptian colloquial Arabic.
- `firebase.json` was missing the `storage` rules target.

### Live verification (real Firebase Auth + Firestore, local backend on :4000, web on :3000)

| Suite | Result |
|---|---|
| `node e2e/live-roles.e2e.mjs` — Patient → Doctor → Pharmacist → Paramedic → Admin | ✅ **57/57** |
| `npm run test:e2e -w web-admin` — sign-up → dashboard → **reload keeps session** → logout → guard → login, all 5 roles + per-role UI crawl (desktop + 390 px, RTL/LTR, no raw keys, no overflow, cross-role → not-authorized) | ✅ **14/14** |
| `node e2e/flutter-web-auth.e2e.mjs` — Flutter Web login → role screen → reload → sign-out → guarded deep link | ✅ **4/4** |
| builds (contracts, backend, web), `dist/main.js` smoke | ✅ `/v1/health` 200, no `ERR_MODULE_NOT_FOUND` |
| lint / typecheck (all workspaces) | ✅ 0 errors |
| unit tests | ✅ contracts 3/3 · backend 57/57 · web 14/14 · Flutter 15/15 |
| `flutter analyze --fatal-warnings` | ✅ 0 issues |

What the 57 live checks cover:
- **Patient:** register → login → profile, consents, allergy, blood type, emergency contact → AI assistant (normal reply + red flag → `123`, 0 tokens) → signed emergency card → share code via ECDSA step-up.
- **Doctor:** share-code redeem (single-use) → summary → encounter + diagnosis → drug-allergy and drug-drug alerts → 422 without an override reason → signed EdDSA Rx → visible to the patient immediately.
- **Pharmacist:**
  - pickup-token verify (Ed25519 ok), and a forged face id is rejected
  - partial dispense → the patient sees `partially_dispensed`
  - over-quantity → 409; complete dispense + idempotent replay
  - duplicate dispense → 409; concurrent race → exactly one 201 and one 409
  - cancelled Rx → 409 `RX_CANCELLED`
- **Paramedic:** national-ID and QR identify → profile contains **only** emergency fields (asserted: no notes, internal ids or national id) → contacts → unregistered ID → `no_match` → close → 410 → break-glass shown in the patient's access-log.
- **Admin:** user search → licence pending → verify → revoke (403 `LICENSE_NOT_VALID`) → suspend → every flow action present in `system_logs` → hash chain `ok` → AI telemetry, security flags, metrics.
- **RBAC:** patient/pharmacist/paramedic calling other roles' APIs → 403 (never 500).

### Deployment
- `firebase deploy --only firestore:rules,firestore:indexes` ✅
- `storage` ❌: Storage is not enabled on the project (#27)
- Flutter Web (release, API = Render) → Firebase Hosting ✅ https://smart-healthcare-system-cce19.web.app (`/` 200, deep links 200).
- Hosting rewrite fix: `!/@(downloads/**|*.apk)` matched nothing, so every deep link or refresh (`/login`) returned 404. It is now `/downloads/**` → 404 page and `**` → `index.html`. Real files are still served first.
- Android release APK ❌ not built in this run: the build was stopped by Claude Code when the machine ran low on memory. Build it manually with
  `flutter build apk --release --dart-define-from-file=<prod defines>`, copy `build/app/outputs/flutter-apk/app-release.apk` to `build/web/downloads/smarthealth.apk`, then run `firebase deploy --only hosting`.
  The `smarthealth.apk` at the repo root predates the env-sanitising fix and should not be published.
- **Render (backend) and Vercel (web-admin) redeploy from `main` after this branch is merged (#26).** Until then, the production backend still has the old CORS behaviour.

### GitHub issues opened (non-blocking follow-ups)
#19 facility membership · #20 face 1:1 endpoint · #21 pickup-token single-use · #22 real push/SMS delivery ·
#23 pagination shape vs contract · #24 legacy demo allergy rows · #25 iOS/macOS runner + native config ·
#26 redeploy Render/Vercel + env cleanup · #27 enable Firebase Storage

### Run the live suites yourself
```powershell
npm run build:backend; node backend-api/dist/main.js                      # :4000, real Firebase from backend-api/.env
$env:NEXT_PUBLIC_API_BASE_URL='http://localhost:4000'; npm run dev:web   # :3000
node e2e/live-roles.e2e.mjs                                               # API key read from web-admin/.env.local
npm run test:e2e -w web-admin
# Flutter Web: build with --dart-define-from-file, serve build/web on :5050, then
node e2e/flutter-web-auth.e2e.mjs
```
Each run creates new `e2e.*@example.test` accounts (and suspends the test doctor it creates).

---

## Error UX, 404/offline pages, Terms & Privacy — 2026-11-29

### Production sign-up 500 (root cause)
Every **patient** sign-up on Render returned 500, while doctor sign-up worked. Patient sign-up is the only one that encrypts a field (the national ID), and `fieldCipher.encrypt` throws `KEK not found` when `KEK_K<current>` is not set. `render.yaml` declares `KEK_K1` with `sync: false`, so it must be entered by hand, and it was never set.

The same missing key caused the demo patient's critical-info and emergency card to return 500.

Fixes:
- `cryptoReadiness()` reports which keys are missing, by name only.
- Patient sign-up now checks for the key **before** creating the Firebase user and returns 503 `encryption_not_configured`, which the apps explain to the user.
- `/v1/ready` reports `crypto` status.
- Startup logs an explicit error when keys are missing.
- One unreadable optional field no longer turns the emergency card into a 500.

**Action:** set `KEK_K1` and `BLIND_INDEX_KEY` on Render to the same values as the machine that seeds the data (#31).

### What changed
- **Web:**
  - `ProblemAlert` (used on every portal) gives each error a category icon, a clear title, a "تعمل إيه دلوقتي؟" next step, buttons (try again / sign in / create account / home / wait), the 422 fields to fix, and a copyable reference.
  - Shared `StatusScreen` for the localised 404 (real 404 status for unknown URLs), `/offline` (recovers by itself), the error boundary (shows the offline view when the network is down), global-error and not-authorized.
- **Flutter:**
  - `describeProblem` + `ShProblemCard` on login, sign-up, onboarding, ER scan and account status.
  - 404 screen through the router `errorBuilder`; unknown paths are no longer bounced to login.
  - `/offline` screen plus a global offline banner.
  - Sign-up returns to step 1 when the error is about a step-1 field.
- **Terms of Use and Privacy Policy** (ar/en, Egyptian Arabic, mentions Law 151/2020):
  - Web pages `/terms` and `/privacy`; Flutter routes with the same names.
  - Linked from the sign-up consent checkbox. They open without losing the form.
  - Marked as a draft for legal review.
- The same copy is used on web and Flutter: 115 ARB keys are generated from the web messages.

### Verification
| Check | Result |
|---|---|
| lint / typecheck (all workspaces), web production build | ✅ |
| unit tests | ✅ contracts 3 · backend 60 · web 14 · Flutter 23 |
| `flutter analyze --fatal-warnings --no-fatal-infos` | ✅ 0 issues |
| web Playwright on the real Firebase project (auth + role crawl + `status-pages.spec.ts`) | ✅ 19/19 |
| `node e2e/live-roles.e2e.mjs` | ✅ 57/57 |

## Stitch design sync — 2026-12-01 (branch `worktree-stitch-ui-sync`)

Design source: Google Stitch "SmartHealth Platform System" (`stitch.config.json` → `stitchUrl`). All 29 screens (00–22, with a/b variants) were generated and exported to `docs/UI&UX/stitch-export/` (two zips, Stitch caps an export at 16 screens).

### Sync system (new)
- `stitch.config.json`: URL, `screenMap` (screen → web + Flutter target files), `tokenMap`, presentation/logic layer lists, `lastSyncedAt`, `designSystemHash`.
- `scripts/stitch-sync.mjs` (`npm run stitch:sync`, `-- --accept`, `-- --check`, `-- --tokens-only`): SHA-256 per screen vs `docs/UI&UX/stitch-snapshot/manifest.json`, regenerates `packages/ui-tokens/tokens.json` → `web-admin/app/tokens.css` + `mobile-app/lib/core/theme/sh_colors.dart`, WCAG contrast gate, Change Diff Report (`last-diff.md`).
- `.claude/commands/sync-stitch.md` (`/sync-stitch`): Chrome export → diff → surgical presentation-only update → verify → accept. `AGENTS.md` + new `CLAUDE.md` document the UI-presentation vs logic split.
- Fixed dangling root scripts: `tokens:build` / `tokens:contrast` pointed at files that did not exist.

### Implemented
- **Tokens:** Stitch palette mapped into the existing semantic variables for Dark (now the default), Light, Emergency; Sunlight carried over unchanged (not in Stitch). Stitch radii/spacing/motion/fonts (Cairo, IBM Plex Sans Arabic, Inter) as `--sh-*` variables. `tokens-contrast.mjs` now reads the generated tokens.
- **Brand:** official logo (dark / light / emergency / app icon) in `web-admin/public/brand`, `app/icon.svg` favicon, `components/brand/Logo.tsx`; Flutter `ShLogo` painter. Logo in app shell, landing, login.
- **Web:** login rebuilt in the Stitch split layout (auth logic untouched); glass cards across all portals (`sh-glass`, `sh-holo`); holographic Medical ID card; mobile bottom tab bar in the shell (admin 19B/20B/21B at 390px); generic Tailwind colours replaced by semantic tokens; print forced white/black.
- **Flutter:** Stitch theme (radii, fonts, buttons, inputs, Dark default), `ShGlassCard`/`ShStatusPill`/`ShAdaptiveBody`, login header, holographic Medical ID card, patient shell uses a NavigationRail on wide screens, width-capped bodies on register/ER/pharmacist/onboarding/legal for tablet/desktop/web.

### Not done (be honest)
- Existing screens kept their current structure; most pages inherit the Stitch look through tokens + shared classes rather than a per-screen pixel rebuild.
- Stitch 09 (Smart Vision Scanner) has no existing web or Flutter feature/endpoint, so it was not built (needs feature work).
- Font files are not bundled in Flutter (family names are set; platform fallback is used until assets are added). App launcher icons were not regenerated.
- No browser/device visual QA or Playwright run in this pass.

### Verification
| Check | Result |
|---|---|
| `npm run lint` / `typecheck` (contracts, backend-api, web-admin) | ✅ 0 errors |
| build contracts → backend-api → web-admin | ✅ |
| `npm run test --workspaces` | ✅ contracts 3 · backend 60 · web 14 |
| `npm run stitch:sync` | ✅ `Up to date — 0 pending changes` |
| Flutter `pub get`, `gen-l10n`, `analyze --fatal-warnings` | ✅ 0 issues |
| Flutter `test` | ✅ 29/29 |
| `flutter build web --release` | ✅ |

## CI repair + open-issue sweep — 2026-12-01 (branch `fix/ci-and-open-issues`, PR #34)

### CI (main was red after PR #33)
- **Error:** `@smarthealth/ui-tokens` had no `lint` script, so `npm run lint --workspaces` failed. It now has `lint` (token validation + Stitch drift check), `typecheck`, `test` (node:test, 6 tests) and `build` (`dist/tokens.json` + `tokens.css`). Contrast rules are shared with `web-admin`'s `tokens:contrast`.
- **Warning:** `actions/checkout@v4` / `actions/setup-node@v4` ran on the deprecated Node 20, now v7.
- ui-tokens builds before contracts in the root build and in every workflow; CI also runs `npm run test:scripts`.

### Issues
| # | Result |
|---|---|
| #19 | `requireFacilityMembership` (403 `RBAC_FORBIDDEN` / `facility_membership_required`) on pharmacy verify and doctor encounter creation, checked before any DB access. |
| #20 | `POST /v1/pharmacy/face-verifications` (docs/03 §8.5): 1:1 cosine match against the patient's own templates, `rx:face:<id>` bound to rx + pharmacist, 300 s TTL, 409 `BIO_CONSENT_REQUIRED` when the patient has no template. |
| #21 | Pickup token `jti` is single-use (atomic `SET NX` with the token's TTL; reuse gives 401 `pickup_token_reused`). |
| #22 | FCM push adapter (tokens from `devices.fcm_token`, new optional field on device registration) + SMS adapter (`SMS_PROVIDER=twilio` or `webhook`); the OTP is read from Redis, never stored in the outbox. Env vars documented in docs/00-INDEX.md and env.example. Without an SMS provider the OTP path fails loudly instead of silently "sending". |
| #23 | The 10 list routes now return the contract's `{data, page:{next_cursor, has_more}}` with signed opaque cursors (`shared/page-window.ts`). Web types updated. |
| #24 | `npm run cleanup:legacy-allergies -w backend-api` (dry run by default, `--apply` needs `SEED_CONFIRM_PROJECT`). **Not run** against production; needs a human. |
| #25 | Release builds no longer fall back to localhost; `scripts/check-release-defines.mjs` rejects empty/local/malformed defines; non-blocking macOS CI job (`flutter-apple`). Codesigning and the `FLUTTER_DART_DEFINES_JSON` secret remain manual. |
| #29 | Stale `smarthealth.apk` untracked and `*.apk/*.aab/*.ipa` ignored. Building/publishing the APK still needs the prod defines and a free machine. |
| #30 | Migrated to `material_ui` (37 files, `GlobalMaterialLocalizations.delegates` from material_ui). CI stays pinned to Flutter 3.47.5. |
| #31 | `assertSeedAllowed` guard (a real project needs `SEED_CONFIRM_PROJECT`; optional `SEED_TARGET_ENV`, `SEED_EXPECT_KEY_FINGERPRINT`) and a key fingerprint logged at API boot and by the seed. Aligning Render's keys still needs dashboard access. |
| #26, #27 | Dashboard-only (Render/Vercel env, Firebase Storage). Exact steps commented on the issues. |

### Verification
`build` (ui-tokens, contracts, backend-api, web-admin) ✅ · `lint`/`typecheck --workspaces` ✅ · `test --workspaces` ✅ (contracts 3 · ui-tokens 6 · backend 97 · web 14) · `test:scripts` 5 ✅ · `contracts:check` ✅ · compiled backend imports cleanly · Flutter `analyze --fatal-warnings` 0 issues, `test` 31 ✅, `build web --release` ✅.

## Flagship UI pass — 2026-12-01 (branch `feat/ui-flagship-rebuild`)

Source of truth for the four themes is now the UI-08 prototype palette (UI-01 §3): Dark (default `#0B1220`/`#60A5FA`), Light, Emergency (`#000`/`#FF3B30`/`#FFD60A`/`#30D158`), Sunlight (`#FFF`/`#000`/`#0040C1`/`#B00020`). Fonts, radii, spacing, motion and brand colours still come from the Stitch design system. All tokens remain generated (`npm run stitch:sync`).

### Flutter (live site)
- **Fonts:** Cairo / IBM Plex Sans Arabic / Inter / JetBrains Mono through `google_fonts` (CanvasKit ignores CSS fonts), Arabic fallback chain, off in unit tests.
- **Theme:** `ShColors` now carries 27 prototype tokens; full component themes (buttons, inputs, cards, nav, sheets, chips); transparent scaffold over a radial **canvas glow** (`ShCanvas`); font scale 1.0/1.15/1.3x and Reduce Motion providers; one settings menu (`ShDisplaySettingsButton`) for the 4 themes + scale + motion.
- **Auth:** `/login` and `/register` rebuilt on `AuthLayout`: split layout at >= 900 px (form + brand showcase with the live 3D Medical ID card and trust badges), centred glass card below. Logic, keys and handlers unchanged.
- **`MedicalIdCard3D`:** perspective tilt on hover/drag, tap-to-flip with QR back, guilloché + pointer-tracking foil/sheen, giant blood-type badge, flat under Reduce Motion / Emergency.
- **Web shell:** branded splash until first frame; stray URL prefixes (`/asdc#/login`) are normalised to `/#/login` by a script in `index.html`; global 960 px cap removed (screens size themselves).
- Verified in Chrome at 1440x900 and 390x844: no console errors, no overflow. One contrast flaw found and fixed (role chips).

### Not done in this pass (honest)
- **Stitch was not regenerated or re-exported**: the existing 29-screen export is unchanged. Rebuilding all Stitch screens (and the remaining role screens in Flutter/web one by one) is still open; the existing Patient/Doctor/Pharmacist/ER/Admin screens pick up the new tokens, fonts, canvas and theme menu but were not individually redesigned.
- Not built: `FaceMeshScanner` rewrite, 7-state `AiOrb`, `RxAuthenticitySeal`, countdown ring, Smart Vision Scanner, Hero transitions. Login role tabs / Face-ID quick login were skipped because role is derived from the account and no face-login flow exists.
- Unknown hash routes still show the in-app 404 (by design, covered by tests); only stray path prefixes are normalised.

## Role-crafted redesign pass — 2026-12-01 (branch `feat/ui-flagship-rebuild`, PR #35)

### Stitch
- Prompted the same Stitch project to redesign from the ground up (Login/Sign-Up first, then every role); exported all 30 frames in three zips (Stitch caps an export at 16) into `docs/UI&UX/stitch-export/`; new frame `03a` (Sign-Up Web) added to `screenMap`; `npm run stitch:sync -- --accept` gives `Up to date — 0 pending changes`.
- The Flutter/web code follows the same brief and design system; it is **not** a pixel-for-pixel port of the exported markup.

### Widgets (Flutter + web, with Reduce Motion / Emergency fallbacks)
`AiOrb` 7 states · `FaceMeshScanner3D` 8 phases + 2-step liveness bar (web: `FaceMeshOverlay` canvas) · `RxAuthenticitySeal` (rotating Ed25519 ring, spring stamp, cracked forged state; web `RxSeal` wraps it) · `CountdownRing` · `SmartVisionScanner` (+ Flutter screen/route `/p/vision`) · `MedicalIdCard3D` (tilt, flip, guilloché, sheen) · page transitions, stagger, press physics, morphing badge, spring sheets (Flutter) · `LivingShield`, `AnimatedNumber`, `RadialGauge`, `AuditChainBadge` (web admin).

### Screens redesigned (Flutter)
Login + Register (lattice, living shield, soft borderless fields, emergency-card dock, APK pill) · Patient home (greeting, bento, dose tracker, 3D ID card, pickup QR with 10-min ring and expired blur) · History (timeline, locked-visit pills) · AI assistant (reactive orb, quick chips, 123 takeover) · Face enrolment · Pharmacist scan (cracked seal on forgery) and dispensing counter (seal, 15-min ring, steppers, partial chips) · ER scan and profile (64 px targets, giant blood-type/allergy banner) · floating glass tab bar.
Web: login, assistant, dispensing, ER scanner overlay, admin command center (animated KPIs, hash-chain badge, cache gauge), soft-field inputs everywhere.

### Bugs found by looking at it
- Web-admin was loading **no brand fonts at all**: the CSP blocked the Google Fonts stylesheet. Now self-hosted with `next/font` (Cairo, IBM Plex Sans Arabic, Inter, JetBrains Mono).
- Register role chips were unreadable (dark on dark) and the APK pill clipped its label; both fixed.

### Not done (be honest)
- Doctor workspace, patient prescriptions/contacts pages, ER Sunlight console and the Admin users/audit/mobile layouts on **web** were not individually redesigned beyond tokens, fonts, soft fields and glass; Flutter `emergency_contacts_screen`, `offline_emergency_card_screen`, onboarding and legal screens likewise only inherit the new theme.
- Smart Vision capture is a disabled "coming soon" (no backend endpoint exists); login role tabs / Face-ID quick login skipped (role comes from the account; no face-login flow).
- Emergency-contact reordering, the Sunlight toggle on the card, the AI-down specialty sheet and the "calm crisis" screen were not built.
- Visual QA covered the unauthenticated screens (login/register, both widths) only; authenticated screens were verified by analyzer, unit/widget tests and code review, not in a browser (no credentials).

### Verification
build ui-tokens, contracts, backend-api, web-admin ✅ · `contracts:check` ✅ · compiled backend boots (no ERR_MODULE_NOT_FOUND) ✅ · lint/typecheck ✅ · tests: contracts 3, ui-tokens 6, backend 97, web 19, scripts 5 ✅ · `stitch:sync` 0 pending ✅ · Flutter analyze 0 issues, test 39 ✅, `build web --release` ✅.

---

## Pass 5 — remaining roles, real Smart Vision, cache fix

### Done
- **Smart Vision (real)**: `POST /v1/ai/vision/{lab-report,prescription-ocr,medicine-box}` — auth + RBAC + rate limit + daily quota, magic-byte JPEG/PNG/WebP check, <=1.5 MB, SHA-256 cache-first (repeat = 0 LLM calls), Tier-2 Gemini with key rotation and <=400 output tokens, local fallback, audit log (no image), medicine box cross-checked locally against allergies and active medications. Contracts + OpenAPI updated. Flutter and web capture/gallery with on-device compression (1024 px, q0.72), laser state, structured Arabic result cards.
- **Cache fix**: `firebase.json` no-store for index/flutter_bootstrap/flutter/main.dart/service-worker/version/manifest, revalidate for `/assets/**`, 1 week for `/canvaskit/**`; `index.html` unregisters stale service workers once.
- **Flutter**: Emergency Contacts (numbered 1-5, drag + up/down, paramedic-visibility switch, add/edit sheet, PATCH priorities, re-syncs encrypted card, toast); Offline card in Tier E with real stored data (the old screen hard-coded `O+`), giant blood type, anaphylaxis block, age ribbon, QR, Sunlight toggle; Calm-Crisis "إحنا معاك" (local detection, 0 tokens); AI-down specialty sheet (7 specialties). Emergency `danger-surface` token -> `#7F1D1D` via `stitch.config.json`.
- **Web**: same Calm-Crisis + specialty picker on the assistant; contacts priority reorder; ER console in Sunlight tokens; animated Rx stamp; inactivity now blurs and asks for password/TOTP re-auth (drafts survive) instead of logging out.


### Pass 6 — signed-in QA against the Firebase emulators (found real defects)
Stack used: Firebase Auth + Firestore **emulators**, `backend-api` via `npm run dev:emulator -- --seed`, web-admin production build, Flutter web built with an emulator defines file. Seeded accounts for all five roles. Nothing touched production Firebase.

Defects found by actually signing in, and fixed:
- **E-prescription builder crashed for every doctor** (`getDraft` selector returned a new object each render -> infinite render loop). Stable per-patient empty draft + regression test.
- **Flutter AI assistant input was hidden under the floating tab bar** (unusable on phones). Input now respects the bar's inset.
- Admin bottom nav dropped the 6th page (Security Flags) on mobile; now scrollable and all reachable.
- Sticky "Sign & Issue" bar collided with the mobile nav.
- Calm-Crisis contact button showed a generic label (API returns `full_name`, screen read `name`); tested helper added.
- Smart Vision mode selector: selected label was dark on dark.
- Onboarding pre-filled DOB `1990-01-15` and blood type `O+` (a wrong blood type could be saved unknowingly); now nothing is pre-filled and "not sure" is explicit (not sent).
- Contacts card layout (long visibility switch squeezed names); empty states for chart medications/encounters; safety sidebar idle hint.

Design: per-role accent/glow/lattice and a hero strip on every web portal page, 6-box OTP share-code input, audit log as stacked cards on mobile, Flutter onboarding and legal/consent redesigned on the lattice with glass cards.

Verified signed in in a real browser: doctor (dashboard, patients, redeem, chart, e-prescribe with a live penicillin allergy block), pharmacist, admin (all six pages at 390 px, no overflow), ER Sunlight console, web patient portal (contacts add + reorder persisted, Smart Vision upload end to end), Flutter patient home, history, assistant (Calm-Crisis sent **0** assistant requests), scanner, contacts (shares order with web), offline card + Sunlight toggle, legal, onboarding, pharmacist scan.

### Still not done (be honest)
- Flutter ER scan/profile, face enrolment and the AI-down sheet were not driven in a browser (covered by widget tests only). Camera-based screens cannot run headless.
- Web: doctor dashboard bento animation polish, patient prescription detail and pickup-QR restyle, and the Arabic severity labels in the safety sidebar were not re-checked in Arabic RTL at 390 px; Next.js dev showed a hot-reload hydration artifact (not reproducible on a fresh production build).
- Web idle-lock re-auth is unit-tested with mocked Firebase, not exercised against the emulator.
- Flutter History/empty states are still visually sparse.
- Emulator-only note: Flutter web sends a persisted session's first auth call to the real Google endpoint if reloaded while signed in (`useAuthEmulator` must run before any auth call). Production is unaffected.
- Hotline `08008880700` confirmed by the product owner.

### Verification
Builds (tokens, contracts, backend, web-admin) ✅ · `contracts:check` ✅ · compiled backend boots, 0 `ERR_MODULE_NOT_FOUND` ✅ · lint/typecheck 0 errors ✅ · tests: contracts 3, ui-tokens 6, backend 109, web 65 ✅ · `stitch:sync` 0 pending ✅ · Flutter analyze 0 issues, 83 tests ✅, `build web --release` ✅.


---

## Final Master Delivery — 2026-12-20

Completed all 7 delivery phases cleanly across repo hygiene, real Egyptian drug & synthetic scale dataset, Google Stitch sync, Web Admin UI/UX polish, Flutter multi-platform polish + Android release APK build, live E2E multi-viewport QA, and production Firebase Hosting deployment.

### Phase 1 — Repo Deep Cleanup & GitHub Polish
- Deleted obsolete stray directory `smart-healthcare-systemai-service/` and obsolete `.agents/rules/50-ai-python.md`.
- Removed tracked `.firebase/` cache (`git rm -r --cached .firebase`) and added `.firebase/` to `.gitignore`.
- Cleaned Python/`ai-service` references from `README.md`, `.gitignore`, `.pre-commit-config.yaml`, `.github/CODEOWNERS`, `.github/dependabot.yml`, `.agents/rules/15-boundaries.md`, and `.agents/workflows/verify-stage.md`.
- Upgraded root `README.md` (Mermaid architecture diagram, CI/license/stack badges, live Vercel/Render/Firebase/APK URLs, quick-start, 5-role demo walkthrough).
- Added `LICENSE` (MIT), `SECURITY.md`, `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/{bug_report,feature_request}.md`.
- Fixed broken step-level `env.*` conditionals in `.github/workflows/{deploy-prod,deploy-staging,nightly}.yml` and added Flutter Web Hosting + Storage rules deploy steps to `deploy-prod.yml`.

### Phase 2 — Real Egyptian Drug Dataset & Synthetic Scale Seeding
- **1,550 real Egyptian EDA-registered medications** in `egypt-drugs-dataset.json` & `drugs-dataset.json` + **35 DDI rules & 6 cross-reactivity rules** + **15 triage entries** (1,600 docs in hybrid BM25 index).
- Verified `npm run ai:index -w backend-api`, `npm run seed:dry-run` (**9,432 / 20,000 Spark daily writes = 47.2%**; **1,000 AES-256-GCM National ID round-trips**; **400 Ed25519 Rx signatures verified**).
- Added emulator support (`FIREBASE_AUTH_EMULATOR_HOST`) to `backend-api/scripts/demo-journey.mjs`.
- Verified `docs/DEMO-ACCOUNTS.md` covers all 20 interactive demo accounts across all 5 roles.

### Phase 3 — Google Stitch Sync (`1437344202955287653`)
- Verified all 30 screens + Design System live in Stitch via `StitchMCP`.
- Mapped screen `09` (`Smart Vision Scanner`) to the real web and Flutter screens in `stitch.config.json`.
- `npm run stitch:sync -- --accept`: **Up to date — 0 pending changes (30 screens, tokens `c4f1afaf`)**.
- `npm run tokens:contrast`: **20/20 WCAG contrast checks passed** across Light, Dark, Emergency Tier E, and Sunlight AAA.

### Phase 4 — Web Admin UI/UX Polish (`web-admin/`)
- Added `.sh-bento-enter` staggered entrance animations and upgraded Doctor Dashboard hero/KPI/card polish.
- Added localized Arabic/English severity pill badges (`ممنوع` / `خطير` / `متوسط` / `بسيط` / `معلومة`) to `SafetyAlertBanner` with zero clipping/overflow at `390px` and `1440px` RTL.
- Redesigned Patient Prescriptions (`/patient/prescriptions`) with `RxAuthenticitySeal`, live 10-minute `CountdownRing` + expired blur/regenerate state, and real AI Egyptian Arabic Explainer wired to `GET /v1/patients/me/prescriptions/:prescriptionId/explain`.
- **Critical production bug fixed:** Chromium 158's `Element.prototype.scrollIntoView()` returns a `Promise`; `useEffect(() => endRef.current?.scrollIntoView(...))` returned that `Promise` as React's cleanup function and crashed `/patient/assistant` with `TypeError: i is not a function`. Wrapped in a block body so it returns `void`.
- **Layout bug fixed:** Fixed `4px` horizontal overflow on `/patient/assistant` at `390px` (`min-w-0 flex-1` on input row).

### Phase 5 — Flutter Multi-Platform Polish (`mobile-app/`)
- Fixed **Flutter Web emulator reload auth order** in `FirebaseConfig` (single `_initFuture` guard + `_emulatorConfigured` tracking so `useAuthEmulator` always runs strictly before any `currentUser` or `getIdToken` call).
- Added reusable `ShEmptyState` and `ShSkeletonCard` in `sh_surfaces.dart`.
- Upgraded `PatientHistoryScreen` (timeline header, count pill, skeleton loading, rich empty state, enhanced encounter cards), `EmergencyContactsScreen`, and `PatientHomeScreen` empty states.
- Built **Android release APK** (`app-release.apk`, **79.7 MB**) with clean prod defines and staged to `mobile-app/build/web/downloads/smarthealth.apk` (gitignored, fixes #29).
- Note on **Windows desktop build** (`flutter build windows --release`): host VS 2019 Build Tools lacks `atlstr.h` (C++ ATL component required by `flutter_secure_storage_windows`) and has a stale JDK 25 path in `jni`; noted for host toolchain setup.

### Phase 6 — Live End-to-End Multi-Viewport QA
Stack: Firebase Auth (`:9099`) + Firestore (`:8080`) emulators (`firebase-tools@14.27.0`), `backend-api` (`:4000`, seeded + `demo-journey.mjs`), `web-admin` production build (`:3000`), Chromium 158.

| Suite | Result |
|---|---|
| `node e2e/auth-api.e2e.mjs` | **17/17 passed** |
| `node e2e/live-roles.e2e.mjs` (Patient → Doctor → Pharmacist → Paramedic → Admin) | **57/57 passed** |
| Playwright `auth-flow.spec.ts` | **9/9 passed** |
| Playwright `patient-journey.spec.ts` (record, Rx + step-up QR, history, contacts, AI + `123`) | **5/5 passed** |
| Playwright `portals-audit.spec.ts` (all 5 roles × `1440×900`, `768×1024`, `390×844`, RTL/LTR, RBAC) | **5/5 passed** (0 console errors, 0 raw keys, 0 overflow) |
| Playwright `status-pages.spec.ts` | **5/5 passed** |
| Deep live checks (Rx AI Explainer, Calm-Crisis `tel:08008880700` with 0 API calls, Doctor `@390px` RTL) | **Passed** (`Total errors: 0`) |

### Phase 7 — Final Verification Gate & Release
- `npm run build` (`ui-tokens` → `contracts` → `backend-api` → `web-admin`) ✅
- `npm run contracts:openapi && npm run contracts:check` ✅
- `npm run lint` (0 errors) & `npm run typecheck` (0 errors) ✅
- Tests: `ui-tokens` 6/6 · `contracts` 3/3 · `backend-api` 113/113 · `web-admin` 65/65 · `test:scripts` 5/5 ✅
- `npm run stitch:sync` (`0 pending changes`) & `npm run tokens:contrast` (20/20 WCAG checks passed) ✅
- `node backend-api/dist/main.js` smoke test: `/health` & `/v1/health` HTTP 200 (0 `ERR_MODULE_NOT_FOUND`) ✅
- Flutter: `gen-l10n` · `analyze --fatal-warnings --no-fatal-infos` (0 issues) · `test` (83/83) · `build web --release` · `build apk --release` (79.7 MB) ✅


---

## 150-Point Enterprise Hardening, Edge-Case & User-Story Pass — 2026-12-20

Full audit and targeted hardening across `packages/contracts`, `backend-api`, `firebase/`, `web-admin`, and 6-platform `mobile-app` (Android, iOS, Web, Windows, macOS, Linux). Full traceability matrix: [`docs/QUALITY-SECURITY-MATRIX-150.md`](docs/QUALITY-SECURITY-MATRIX-150.md).

### Key Vulnerabilities & Bugs Fixed
- **Backend & Contracts:**
  - `packages/contracts/src/schemas/prescriptions.ts`: added `isMeaningfulJustification` rejecting repeated characters & `< 3` distinct words (`EC-20`), plus `server_now` on `PickupTokenResponseSchema` (`EC-08`).
  - `packages/contracts/src/schemas/{admin,pharmacy,system}.ts`: `.strict()` on `AdminFacilityPatchSchema` (`SEC-35`), added `ReportForgedRxRequestSchema` / `ReportForgedRxResponseSchema` (`US-30`, `EC-29`), aligned `ReadyResponseSchema` with `crypto` readiness.
  - `backend-api/src/middleware/idempotency.ts`: fixed NX race condition by checking `redis.set(..., 'NX')` return value (`EC-24`, `SEC-39`).
  - `backend-api/src/middleware/security-headers.ts`: added `Cache-Control: no-store, private` + `Pragma: no-cache` (`SEC-31`).
  - `backend-api/src/modules/pharmacy/routes.ts`: `crypto.timingSafeEqual` on SMS OTP (`SEC-43`), added `POST /v1/pharmacy/prescriptions/report-fraud` (`US-30`, `EC-29`), fixed `GET /pharmacy/prescriptions/:id` expiry check + real allergies (`US-25`), fixed lease TTL 10m → 5m + ownership/expiry checks, stopped swallowing `rx_verify_fail` `429` (`SEC-32`).
  - `backend-api/src/modules/doctor/routes.ts`: stopped swallowing `share_code_fail` `429` (`SEC-32`).
  - `backend-api/src/modules/emergency/routes.ts`: fixed extend from +60m unlimited → single +30m extension with `EMERGENCY_SESSION_EXTENDED` audit (`US-36`, `EC-15`), added `EMERGENCY_CONTACTS_READ` audit (`US-35`).
  - `backend-api/src/modules/admin/routes.ts`: blocked self-suspension & self-role-change (`EC-47`), revoked sessions/bumped `session_epoch` on license `suspended`/`revoked` & role approval (`EC-01`, `SEC-40`), formula-safe RFC 4180 CSV export via `shared/csv.ts` + `AUDIT_LOG_EXPORTED` log (`SEC-20`).
  - `backend-api/src/modules/ai/routes.ts`: fixed swapped `requireDoctorGrant(db, patientId, auth.userId)` args (`SEC-34`), fixed `prescription_items` collection query (`US-11`), zeroed vision buffers in `finally` (`SEC-10`, `SEC-47`), wired real `drug_ids` + `signature_valid` into fraud alerts (`EC-48`).
  - `backend-api/src/modules/assistant/routes.ts`: passed `knownNames` into PII scrubber (`SEC-46`).
  - `backend-api/src/modules/biometrics/routes.ts` & `ai/biometrics/face-engine.ts`: stopped swallowing `biometric_enroll_fail` `429`, logged `BIO_LIVENESS_FAILED` + `security_flags` (`EC-10`), refused missing `BIOMETRIC_TRANSFORM_SECRET` in production (`SEC-37`).
- **Firebase & CI:**
  - `firebase/storage.rules`: blocked suspended/deactivated users from reading avatars (`SEC-33`).
  - `firebase.json`: added `Strict-Transport-Security`, `Permissions-Policy`, and `Content-Security-Policy` to Hosting headers (`SEC-21`, `SEC-25`).
  - `scripts/check-bundle-secrets.mjs` & `.github/workflows/ci.yml`: added client-bundle secret scan (`SEC-26`) and `npm audit --omit=dev --audit-level=high` (`SEC-50`).
- **Web Admin (Next.js 16):**
  - `web-admin/components/prescription/RxBuilder.tsx`: fixed critical bug where `reauthCode` was ignored — now verifies password + TOTP via `reauthWithPassword`/`reauthWithTotp` (`US-20`, `EC-19`).
  - `web-admin/components/prescription/OverrideDialog.tsx`: rejects lazy/repetitive justifications (`EC-20`).
  - `web-admin/app/api/auth/session/route.ts`: fails closed (`503`) in production if Firebase Admin auth is unavailable (`SEC-23`).
  - `web-admin/next.config.ts` & `vercel.json`: added `object-src 'none'`, `microphone=(self)`, and `Cache-Control: no-store, private` covering `patient` portal (`SEC-21`, `SEC-25`, `SEC-31`).
  - `web-admin/app/[locale]/print/layout.tsx`: added server-side `requireRole` guard (`SEC-29`).
  - `web-admin/lib/auth/portal.ts` & `session-client.ts`: added `isPathWithinPortal` preventing `/er` matching `/error` (`SEC-28`).
  - `web-admin/lib/crypto/jwks.ts`: hardened `kty`/`crv`/32-byte length & base64url error handling (`SEC-30`).
  - `web-admin/app/[locale]/(pharmacist)/pharmacy/page.tsx`: added 1-click "Report Suspected Forgery" button (`US-30`, `EC-29`).
  - `web-admin/app/[locale]/(er)/er/page.tsx`: amber unverified blood-type warning badge (`EC-26`), live `MM:SS` timer (`US-38`), `<bdi>` isolation (`EC-44`), theme restore on unmount.
  - `web-admin/app/[locale]/(auth)/mfa/enroll/page.tsx`: renders TOTP QR image via `qrcode` (`EC-06`).
  - `web-admin/components/providers/AppProviders.tsx` & `AppShell.tsx`: persisted Sunlight theme, Font Scale (`1`/`1.15`/`1.3`), and Reduce Motion toggles (`US-50`, `EC-45`).
  - `web-admin/lib/security/csv.ts`: RFC 4180 formula-safe CSV helper (`SEC-20`).
- **6-Platform Flutter (`mobile-app/`):**
  - Android: `network_security_config.xml`, `data_extraction_rules.xml`, `fullBackupContent="false"`, `MainActivity.kt` `FLAG_SECURE` (`SEC-01`, `SEC-02`).
  - iOS / macOS: camera/FaceID/photo/mic usage descriptions in `Info.plist`; `com.apple.security.network.client` in `macos/Runner/Release.entitlements` (`SEC-19`).
  - `core/security/security_guards.dart`: URI scheme allowlist (`SEC-07`, `SEC-12`), Vision magic-byte/ext/1.5 MB validator (`SEC-16`), clipboard auto-clear (`SEC-08`), Ed25519 JWKS verifier (`SEC-30`).
  - `core/security/{encrypted_storage,device_key_service,step_up_service}.dart` & `sign_out_button.dart`: `encryptedSharedPreferences: true`, `first_unlock_this_device`, full logout scrub (`SEC-03`, `SEC-04`, `SEC-15`).
  - `core/platform/temp_file_cleaner_{io,stub}.dart`, `er_scan_screen.dart`, `smart_vision_screen.dart`: `try/finally` temp image cleanup (`SEC-10`), 3-attempt QR fallback (`EC-12`).
  - `er_profile_screen.dart`: amber unverified blood-type badge (`EC-26`), empty contacts state (`EC-16`), single-extension UI guard (`EC-15`).
  - `rx_scan_screen.dart`: fixed paper backup code submission (`EC-31`, `US-23`).
  - `core/widgets/medical_id_card_3d.dart`: fixed `96px` horizontal overflow at `1.3x` font scale on `390px` phone (`EC-45`).
  - `main.dart`: gated `FlutterError.presentError`/`debugPrint` behind `!kReleaseMode` (`SEC-09`).

### Final Verification Scorecard

| Gate | Result |
|---|---|
| `npm run build` (`ui-tokens` → `contracts` → `backend-api` → `web-admin`) | ✅ PASS |
| `npm run contracts:openapi && npm run contracts:check` | ✅ PASS |
| `npm run lint` (all 4 workspaces) | ✅ 0 errors, 0 warnings |
| `npm run typecheck` (all 4 workspaces) | ✅ 0 errors |
| `npm run test` + `npm run test:scripts` | ✅ contracts `3/3` · ui-tokens `6/6` · backend `121/121` · web `68/68` · scripts `5/5` |
| `npm run tokens:contrast` | ✅ `20/20` passed (AA + AAA Emergency/Sunlight) |
| `node scripts/check-bundle-secrets.mjs` | ✅ 0 leaks |
| `node backend-api/dist/main.js` smoke test | ✅ alive, 0 `ERR_MODULE_NOT_FOUND` |
| `npm audit --omit=dev` | ✅ 0 vulnerabilities |
| Flutter `pub get`, `gen-l10n`, `analyze --fatal-warnings`, `test`, `build web --release` | ✅ 0 issues · `87/87` tests · built `build/web` |
