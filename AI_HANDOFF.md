# AI Handoff

For the next AI agent or developer. Read `AGENTS.md` (rules, setup) and `docs/ARCHITECTURE.md` (how it works) as well; this file says why things
are as they are, and how to release, test and rebuild the book.

## 1. Where things are

| What | Where |
|---|---|
| Web portal, all five roles | `web-admin` → Vercel, https://smart-healthcare-system-web-admin.vercel.app |
| Patient, pharmacist and crew site; Android app | `mobile-app` → Firebase Hosting, https://smart-healthcare-system-cce19.web.app; APK on GitHub Releases |
| API | `backend-api` → Render. Clients reach it as `https://<web portal>/v1/...` |
| State, tests, known limits, defence checklist | `docs/HANDOFF.md` |
| Test evidence for both sites | `docs/qa_e2e_report.md` |
| Graduation book | `docs/Smart-Healthcare-System-Documentation.docx` and `.pdf` |
| Demo accounts | `docs/DEMO-ACCOUNTS.md` |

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
| Booking uses lock documents | Firestore has no unique constraint |
| Doctor and admin use the web only | The app shows them a button to the portal |
| `useMotionTier()` when rendering, `detectMotionTier()` in effects | Device checks while rendering make server and browser disagree (React error 418) |
| QR decoder is part of the site (`mobile-app/web/vendor/zxing`) | The content policy refuses foreign scripts |

## 3. Settings (names only, never values)

`env.example` explains each one. Real values live only in Render, Vercel, GitHub secrets and ignored `.env` files.

- **Render:** `APP_ENV` `WEB_ORIGIN` `FIREBASE_PROJECT_ID` `FIREBASE_CLIENT_EMAIL` `FIREBASE_PRIVATE_KEY` `KEK_CURRENT_ID` `KEK_K1` `BLIND_INDEX_KEY`
  `RX_SIGNING_*` `EMERGENCY_CARD_SIGNING_*` `BIOMETRIC_TRANSFORM_SECRET` `UPSTASH_REDIS_REST_URL` `UPSTASH_REDIS_REST_TOKEN`
  `GEMINI_API_KEYS` (several, separated by commas) `GROQ_API_KEY` `FCM_ENABLED` `BACKUP_DAILY` `STAFF_MFA_REQUIRED` `SMS_PROVIDER`
- **Vercel:** `NEXT_PUBLIC_API_BASE_URL` `NEXT_PUBLIC_FIREBASE_*` (including `MESSAGING_SENDER_ID`, `APP_ID`)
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
5. Run the browser tests on the live sites (section 5). A failure means: fix, deploy, run all again.

Undo: `docs/runbooks/rollback.md`. Lost data: `docs/runbooks/backup-restore.md`.

## 5. Tests

The whole gate is in `CLAUDE.md`. Browser tests need the emulators, the API and the portal; `patient-site.spec.ts` also needs the built Flutter site:
```
node scripts/serve-hosting.mjs 5050           # mobile-app/build/web with the headers of firebase.json
cd web-admin && npx playwright test --workers=2 --reporter=line
```
Live (only `roles` and `patient-site`; they use the demo accounts and create accounts at `example.test`):
```
E2E_WEB_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app
E2E_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app
E2E_APP_BASE_URL=https://smart-healthcare-system-cce19.web.app
E2E_FIREBASE_API_KEY=<public web key>
npx playwright test roles patient-site --workers=1
```
`E2E_SHOTS=<folder>` also saves pictures. After a restore drill the demo accounts have no passwords: seed again.

## 6. The book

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
- Still to be filled in by the team: names, supervisor and logos, marked with `[ ]` on both covers. Edit them in `generate_docs.py` (`cover`, `back_cover`).

## 7. Open points

See `docs/HANDOFF.md` section 4. The most important: demo passwords are public, medical rules were not reviewed by a pharmacist, push on Android needs
the Android app registered in Firebase, and no real patient data may be entered.
