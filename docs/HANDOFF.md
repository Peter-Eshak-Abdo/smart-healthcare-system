# Handoff

Where the project stands, what changed in the production-hardening work, what was tested, and what to check before the defence.
Updated 2 January 2027. Releasing, testing and rebuilding the book: `../AI_HANDOFF.md`.

## 1. In one minute

- All eight roles work end to end on the web; patient, pharmacist and paramedic also work in the mobile app.
- One real visit was driven by a browser on desktop, tablet and phone sizes: allergy → diagnosis → blocked medicine → signed prescription → pickup code → dispensing.
- The system is ready for a **demonstration with fictitious data**. It is **not** ready for real patients: the legal and technical reasons are in section 4 and in
  `COMPLIANCE_AND_LICENSING.md`.

## 2. What was fixed

**Access and privacy**

- Revoking a doctor ended only one permission; the doctor's others stayed open. Now all of them end.
- Prescribing, editing visits and safety checks look at the patient's permission again each time.
- A patient's record, photos and dictated notes could reach Gemini or Groq without consent. Now nothing leaves before agreement, and one button withdraws it.
- Names, phones and National IDs in Arabic digits were not removed before calling a model. They are now.
- Withdrawing face consent erases the stored template. Phone numbers are encrypted.
- Another website could sign a user in or out through our session route. Refused now.

**Patient safety**

- If the drug check failed, the screen said "no alerts" and allowed signing. It now blocks and says why.
- Drug classes were matched by name, so sister medicines, combinations and hand-written allergies were missed. Each ingredient is checked now.
- Two red-flag engines disagreed and missed common Egyptian phrases. One engine now, always before any model.
- A model's reply that gives a dose or a diagnosis, stops a medicine or plays danger down is replaced.
- An unreadable record no longer breaks the check; it becomes a warning.

**Correctness under load**

- Share codes, dispensing, approvals, booking and session extension run in transactions. The audit chain also covers who and where, and notices a cut end.

**Emergency**

- Face recognition was a placeholder that compared file bytes. It is now YuNet + SFace with a pose check at enrolment.
- The emergency console had no "not found" state and rejected valid National IDs typed in Arabic digits.

**Signing in and registering**

- On networks that block `*.onrender.com` nobody could sign in. The portal now forwards `/v1` to the API, and the messages name the real cause.
- Step 2 of registration in the app had no way forward: hidden fields blocked the form and the button was out of sight.
- The start page was drawn twice (React error 418) and had no entry for patients.

**New**

- Notifications in the open page, a background tab and a closed browser, with an inbox. A daily encrypted backup, a restore command and a weekly restore drill.
- Several Gemini keys in turn, then a smaller model, Groq, and local answers. A health page for the administrator.

