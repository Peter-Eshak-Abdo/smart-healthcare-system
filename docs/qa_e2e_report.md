# Test evidence: both sites

Updated 2 January 2027. How to repeat it: `AI_HANDOFF.md`, section 7.

**Campaigns of the Firebase console, 2 January 2027:** sent to one real Chrome. On the live site of that day one arrived while the patient site was open and the page showed nothing;
with the site closed the system showed it. With the new build, served locally with live Firebase, the line, the card and its button work (`campaign-real`, passed).
Not tried: a topic sent from the console, the portal with a real campaign, and a real Android phone.

**After 1.5.0, 2 January 2027:** a page whose account was signed out on another device went on asking the API and filled the console with 401 answers. It now leads to
sign-in with an explanation, and back to the same page afterwards (`e2e/session-ended.spec.ts`, passed locally). The audit of every portal page ran with the data of
`demo:day`: 23 of 24 passed in the first run; Dr. Karim's desktop pages ran out of time on the busy computer and passed alone. The pictures showed numbers of the clinic queue in the
wrong order in Arabic (new / follow-up / representative); corrected after that run and covered by type check and unit tests only. Unit tests: portal 405, API 608, contracts 3.

**Version 1.5.0:** all 147 local browser tests passed with the built portal and the built patient site: 143 in one run of 35 minutes, two alone afterwards, and the two added during the live checks.
One of the two ran out of time on the busy computer. The other looked for a link by its exact address, and the link now has the full address in front; the test was corrected.
New: the emergency card with and without internet, calling 123, the follow-up rule, the public check of a prescription, measurements and lab reports, who opened the record,
signed-in devices, tab icons of the roles, the return from the payment company.

**Version 1.4.0:** all 128 browser tests passed on local servers with the built portal and the built patient site. In the full run 109 passed; 8 failed and 11 were
skipped behind them. Six of the eight needed demo records that the new database did not have yet, one ran out of time on the busy computer, and one had found a real
fault: the pharmacy settings could be scrolled sideways on a phone. After filling in the records and mending the page, all 19 passed.
New: paying a visit, ordering medicine to the door, the test payment company, the clinic desk, shifts and the key of a till, and an audit of every page of the new roles.
These tests found and led to fixes for: a refused transfer that hid the form for the next one, a pin on the map that left the governorate empty, and long labels running out
of their frame on phones. Reading the code again found one more: changing the encryption key would have failed for saved refund addresses; it is mended and tested.

**Version 1.3.0:** all 109 browser tests passed on local servers with the built portal and the built patient site, run in groups. New: portal cards,
both sites without internet, settings that are remembered, page guides, installation, and nothing of the patient left after signing out.
These tests found and led to fixes for: the offline worker not installing for English visitors, a shifted screen-reader layer on the patient site, the Light
theme never showing on the portal, and a return address with a hidden tab that could have led to another site.

