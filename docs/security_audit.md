# Security audit, version 1.5.0

2 January 2027. What was checked, how, what was found, and what is still open. Every statement names its file or test, so it can be checked again.
The threat model is in `role-01-super-security.md`; the legal side in `COMPLIANCE_AND_LICENSING.md`.

Nobody outside the team has tested the system. This is our own review, helped by CodeQL, `npm audit` and Dependabot.

## 1. Findings of this review

| No. | Finding | Severity | State |
|---|---|---|---|
| 1 | Keys of pharmacy tills (`X-Api-Key`) were written to the request log as plain text | High | Fixed. The log has no headers now. Test `unit/request-log.test.ts` |
| 2 | Typed searches were written to the log with the address, for example the name of a patient | Medium | Fixed. Only the names of the filters are kept. Same test |
| 3 | The payment adapter trusted an order number that the payment company does not sign | High, before any real use | Fixed. Only signed fields are read. Test `payment-gateway` |
| 4 | Without keys, the real payment company was silently replaced by the test company | Medium | Fixed. With half a configuration online payment is off, and the administrator's system page names the missing settings. InstaPay and cash go on |
| 5 | The way back from the offline page used the address as it came (CodeQL #26) | Medium | Fixed, section 2 |
| 6 | The portal named its framework in `X-Powered-By` | Low | Fixed in `web-admin/next.config.ts` |
| 7 | Forged payment messages could be sent without limit | Low | Fixed. 20 in 5 minutes, then 15 minutes pause |
| 8 | A lost phone could only be locked out by signing out everywhere | Low | Fixed. Each signed-in device can be ended alone, section 6 |
| 9 | The checksum of the audit log looks like a weak password hash (CodeQL #23) | None | False alarm, section 2 |

**To do by the owner after finding 1:** make new keys for every till that was connected before 1.5.0 (pharmacy portal → settings → till), because old logs of
the host may still hold them. In the demonstration only test keys were used.

## 2. CodeQL

**#26, `js/client-side-unvalidated-url-redirection`, `web-admin/app/[locale]/offline/page.tsx`.** The page read `?from=` and made a link of it.
Cause: an address that somebody else can write was used as the target. Now `pathInThisSite()` in `web-admin/lib/auth/portal.ts`:

1. refuses everything that does not start with one `/`, and `//`, `\`, tabs and line breaks (browsers drop those, so `/<tab>/evil.example` would become `//evil.example`);
2. accepts only letters, digits, `-`, `_` and `/` in the path and drops the query and the anchor;
3. builds the link again behind a fixed `/ar/` or `/en/`, so another host or `javascript:` is impossible.

**#30, `js/redos`, the same function.** CodeQL found this one on the pull request, before it was released: the first pattern of step 2 could need very long for an
address of many `-` with a wrong ending. Each part is now separated by exactly one `/`, so there is one way to read an address. A test checks 50,000 characters.

Test: `web-admin/tests/components/security-hardening-150.test.ts`.

**#23, `js/insufficient-password-hash`, `backend-api/src/security/audit.ts`.** Each row of the audit log carries a SHA-256 over its content and the hash of
the row before. That is a checksum for detecting changes. No password goes into it: passwords never reach our server, Firebase Authentication stores them
(scrypt). A slow password hash such as bcrypt would add no protection and would slow every request down. The reason stands at the function.

## 3. Headers

Read from the two live sites with `curl -I`; those of the API from its code (`middleware/security-headers.ts`), because all traffic reaches it through the portal.

| Header | Portal (Vercel) | Patient site (Firebase) | API (Render) |
|---|---|---|---|
| `Content-Security-Policy` | own scripts, sign-in with Google, OneSignal; no frames around the site | own scripts, no frames around the site | helmet default |
| `Strict-Transport-Security` | 1 year, with subdomains | 1 year, with subdomains | 1 year, with subdomains |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | `nosniff` |
| `X-Frame-Options` | `DENY` | `DENY` | `SAMEORIGIN` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | `strict-origin-when-cross-origin` | `no-referrer` |
| `Permissions-Policy` | camera, microphone and location only for the site itself | same | not needed, no pages |
| `Cache-Control` of answers | | | `no-store, private` |
| Names the server program | no | no | no |

One weakness stays: the portal allows `'unsafe-inline'` for scripts, because Next.js writes its start data into the page. A nonce would force every page to be
made on each request and would break the saved offline pages. React escapes every text, and no page writes raw HTML from a user.

## 4. Limits against guessing

`backend-api/src/middleware/rate-limit.ts`. Counted in Redis, and in the memory of the server while Redis is away.

| What | Counted by | Limit | Then |
|---|---|---|---|
| Sign-up, public prescription and receipt pages | address | 10 a minute | 1 minute pause |
| Sign-in checks of our API | connection | 60 a minute | until the minute ends |
| **Password and reset email** | account and address | by Firebase Authentication | `too-many-requests`, shown in plain words |
| Wrong share codes | doctor | 5 in 15 minutes | 15 minutes |
| One-time code of a pharmacy, sent | prescription | 3 in 15 minutes | 15 minutes |
| One-time code of a pharmacy, wrong | request | 5 in 5 minutes | a new code is needed |
| Wrong pickup codes | pharmacist | 10 an hour | 1 hour |
| Emergency: any search | crew member | 5 a minute, 20 an hour | 1 minute, 1 hour |
| Emergency: National ID | crew member | 20 an hour | 10 minutes |
| Head-turn check, face enrolment | user | 3 in 10 minutes, 5 an hour | until it ends, 1 day |
| Forged payment messages | sender | 20 in 5 minutes | 15 minutes; genuine messages are not counted |
| Till of a pharmacy | key | 240 a minute | until the minute ends |
| Assistant | user | 30 an hour, 25 a day | 1 hour, next day |
| Everything else | user | 300 a minute | 1 minute |

Counters of failures are read **before** the secret is compared. Otherwise a blocked person could go on guessing.

The password is sent from the browser straight to Firebase and never to us. We therefore cannot count wrong passwords ourselves; Firebase does, and answers
the same for an unknown address and a wrong password.

## 5. What is in the log

The log of one whole browser run (every role, all pages) was searched for: National IDs, Egyptian mobile numbers, email addresses, tokens, passwords, keys,
and stack traces in answers. Nothing was found. A line holds the request number, method, address without typed values, status, time, number of database reads
and the version of the client.

Answers in production hold a code and the request number, never a stack trace (`middleware/error-handler.ts`).

## 6. Sign-in and sessions

- The portal keeps the token in an `HttpOnly`, `Secure`, `SameSite` cookie. A request from another site to the session route is refused.
- **Signed-in devices** (new): security settings on the website and in the app show browser and system, the first and the last time. We keep no address and no
  place. One device, all others, or all can be ended. From the next request on its tokens are refused, also fresh ones, and it gets no more messages
  (`modules/auth/sign-ins.ts`, tests `sign-ins`).
- Signing out everywhere, suspending an account or changing its role raises the session number of the account; older tokens stop working at once.
- Pages of staff lock after inactivity. Sensitive actions need a proof not older than five minutes.

## 7. Public pages

| Page | Shows | Never shows |
|---|---|---|
| `/verify-rx/…` | whether the signature is genuine, doctor, specialty, date, state | name, number or age of the patient, names of the medicines (only how many) |
| Receipt check | genuine or not, number, amount, date | who paid |
| Emergency card (QR) | blood type, allergies, illnesses, medicines, one contact: what a helper needs | National ID |

The National ID stands on the card inside the patient's own account and on the saved copy of this device. It is **not** in the QR code, because anybody with a
camera can read that. The saved copy is encrypted and erased at sign-out, unless the patient chose to keep the card on this device.

## 8. Database

Firestore refuses every write and every medical read from a browser or phone: `firebase/firestore.rules` ends with a rule that denies everything it does not
name. The four new collections (`vitals`, `lab_reports`, `lab_report_parts`, `sign_ins`) fall under it. Values, notes and files of these are encrypted with
AES-256-GCM and tied to their patient. Files are checked by their first bytes, not by their name, and may have 3 MB.

## 9. Dependencies and scans

`npm audit --omit=dev`: 0 known weaknesses. Dependabot: 0 open. CodeQL: the two alerts of section 2. The finished web and app bundles are searched for secrets
in each build (`scripts/check-bundle-secrets.mjs`).

## 10. Still open

| Risk | Why it stays | What would close it |
|---|---|---|
| The password of the demo accounts is public | Examiners need it | `npm run demo:accounts` after the defence |
| A second factor is optional for staff | Same reason | `STAFF_MFA_REQUIRED=true` |
| A photo could be held in front of the emergency camera | The crew scans an unconscious person, who cannot turn the head | A camera with depth. Today the crew confirms, and each opening is reviewed |
| `'unsafe-inline'` for scripts | Section 3 | A nonce, once offline pages no longer need saved HTML |
| Dictation in a browser uses the speech service of the browser's maker | There is no other free one in Egyptian Arabic. The page says so before the first use | A speech model on our own server |
| No test by an outside company | Cost | Before real patients |
