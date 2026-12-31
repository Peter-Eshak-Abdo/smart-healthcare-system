# Test evidence: both sites

Updated 31 December 2026. How to repeat it: `AI_HANDOFF.md`, section 5.

## 1. State

| Where | Portal (Vercel) | Patient site (Firebase) |
|---|---|---|
| Local, complete system with emulators and invented data | **All journeys pass** | **All journeys pass** |
| Live | **Not run yet.** The site still runs the version before pull request #65 | **Not run yet.** Deployed after the portal, because it calls the API through it |

Until section 4 is filled in, nobody should say that the live sites were tested.

## 2. Automated suites

| Suite | Result |
|---|---|
| API, `npm test -w backend-api` | 396 of 396 |
| Web components, `npm test -w web-admin` | 102 of 102 |
| Flutter, `flutter test` | 118 of 118, analyzer clean |
| Browser, `npx playwright test` | 95 of 95 (5.9 minutes, two at a time) |
| Restore drill, weekly on GitHub | Passed |
| Lint, types, builds, contracts, contrast, design sync, CodeQL, `npm audit` | Passed |

## 3. Browser journeys, local

Desktop is 1440 × 900 and phone 390 × 844. A journey fails on a failed step, a console error, a failed request or sideways scrolling.

| Role | Portal, desktop | Portal, phone | Patient site, desktop | Patient site, phone |
|---|---|---|---|---|
| Guest: start, sign-in, reset, protected pages | Pass | Pass | Pass | Pass |
| Registration with step 2: patient, doctor, pharmacist, crew | Pass | Pass | Pass | Pass |
| Patient | Pass | Pass | Pass | Pass |
| Doctor | Pass | Pass | Led to the portal (by design) | Led to the portal |
| Pharmacist: genuine and forged code, dispensing | Pass | Pass | Pass | Pass |
| Emergency crew: National ID, profile, end | Pass | Pass | Pass | Pass |
| Administrator: users, audit, health, backups | Pass | Pass | Led to the portal (by design) | Led to the portal |

Across roles: allergy → blocked medicine → signature → dispensing; booking → queue → visit → reminder; two people booking one time; danger signs in
the assistant; notifications in an open and a closed page; making, testing and downloading a backup.

## 4. Live results

| Role | Vercel, desktop | Vercel, phone | Firebase, desktop | Firebase, phone |
|---|---|---|---|---|
| Guest, Patient, Doctor, Pharmacist, Crew, Administrator | Open | Open | Open | Open |

## 5. Found by these tests in this phase, and fixed

| Problem | Fix |
|---|---|
| Sign-in impossible on networks that block Render; the message blamed the internet | The portal forwards `/v1`; messages name the cause |
| Registration step 2 had no way forward | Each step checks its own fields; the button stays visible |
| The start page was drawn twice (React error 418) | Same first drawing on server and browser |
| QR scanner blocked by the content policy | The decoder is part of the site |
| Allergies in English in the Arabic emergency profile | The API follows the language of the request |
| Two tests were wrong, not the product: a random National ID with a governorate that does not exist, and an email address taken for a missing text | Tests corrected |

## 6. Not tested

- Push on a real Android phone: the Android app must first be registered in Firebase. SMS: no provider is connected.
- Gemini and Groq with real keys: tests use a stand-in.
- Restoring on the real project, heavy load, a screen reader, an iPhone.
- People outside the team did not take part.