- Doctor search, booking without conflicts, a live queue, clinic hours.
- Egyptian medicines with prices in pounds and their date, true alternatives, dose reminders.
- Passkeys (fingerprint or face on the user's own device) for sensitive actions.
- Recording an allergy, for patients (web and app) and doctors. The diagnosis search, which never worked, works.

**Speed (version 1.2.0)**

- The API remembers database answers and forgets them as soon as it saves something: 72 % fewer reads on a day with 32 visits. Permissions, consent, allergy checks, dispensing and emergency openings always read the database.
- Heavy pages load a quarter to a third less script; API answers are compressed; a silent AI provider costs 3 seconds, no longer 8 to 16.

**Offline, comfort and guides (version 1.3.0)**

- The cards of the start page led guests to "not allowed". They now lead to sign-in with the role chosen, and on to the portal.
- Both sites can be installed and open without internet: assistant with the server's red-flag rules, saved medical card, today's medicines. Saved records are encrypted and erased at sign-out.
- When the database limit is used up or the server is away, a patient sees the last saved record with its time instead of an error. A part of a page that fails no longer takes the page with it.
- Medicine reminders with own times, "later", and progress; the Android app plans its own alarms for 14 days. Settings for age, sight, colours, motion and voice follow the account.
- Every page has a guide: steps, numbered picture, film, voice, and a walk over the real page, in Arabic and English.

**Payments, pharmacy orders, clinic and pharmacy teams (version 1.4.0)**

- Visits and medicine orders can be paid by InstaPay, in cash, or through a payment company. A ledger that only grows, receipts with a QR check, refunds, credit, disputes.
  Thirty special cases, each with a test: `payment_edge_cases_and_stories.md`.
- Patients order from a pharmacy: cart from the prescription, stock, delivery fee by district, map, live timeline. The doctor's signature is checked again before packing.
- Three new roles: secretary, pharmacy manager, pharmacy staff. A secretary has no permission for any medical record.
- Clinic queue with waiting times, days off that move or refund everybody, the doctor's own medicine list, and a patient history split into "mine" and "everybody's".
- Pharmacy stock with dates, shifts with the cash drawer, and a connection for an outside till: `pharmacy_integration_api.md`.
- A profile with photo, encrypted National ID, and an address on a map for everybody. All 27 governorates and 367 districts.
- Answers of the assistant are written from the medicine references, checked by a second model call and by rules, and show their sources.

**Trust, emergency and daily health (version 1.5.0)**

- The emergency card opens before sign-in is ready, with the internet off, on the web and in the app. A tap calls 123; a computer shows the number, a copy button and the contact.
- A follow-up visit can be booked only after a completed examination with the same doctor, within 3 to 30 days that the doctor sets. The page says why not, and offers an examination.
- Paymob is complete: signed messages only, way back, question about a lost message, refunds, and a page that shows which key is missing. Forged messages are limited.
- Push goes through OneSignal when its keys are set, else our own web push, else Firebase; one service for each device, and the administrator sees what happened to each message.
- Tab icon, title and installed app follow the signed-in role and are general after sign-out.
- A printed prescription carries a QR code that anybody can check; it shows no patient and no medicine. Blood pressure, sugar and other readings with charts; lab reports explained after consent.
- Who opened my record, and for what reason. Signed-in devices, each with a sign-out. Speaking and listening in the assistant.
- The full request log held the keys of outside tills and typed searches. Both are removed now. All findings: `security_audit.md`.

**Operations**

- Changing encryption keys moved one field out of about twenty; now all. Old prescriptions stay valid when the signing key changes.
- The runbooks described servers that do not exist; they are rewritten.
- Every API route is in the OpenAPI file, and a test keeps it so. Workflows have read-only rights; all 24 Dependabot alerts are closed.

## 3. Tests

| Suite | Command | Result |
|---|---|---|
| API | `npm test -w backend-api` | 608 passed |
| Web components | `npm test -w web-admin` | 399 passed |
| Mobile | `flutter test` in `mobile-app` | 195 passed, analyzer clean |
| Browser, on a running system | `npx playwright test` in `web-admin` | 147 passed: every role on both sites, on desktop, tablet and phone sizes. Live sites: see `qa_e2e_report.md` |
| Lint, types, builds, contracts, tokens, contrast | see `CLAUDE.md` | All pass; no pending design changes |

`EDGE_CASES_200.md` and `USER_STORIES_200.md` name the test behind each row, and mark what has none.

**Not tested**

- A real phone, an iPhone build, a screen reader, and heavy load.
- Medicine alarms of the Android app on a real phone; the installed site on an iPhone.
- Real SMS and push delivery to a phone (a push message to a closed Chrome was tested live). The Android app is registered; the steps are in `AI_HANDOFF.md`, section 9.

## 4. Known limits

| Limit | Meaning |
|---|---|
| Legal | No PDPC licence, data officer, permit for data abroad, or EDA answer |
| Missing by law | No data export, account closure, automatic deletion or parental consent |
| **Public demo passwords** | `DEMO-ACCOUNTS.md` is public and includes administrators. They exist in the live project, so anyone can sign in. **After the defence run `npm run demo:accounts`** (`AI_HANDOFF.md`, section 9) |
| Second factor | Off by default for staff, so that demo accounts work |
| Face recognition | Thresholds come from 16 photos (same person 0.52–0.82, others up to 0.33). It does not detect a photo held up in an emergency scan, and a replayed video could pass enrolment |
| Drug rules | A small table, not reviewed by a clinical pharmacist; no maximum dose, child dose or pregnancy check |
| **Daily limit** | The free Firestore plan allows 50,000 reads and 20,000 writes a day. On 31 December 2026 the live tests used it up and nobody could sign in until the next day. Version 1.2.0 reads 72 % less on a busy day (`github_research_improvements.md`), but a crowd can still use the limit up. The Blaze plan removes the limit (it needs a payment card; the free amount stays) |
| Dispensing | The pharmacist sees the allergies, but only the doctor's signature is blocked by them. A prescription signed before an allergy was recorded can still be dispensed |
| **Payments** | Until Paymob keys are set, the payment company is a test company. A person confirms InstaPay transfers, because InstaPay offers no interface. Paymob is complete but was never run with a real account. Real use needs a contract and an accountant |
| Push | OneSignal is complete but has no account yet; until then our own web push and Firebase carry the messages. One OneSignal app serves one web address, so the patient site stays with Firebase |
| Speaking | The browser sends the sound to the speech service of its maker (Google in Chrome). The page says so |
| Map | OpenStreetMap unless a Google key is set. Its public tiles are meant for light use. The address search sends only the typed words |
| Medicine in the cart | Whole packs are worked out from the dose text; what cannot be read counts as one pack, and the pharmacist decides |
| Prices | A public list of 20 June 2026, not from the EDA |
| Reminders | The Android app rings by itself. In a closed browser they need push and an awake server; the free Render plan sleeps |
| Without internet | Reading only: booking, visits, prescriptions, dispensing and emergency lookups need the server. The offline assistant knows its own topics and is no diagnosis |
| Backups | Daily and encrypted, but in the same Firebase project: download one each week. Restoring was practised on emulators only |
| List of users | Page n reads all rows before it: the first page costs 50 reads, going through 950 users about 10,000. Search by name or address instead |
| Server only, no screen | Pharmacy face check, visit entered in error, staff-to-facility links, batch number, fraud list |
| Not built | Video visits, an own courier app, tax invoices |

## 5. For the owner

1. The three Gemini keys in Render answer (2 January 2027). `/admin/system` shows the state of each.
2. Deploy new Firestore indexes **before** merging the code that needs them (`runbooks/deploy.md`).
3. Paste the keys of Paymob and OneSignal when the accounts exist: names, places and addresses in `../info.md`, section 4. Renew any till key that was used before 1.5.0; old logs held it.
4. Issue #27: Firebase Storage is not enabled and needs the Blaze plan. Nothing depends on it.
5. Dependabot pull requests: CI passes on #51, #52, #55, #57, #59 and #60; it fails on #53, #54, #56 and #58, which need code changes.
6. CodeQL has no open alert; #23, #26 and #30 were mended in the code (`security_audit.md`).
   Pull request #64 is part of #65 and can be closed.
7. Run `npm run keys:dev` for the live service if any key was ever shared.

## 6. Defence checklist

**The week before**

- [ ] `npm run seed:lite` against the demo project, then sign in once as each role
- [ ] `npm run demo:journey -w backend-api` to fill in a visit, a prescription and a dispensing
- [ ] On the day itself: `npm run demo:day -w backend-api`, because the clinic queue is empty every morning (`DEMO-ACCOUNTS.md`, section 5b)
- [ ] Gemini and Groq keys set; ask the assistant one normal question and one red flag
- [ ] Second copy: emulators on a laptop (`CLAUDE.md`), tested **without internet**
- [ ] A recorded video of the whole journey, in case both fail

**One hour before**

- [ ] Open `/v1/ready` to wake Render; all parts `ok`
- [ ] No live tests since 10:00 on the day before: the database allows 50,000 reads a day, and the limit starts anew at 10:00 (Cairo, winter time)
- [ ] Open both sites **on the network of the room**, several times. Some networks break connections to `*.web.app` for minutes; then show the patient on the Vercel portal, or use a phone as hotspot
- [ ] Five browser profiles signed in, one per role; the phone charged, app installed, offline card opened once
- [ ] Do Not Disturb on; page zoom 110%

**The demonstration (12 minutes)**

1. Patient books a visit and arrives (2 min)
2. Doctor starts it, sees the allergy, tries Augmentin, is stopped, prescribes something else and signs (3 min)
3. Patient confirms with a fingerprint and shows the QR; the pharmacist dispenses; the same QR is refused the second time (2 min)
4. Emergency: National ID → profile; the patient sees who opened the file (2 min)
5. Assistant: a normal complaint, then "صدري واجعني ودراعي الشمال منمل" → 123 (1 min)
6. Administrator: audit chain and emergency review (1 min)
7. Phone in flight mode: the emergency card still opens, and the offline assistant answers (1 min)
8. If time is left: scan the QR code of a printed prescription with a phone of the audience (1 min)

**Questions to expect**

| Question | Short answer |
|---|---|
| Why not scan the fingerprint of an unconscious patient? | Phones never give fingerprints to an app. We use the National ID, the card and the face |
| What if the AI is wrong? | It never decides about safety: rules do. Its replies are checked, and it is always marked as AI |
| What if the hospital system steals the database? | Notes, IDs and phones are encrypted with keys kept outside it. Names, blood type and codes are not, and we say so |
| How do you prevent dispensing twice? | A single-use code and one database transaction. We can show the refusal live |
| Can an administrator read my file? | No. The role has no medical permission, and there is a test for it |
| Is it legal in Egypt? | Not yet for real data. We listed exactly what is needed |
| Is face recognition accurate? | The model is a public one with a clear licence; our own sample is small, so a possible match always asks the crew to confirm |
| Why Firestore and not SQL? | Free hosting and quick start. The cost: no joins, so some checks live in code and are covered by tests |
