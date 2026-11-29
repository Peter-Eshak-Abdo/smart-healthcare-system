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
