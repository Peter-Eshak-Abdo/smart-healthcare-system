# AI Handoff

For the next AI agent or developer. Read `AGENTS.md` (rules, setup) and `docs/ARCHITECTURE.md` (how it works) as well; this file says why things
are as they are, and how to release, test and rebuild the book.

## 1. Where things are

| What | Where |
|---|---|
| Web portal, all eight roles | `web-admin` → Vercel, https://smart-healthcare-system-web-admin.vercel.app |
| Patient, pharmacist and crew site; Android app | `mobile-app` → Firebase Hosting, https://smart-healthcare-system-cce19.web.app; APK on GitHub Releases |
| API | `backend-api` → Render. Clients reach it as `https://<web portal>/v1/...` |
| State, tests, known limits, defence checklist | `docs/HANDOFF.md` |
| Test evidence for both sites | `docs/qa_e2e_report.md` |
| Graduation book | `docs/Smart-Healthcare-System-Documentation.docx` and `.pdf` |
| Demo accounts | `docs/DEMO-ACCOUNTS.md` |

State on 2 January 2027: Vercel and Render follow `main`. The patient site 1.5.0 is built from #102, the Android app (version code 7)
from #104; the tag `v1.5.0` marks #101. Paymob and OneSignal wait for the keys of the owner (`info.md`, section 4).

For people who test by hand, `info.md` has links, accounts and steps. `README.md` is the public face; its pictures and animations lie in
`docs/assets/readme`, so that it does not depend on other sites. `social-preview.png` there is for GitHub → Settings → Social preview (only by hand).

## 2. Decisions and their reasons

| Decision | Reason |
|---|---|
| The portal forwards `/v1` to Render | Some networks in Egypt cannot open `*.onrender.com`; sign-in failed there with a message about the internet |
| Clients never touch Firestore | One place for permissions, consent, limits and audit |
| Danger signs and medicine checks are rules | They can be read, tested and corrected; a model never decides about safety |
| Model order: every key → smaller model → Groq → local answer (`ai/key-pool.ts`, `ai/llm-router.ts`) | Free limits are per key and per model |
| The inbox is the truth, push only announces it | Push can be blocked or lost |
| Push texts hold no name, medicine or diagnosis | They appear on lock screens |
| Restoring is a command, not a button | Nobody overwrites live records by accident |
| Backups lie in Firestore, encrypted | The free plan has no storage bucket. Download one weekly |
| A backup waits when fewer than 5,000 free reads would be left that day (`backupMustWait`) | It reads every record; on 2 January 2027 backups of a live test run locked everybody out until 10:00 |
| Booking uses lock documents | Firestore has no unique constraint |
| Doctor and admin use the web only | The app shows them a button to the portal |
| `useMotionTier()` when rendering, `detectMotionTier()` in effects | Device checks while rendering make server and browser disagree (React error 418) |
| The API keeps database answers in memory (`firebase/cached-firestore.ts`), chosen collections only | 50,000 free reads a day. Each save forgets what it touches |
| Permissions, consent, safety checks, dispensing and emergency use `fresh(db)` | They must never decide on an old answer. Use it for each new decision of this kind |
| The backup AI is asked after 3 s of silence, the first good answer wins | A slow provider is hardly noticed; a dead one costs 3 s |
| Lists in the web portal and the app stay valid for 15 to 30 s | Changing pages costs nothing; `DATA_CHANGED` and `AnswerCache.forget()` empty the memory after each change |
| Two offline assistants, one knowledge (`packages/offline-kit`) | `npm run offline:build` writes the rules of the server, the topics and the medicines into both apps; `cases.json` proves that all three answer alike |
| Saved records: own page only, encrypted, erased at sign-out | `web-admin/lib/offline/vault.ts` (IndexedDB) and `mobile-app/lib/core/offline/snapshots.dart`. Never emergency files or other people's records |
| A phone that rings by itself tells the server so (`own_reminders`) | Otherwise the alarm of the app and the push would both ring. The server stays silent only for doses that this plan covers |
| `sw.js` keeps files, never answers with personal data | A shared computer must not show the last patient |
| Payments are one pure state machine (`payments/engine.ts`) around which the service reads and writes | All 30 special cases can be tested without a database |
| A person confirms InstaPay transfers | InstaPay has no interface for programs. Each payment has its own number, and a transfer number works once |
| The secretary is a role, not a doctor with fewer rights | There is no permission that could open a record by mistake |
| The rights of an employee and the licence of the employer are read on the server (`staff_members`, `auth-context.ts`), not from the sign-in token | A switched-off account or right counts at once, without waiting for a new token |
| A till never changes what a pharmacist must do | It reports "preparing" and "ready"; checking, packing and handing over need a signed-in person |
| The map works without a Google key | OpenStreetMap with Leaflet, or `flutter_map`; if that fails too, the address can be typed |
| QR decoder is part of the site (`mobile-app/web/vendor/zxing`) | The content policy refuses foreign scripts |