**Live demo data, 1 January 2027:** cleaned with `demo:clean` after the limit started anew. Seven uncollected test prescriptions of Mona and seven test
allergies of Fatma are gone, and the 14 remaining accounts of the browser tests of 31 December are deactivated. The National IDs of all five demo patients in `info.md`
were confirmed by emergency lookups. One old duplicate `PENICILLIN` row of Mona is left (issue #24); her real penicillin allergy is a separate entry.

## 1. State

| Where | Portal (Vercel) | Patient site (Firebase) |
|---|---|---|
| Local, complete system with emulators and invented data | **All journeys pass** | **All journeys pass** |
| Live, on the public addresses | **All journeys run passed** with 1.5.0 (section 4) | **All journeys run passed** with 1.5.0 (section 4) |

## 2. Automated suites

| Suite | Result |
|---|---|
| API, `npm test -w backend-api` | 608 of 608 |
| Web components, `npm test -w web-admin` | 399 of 399 |
| Flutter, `flutter test` | 195 of 195, analyzer clean |
| Browser, `npx playwright test` | 147 of 147; one more, a real push message, is run by hand on the live site |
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
| Paying a visit, ordering medicine, test payment company | Pass | Pass | Component tests, pictures | Component tests, pictures |
| Secretary, pharmacy manager, pharmacy staff | Pass | Pass | Led to the portal (by design) | Led to the portal |

Across roles: allergy → blocked medicine → signature → dispensing; booking → queue → visit → reminder; two people booking one time; danger signs in
the assistant; notifications in an open and a closed page; making, testing and downloading a backup.

## 4. Live results

### Version 1.5.0, 2 January 2027

Real browsers against the public addresses, desktop 1440 × 900 and phone 390 × 844.

| Run | Result |
|---|---|
| `record-and-safety` on Vercel: card, calling 123, follow-up rule, public check of a prescription, measurements, who opened the record, devices, tab icons | 17 of 17 |
| `payments-and-orders` and `offline-and-access` on Vercel | 19 passed, 1 left out because it makes an account |
| `portals-audit` on Vercel: every page of all eight roles | 24 of 24 |
| `roles`, `patient-journey`, `status-pages` on Vercel | 35 of 35 |
| `patient-site` on Firebase, also without internet | 22 of 22 |
| `care-journey`, `notifications-and-system`, `clinic-and-medicines`, `security-and-er` on Vercel, first try | 8 of 13 |
| Second try after the limit started anew: passkey, two look-ups by National ID, the notice to the patient | 4 of 4 |
| `patient-site`, the new 1.5.0 journey on Firebase: card with and without internet, 123, role icon, measurements, devices; English on the desktop, Arabic on the phone | 2 of 2 |
| `push-real` on Vercel: a booking reaches a real Chrome in which the site is closed, through Firebase | 1 of 1 |

**Found on the live system and mended the same day**

- The live run used up the free daily limit of the database at 06:51 Cairo time, and both sites showed the "daily limit" page until 10:00. Four of the five failures above come
  from this. A backup reads every record (10,622 that day), and the browser test made one; a second one stopped halfway at the limit. A backup now waits for the next day when fewer than 5,000 free reads would be left (#103),
  and the live run makes none.
- The fifth failure is the browser: Chrome gives a private test window no push messages. `push-real.spec.ts` uses a normal profile instead.
- The first version of 1.5.0 did not start on Render. Most likely one of the new settings there is empty or mistyped; such a setting now counts as not set and its name is logged (#102).
- The card in the app said "no allergies recorded" when the server had sent no details. It now says that the details are missing (#102).
- Without internet, a home page that had never been loaded gave no way to the saved card. It now has the button (#102).

- The Android app changed its home-screen icon as soon as it was out of sight, and Android then closed its window. Whoever opened the app again at once, or came back from the
  phone or the pictures right after signing in, could find it closed. The icon now changes only when the person leaves the app. Found by the phone test.
- In the dark theme the scrollbars and calendars of the portal were white. They now follow the theme. Only a real Chrome window showed it; test windows hide scrollbars.

The 28 test accounts of this day are deactivated. No order, payment or visit of the tests is open. Mona has 13 sample measurements for the demonstration.
Not tested: a real phone, and the real accounts of Paymob and OneSignal (their keys are not there yet).

### Version 1.4.0, 1 January 2027

48 checks on desktop and phone against the public addresses. All passed in the end; two needed a correction first.

| Run | Result |
|---|---|
| `portals-audit` on Vercel: every page of all eight roles, the home page also in English | 16 of 16 |
| `payments-and-orders` on Vercel: paying a visit, the order from cart to door, the test payment company, clinic desk, shifts, till key | 10 of 10 |
| `patient-site` on Firebase, also without internet | 22 of 22 |

- The order journey found that Vercel still blocked the browser's location, so "use my current location" could not work on the portal. Mended, with a test (#98).
- On the next run one order met a broken connection (502). The automatic repeat came while the first request was still running, and the patient read "unexpected
  problem" although the order had been made. Both apps now say to wait and press the same button again (#99). After that the order journeys were repeated and passed.
- The test patients of these runs are deactivated and the one open test order is cancelled.
- Not tested: a real phone, and a real payment company.

### Version 1.3.0, 1 January 2027

29 journeys on desktop and phone against the public addresses, with the demo accounts. All passed.

| Run | Result |
|---|---|
| `offline-and-access` on Vercel, English and Arabic: cards, no internet, settings and Light, guides, installation | 9 of 9 |
| `roles` on Vercel: guest, patient, doctor, crew, administrator | 8 of 8 |
| `patient-site` on Firebase, also without internet | 12 of 12 |

- Three journeys did not pass at the first try because the test was too strict or too fast; they passed after the test was corrected. One more try was needed
  because the network here cut a connection to `web.app`.
- Left out on purpose: tests that make accounts or leave prescriptions on the demo patient. They pass locally.
- Not tested: a real phone.

### Version 1.1.0

31 December 2026, real browsers against the public addresses, database, accounts and signing keys of the live system.

| Role | Vercel, desktop | Vercel, phone | Firebase, desktop | Firebase, phone |
|---|---|---|---|---|
| Guest: start, sign-in, reset, protected pages | Pass | Pass | Pass | Pass |
| Registration with step 2: patient, doctor, pharmacist, crew | Pass | Pass | Pass | Pass |
| Patient | Pass | Pass | Pass | Pass |
| Doctor | Pass | Pass | Led to the portal (by design) | Led to the portal |
| Pharmacist: genuine and forged code | Pass | Pass | Pass | Pass |
| Emergency crew: National ID, profile, end | Pass | Pass | Pass | Pass |
| Administrator: users, audit, health, backups | Pass | Pass | Led to the portal (by design) | Led to the portal |

| Run | Result |
|---|---|
| `roles` on Vercel | 18 of 18 |
| `patient-site` on Firebase | 18 of 18 |
| `care-journey` on Vercel: allergy → blocked medicine → signature → dispensing | 2 of 2 |
| `patient-journey` on Vercel: record, pickup code, contacts, booking conflict, assistant | 12 of 12 |

### What went wrong after these runs, on the same day

The table above is the run in which all 50 tests passed (about 10:42 to 10:52 UTC, portal version `f7a7c6e`). Later runs did not all pass:

| Time (UTC) | Run | Result | Cause |
|---|---|---|---|
| 11:07 | Vercel, from our network, portal version `2a41235` | 32 of 32 | |
| 11:07 and 11:17 | Firebase, from our network | 9 and 10 of 18 | Connections to `*.web.app` and `*.firebaseapp.com` were reset during the TLS handshake, in bursts. Vercel and other Google addresses answered at the same moment. One failure was the test: it typed faster than the field opened |
| 11:27 | Firebase, from GitHub's network | 12 of 18 | No connection error. The slow computer lost typed letters; the tests now check each field |
| 11:40 | `roles` on Vercel, from GitHub's network | 18 of 18 | |
| from 11:45 | everything | failed | **The free database limit of 50,000 reads a day was used up** ("Quota exceeded"), mostly by these runs. Nobody could sign in |

Corrected: fewer reads, and a clear message instead of "internal error" (#73). **Still open:** one full repeat on the final version, after the
limit starts anew at 08:00 UTC (10:00 in Cairo): `gh workflow run live-e2e.yml`.

### Assistant with the real providers

| Test | Result |
|---|---|
| Harmless question ("a light headache after a late night") | A fitting answer in Egyptian Arabic after 5.8 s, level "self-care", with the disclaimer |
| Failover | **Works.** Google refused the only Gemini key; it was rested for one hour and Groq answered the same question |
| Danger signs ("my chest hurts and my left arm is numb") | Emergency level and the number 123 after 1.4 s, by rules, without a model |
| Rotation between several Gemini keys | Not possible live, because only one key is set in Render. Proven by unit tests (`key-pool.test.ts`) |

**To do for the owner:** the Gemini key in Render is refused by Google. Make a new one in Google AI Studio and set `GEMINI_API_KEYS` (several keys
separated by commas). Until then every answer comes from Groq.

## 5. Found by these tests in this phase, and fixed

| Problem | Fix |
|---|---|
| Sign-in impossible on networks that block Render; the message blamed the internet | The portal forwards `/v1`; messages name the cause |
| Registration step 2 had no way forward | Each step checks its own fields; the button stays visible |
| The start page was drawn twice (React error 418) | Same first drawing on server and browser |
| QR scanner blocked by the content policy | The decoder is part of the site |
| Allergies in English in the Arabic emergency profile | The API follows the language of the request |
| Live only: nothing could be signed (prescriptions, emergency card), because the keys on Render had kept the quotation marks of the `.env` file | Keys are read with or without quotation marks; `/v1/ready` names an unreadable key |
| Live only: the administrator's start page answered 500, because its query ran against the direction of the index | The query follows the index. The emulator does not check this, so new queries need a live test |
| Live only: a failed answer of a cacheable address was stored for five minutes | Errors always carry `no-store` |
| Live only: with 1,300 users a new doctor could wait for approval unseen, because the list read the first 100 of all users | The API lists the licences that wait, longest first |
| The emergency profile showed the code `twice_daily` instead of words | All pages and the phone card share the wording |
| Desktop: the next prescription covered the lower half of the pickup code, so it could not be scanned. The tests were green; the pictures showed it | Windows are drawn above all cards, and the test checks all four corners of the code |
| Demo data: the generator had prescribed a penicillin to an allergic patient, past the check of the doctor | The generator skips such medicines, with a test. The live plan was corrected |
| Live only: a used-up daily database limit looked like "internal error", and the service spent reads without need | 503 with the reason; the message worker asks less often; a good audit check is shown for ten minutes |
| Live data: Mona could not be found by National ID (her ID was stored under an older key) | Her search value was made again by the live service |
| Live data: no doctor could be booked, because the data was older than the booking function | `demo:journey` now also enters clinic hours |
| A blood type that nobody recorded was shown as a giant "unknown", in the emergency profile even as "patient-reported" | It says "not recorded", with tests for web and app |
| The visit test wrote into the record of Fatma, a demo patient, and so it could not notice that a diagnosis joins the chronic list only when the doctor ticks it | The tests use patients of their own; `demo:clean` puts the demo records back |
| Two tests were wrong, not the product: a random National ID with a governorate that does not exist, and an email address taken for a missing text | Tests corrected |

## 6. Not tested

- Push on a real Android phone (the app is registered in Firebase; see `AI_HANDOFF.md`, section 9). SMS: no provider is connected.
- An answer from Gemini with a valid key; Groq was tested.
- Restoring on the real project, heavy load, a screen reader, an iPhone.
- A real InstaPay transfer, a real card, a real till, and the icon of the role on the home screen of a real phone.
- People outside the team did not take part.