## 3. Settings (names only, never values)

`env.example` explains each one. Real values live only in Render, Vercel, GitHub secrets and ignored `.env` files.

- **Render:** `APP_ENV` `WEB_ORIGIN` `FIREBASE_PROJECT_ID` `FIREBASE_CLIENT_EMAIL` `FIREBASE_PRIVATE_KEY` `KEK_CURRENT_ID` `KEK_K1` `BLIND_INDEX_KEY`
  `RX_SIGNING_*` `EMERGENCY_CARD_SIGNING_*` `BIOMETRIC_TRANSFORM_SECRET` `UPSTASH_REDIS_REST_URL` `UPSTASH_REDIS_REST_TOKEN`
  `GEMINI_API_KEYS` (several, separated by commas) `GROQ_API_KEY` `FCM_ENABLED` `BACKUP_DAILY` `STAFF_MFA_REQUIRED` `SMS_PROVIDER` `PAYMENT_GATEWAY` `PAYMOB_*`
- **Vercel:** `NEXT_PUBLIC_API_BASE_URL` `NEXT_PUBLIC_FIREBASE_*` (including `MESSAGING_SENDER_ID`, `APP_ID`), `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (optional)
- **Flutter build (`--dart-define`):** `API_BASE_URL` `FIREBASE_API_KEY` `FIREBASE_APP_ID` `FIREBASE_MESSAGING_SENDER_ID` `FIREBASE_PROJECT_ID`
  `ANDROID_APK_DOWNLOAD_URL` `WEB_PORTAL_URL`

## 4. Release

1. CI green on the pull request.
2. Indexes first: `npx firebase-tools deploy --only firestore --project smart-healthcare-system-cce19`
3. Merge to `main`. Vercel and Render deploy by themselves. Wait for `GET https://smart-healthcare-system-web-admin.vercel.app/v1/ready` → `200`.
4. Patient site (values from the ignored `web-admin/.env.local`; keep `defines.json` out of the repository):
   ```
   cd mobile-app && flutter build web --release --dart-define-from-file=<path>/defines.json
   npx firebase-tools deploy --only hosting --project smart-healthcare-system-cce19
   ```
   `API_BASE_URL` must be the Vercel address, not Render. A `v*` tag does the same through `deploy-prod.yml`.
5. Android app: raise `version` in `mobile-app/pubspec.yaml` and `appVersion` in `api_client.dart`, then build with the **Android** values of
   section 9 and publish. The name of the file must stay `smarthealth.apk`, because the public link uses it:
   ```
   cd mobile-app && flutter build apk --release --dart-define-from-file=<path>/defines-android.json
   cp build/app/outputs/flutter-apk/app-release.apk smarthealth.apk && sha256sum smarthealth.apk
   gh release create v<version> smarthealth.apk --prerelease --title "SmartHealth <version>" --notes-file <notes>
   gh workflow run apk-smoke.yml -f tag=v<version> -f journey=true # emulator: card with and without internet, 123, role icons (reads the live data)
   gh release edit v<version> --prerelease=false --latest
   ```
   It is signed with the Android debug key of the owner's computer (`~/.android/debug.keystore`), like 1.0.x, so a phone takes it as an update.
   Built on another computer, the old app must be removed first. The Play Store needs a key of its own.
6. Run the browser tests on the live sites (section 7). A failure means: fix, deploy, run all again.

Undo: `docs/runbooks/rollback.md`. Lost data: `docs/runbooks/backup-restore.md`.

## 5. Speed and database reads

Version 1.2.0 reads 72 % less on a day with 32 visits (34,700 → 9,557). Tables, sources and decisions: `docs/github_research_improvements.md`.

- `npm run db:reads -w backend-api` prints reads per role. `test/unit/read-budget.test.ts` fails when they grow; look there first after a new page or route.
- A new collection is not remembered until it is listed in `KEEP_SECONDS`. Leave it out when in doubt.
- Each request logs `db_reads`; a local server also sends `X-Db-Reads`. The day's total is on the administrator's system page.
- A script or a person who writes **directly** into the database is not noticed by a running API: wait up to an hour or restart it in Render.
- Something looks old? Set `FIRESTORE_CACHE=false` in Render and compare.
- One API server only. Before a second one: issue #91.
- `node web-admin/scripts/page-weight.mjs` lists the script of each page after a build; CI fails above 320 KB.

Open work:

| Issues | What |
|---|---|
| [#77](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/77) [#78](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/78) [#79](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/79) [#80](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/80) [#81](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/81) | Before the defence: clean demo records, last live run, operation checklist, notifications on a phone, README names |
| [#82](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/82) [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83) [#84](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/84) | After it, first: one app file per processor, shorter QR codes, fixed test questions for the assistant |
| [#85](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/85) [#86](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/86) [#87](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/87) [#88](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/88) [#89](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/89) [#90](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/90) | Then: medicine interactions, FHIR export, Arabic spellings, stronger face check, speed and accessibility checks, safer builds |
| [#91](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/91) [#92](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/92) | Later: answer memory for several servers, only the texts a page shows |
| [#24](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/24) [#27](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/27) | Older: legacy penicillin rows, Firebase Storage |

## 6. Version 1.3.0: offline, comfort, reminders, guides

| Part | Web portal | App and patient site |
|---|---|---|
| Role of a guest, way back after sign-in | `lib/auth/portal.ts`, `proxy.ts` | `lib/app.dart` (`portalAddress`, `signInRoute`), `landingRoute` |
| Saved copies, retries | `lib/offline/vault.ts`, `lib/api` | `core/offline/snapshots.dart`, `core/network/api_client.dart` |
| Assistant without internet | `lib/offline/assistant.ts` | `core/offline/offline_assistant.dart` |
| "Needs internet" with automatic retry | `components/net/OnlineGuard.tsx` | `features/common/online_guard.dart` |
| A part of a page that stops | `components/common/WidgetBoundary.tsx`, `app/**/error.tsx`, `global-error.tsx` | `features/common/recovery.dart` |
| Settings (saved with `PUT /v1/me/preferences`) | `lib/prefs`, `components/settings` | `core/prefs`, `features/settings` |
| Medicine reminders | `public/sw.js`, push, `dose-alert` on an open page | `core/reminders` (alarms of the phone for 14 days, 60 at most), `features/patient/data/dose_book.dart` |
| Page guides | `lib/guides/pages.json`, `public/guides` | `assets/guides`, films in `web/guides/videos` |

- **A new page needs a guide.** Add it to `pages.json`; tests in both apps fail when a page has none. Then take its pictures and films with the local servers
  and the demo journey running (Chrome and ffmpeg needed):
  ```
  cd web-admin
  npx tsx scripts/record-guides.ts ar <id>          # portal
  npx tsx scripts/record-app-guides.ts ar <id>      # patient site and app, from http://localhost:5050
  ```
- A red-flag rule, topic or medicine changed? `npm run offline:build`, then the tests. CI fails while a copy is old.
- Icons of all platforms come from one drawing: `node scripts/build-icons.mjs`. Do not replace single files.
- Android: exact alarms need Android's permission "Alarms & reminders"; without it the alarm may come some minutes late. `compileSdk` is 37.

### Version 1.4.0: payments, orders, teams, profiles

| Part | API | Portal | App |
|---|---|---|---|
| Payments | `modules/payments` | `components/pay` | `features/payments` |
| Pharmacy orders, stock, shifts, till | `modules/commerce` | `components/shop`, `components/pharmacy` | `features/shop` (patient only) |
| Clinic queue, days off, team, medicine list, history | `modules/clinic` | `components/clinic`, `/desk`, `/doctor/clinic` | waiting time in the bookings |
| Profiles, photo, address, map | `modules/me/profile.ts`, `contracts/src/geo` | `components/profile`, `components/map` | `features/profile` |
| Checked answers | `ai/agent/clinical-agent.ts` | `components/assistant`, `/…/ask` | sources under the answer |
| Icon of the role | – | `components/brand`, favicon | `core/brand/role_icon.dart`, Android `activity-alias` |

- **Documents:** `docs/payment_edge_cases_and_stories.md` names a test in each row; `npm run test:scripts` fails when one is gone. `docs/pharmacy_integration_api.md` is for makers of tills.
- **Demo data:** `npm run seed:commerce -w backend-api -- --apply` adds the four new accounts, clinic and pharmacy settings and stock. It does not overwrite what is there.
  Live it also needs `SEED_CONFIRM_PROJECT=<project id>`.
- **Real money:** sign a contract with Paymob, set `PAYMENT_GATEWAY=paymob` and the `PAYMOB_*` values, register the webhook `/v1/payments/webhooks/paymob`, and test with
  their test cards first. Nobody has done this yet.
- **Governorates** come from `packages/contracts/src/geo`; `npm run geo:build` writes the copy for the app, and CI fails while it is old.
- The icon on the home screen changes on Android only, when the switch in the settings is on, and after the app is left: changing it while open would close the app. iPhones keep the general icon.

### Version 1.5.0: trust, emergency, daily health

| Part | API | Portal | App |
|---|---|---|---|
| Emergency card, 123 | `modules/patients/emergency-card.ts` | `lib/offline/card.ts`, `/emergency-card` | `features/emergency_card` |
| Follow-up rule | `modules/appointments/follow-up.ts` | booking page, `/doctor/clinic` | `features/appointments` |
| Online payment | `modules/payments/gateway.ts` | `/payment/callback`, `/admin/payments` | `features/payments` |
| Push | `integrations/push-channels.ts` | `lib/notifications`, `public/push` | `core/services/push_service.dart` |
| Public check, print | `/v1/public/prescriptions/verify` | `/verify-rx`, print page | – |
| Measurements, lab reports | `modules/record` | `/patient/health` | `features/health` |
| Who opened it, devices | `modules/record`, `modules/auth` | `/patient/access`, security page | the same pages |

- **Only signed fields of Paymob count.** The order number beside them (`merchant_order_id`) is not covered by the HMAC; a payment is matched by Paymob's own order number (`order.id`), which is signed. Keep it so.
- **One device, one push service.** The form of the saved address decides: `onesignal:…` OneSignal, a JSON object our own web push, anything else Firebase.
- **A follow-up is used up by booking it** and given back by cancelling. The check runs again inside the booking transaction.
- **Lab files** lie encrypted in parts in `lab_report_parts`, because there is no storage bucket.
- **A session that ended elsewhere** (the demo accounts are shared, and signing out ends every session): `web-admin/lib/auth/session-ended.ts` stops the requests and leads to sign-in. Only the four sign-in codes do that; a wrong pickup code is also 401 and stays on the page.
- **Campaigns of the Firebase console** have no `notification_id`, so the open page shows them from the push message itself (`campaignOf`, `campaignToast`). The API puts each
  device into the topics `all` and its role (`push-topics.ts`) and takes it out at sign-out. How to send one: `info.md`, section 3.11. Real test: `web-admin/e2e/campaign-real.spec.ts`.
- **Signing out one device** ends its session at the next request (`sign_ins`), not only its refresh token.
- The findings of the security review and what was decided: `docs/security_audit.md`.

## 7. Tests

The whole gate is in `CLAUDE.md`. Browser tests need the emulators, the API and the portal; `patient-site.spec.ts` also needs the built Flutter site:
```
node scripts/serve-hosting.mjs 5050           # mobile-app/build/web with the headers of firebase.json
cd web-admin && npx playwright test --workers=2 --reporter=line
```
Live (`roles`, `patient-site`, `care-journey`, `patient-journey`; they use the demo accounts and create accounts at `example.test`):
```
E2E_WEB_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app
E2E_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app
E2E_APP_BASE_URL=https://smart-healthcare-system-cce19.web.app
E2E_FIREBASE_API_KEY=<public web key>
npx playwright test roles patient-site patient-journey --workers=1 && npx playwright test care-journey -g "desktop|mobile"
```
The medicines of the demo patient end after 30 days. Renew her story, and give demo doctors clinic hours, with:
```
DEMO_FORCE=1 DEMO_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app FIREBASE_WEB_API_KEY=<public web key> npm run demo:journey -w backend-api
```
The tests write into patients of their own (`newPatient()` in `e2e/api.ts`) and use Dr. Sherif. If demo records got untidy all the same, for
example after a rehearsal, put them back (first without `--apply`, to look):
```
DEMO_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app FIREBASE_WEB_API_KEY=<public web key> npm run demo:clean -w backend-api -- --apply
# on the morning of a demonstration: today's queue, payments, orders and shifts for every role (about 3,000 reads, 5 minutes)
DEMO_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app FIREBASE_WEB_API_KEY=<public web key> npm run demo:day -w backend-api
```
**Is it the site or the network?** On 31 December connections from the team's network to `*.web.app` broke for minutes (`ERR_CONNECTION_RESET`,
during the TLS handshake), while Vercel and other Google addresses answered. The same tests from GitHub's network tell the two apart; failure
pictures are attached to the run. Clean up the test data afterwards. **Not more than one full live run a day:** each spends part of the
50,000 free database reads. When they are used up, the API answers 503 `database_quota_exceeded` until 08:00 UTC.
```
gh workflow run live-e2e.yml
```
On this team's computer (8 GB): `firebase-tools` 16 needs Java 25, version 15.37 runs with the installed Java 21. The APK builds with little memory after
`export GRADLE_OPTS="-Dorg.gradle.jvmargs=-Xmx1100m -Dorg.gradle.workers.max=1"` and `flutter build apk --release --no-android-gradle-daemon …`.
Build the portal (`npm run dev:emulator -w web-admin -- build`, then `-- start`): the browser tests run faster on it than on the development server.
About seven forged codes lock a pharmacist out for a while; restart the local API to go on.

The emulator does not check the direction of an index, and it accepts any key: test new queries and new keys live.

`E2E_SHOTS=<folder>` also saves pictures. After a restore drill the demo accounts have no passwords: seed again.

## 8. The book

```
npx tsx scripts/docs/collect.mts              # facts from the code   -> scripts/docs/facts.json
npx tsx scripts/docs/samples.mts              # real API answers, speed (local servers running)
node scripts/docs/render-diagrams.mjs         # docs/assets/diagrams
node scripts/docs/render-code.mjs             # docs/assets/code_images
python scripts/generate_docs.py               # the .docx (needs: pip install python-docx pillow)
powershell -File scripts/docs/to-pdf.ps1      # contents and page numbers in Word, then the .pdf
```
- Text: `scripts/docs/book/*.md`. Its format is explained at the top of `generate_docs.py`.
- Test results: `scripts/docs/qa.json` and `scripts/docs/book/41-live-status.md`. Update both after each live run.
- Names, student numbers and supervisors on both covers: `TEAM`, `cover` and `back_cover` in `generate_docs.py`. Logos: `docs/assets/logos`.
- Pictures: `docs/assets/screenshots`, taken on the live sites with `E2E_SHOTS`.
- State on 2 January 2027: 170 pages (the limit is 170). Two desktop pictures that follow each other stand side by side. If text is added, remove some elsewhere.

## 9. Before real people use it

**1. Demo accounts.** Their password is public, administrators included. They stay open until the defence is over. Then, with the live values in
`backend-api/.env`:
```
npm run demo:accounts -w backend-api                       # counts them, changes nothing

# new password for all demo accounts, everybody signed out, accounts of the browser tests closed
DEMO_NEW_PASSWORD='<at least 12 characters>' SEED_CONFIRM_PROJECT=smart-healthcare-system-cce19 npm run demo:accounts -w backend-api -- --rotate --apply

# or close them all; needs an active administrator who is not a demo account
SEED_CONFIRM_PROJECT=smart-healthcare-system-cce19 npm run demo:accounts -w backend-api -- --disable --apply
```
Nothing is deleted, because the audit log refers to these accounts.

**2. Gemini keys.** Three keys are set in Render (`GEMINI_API_KEYS`) and were ready on 2 January 2027. When Google refuses one or is slow, Groq answers.

**3. Push on a real Android phone.** The Android app is registered in Firebase (`1:279948304041:android:20a2141d827bee424ad3b8`, package
`app.smarthealth.smarthealth_mobile`). It needs no `google-services.json`, because the settings are build values. Still to do by hand:
```
npx firebase-tools apps:sdkconfig ANDROID 1:279948304041:android:20a2141d827bee424ad3b8 --project smart-healthcare-system-cce19
# copy defines.json to defines-android.json; FIREBASE_APP_ID = mobilesdk_app_id, FIREBASE_API_KEY = current_key from that answer
cd mobile-app && flutter build apk --release --dart-define-from-file=<path>/defines-android.json
```
Install the APK on a phone, sign in, allow notifications, and book an appointment from a second device. The APK on GitHub Releases (from 1.1.0 on) is built this way. Steps for the three states: `info.md`, section 3.10.

**4. The rest** is in `docs/HANDOFF.md`, section 4. The most important: medical rules were not reviewed by a pharmacist, and no real patient data may
be entered.
