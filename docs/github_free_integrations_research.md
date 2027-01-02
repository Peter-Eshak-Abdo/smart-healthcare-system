# Free building blocks: what was compared, and what is used

Written for release 1.5.0, 2 January 2027. Found with `gh search repos`, `gh search code` and the companies' own documentation. Stars are those of that day. "None" under licence means the author gives no permission to copy, so that code was not used.

## 1. In one table

| Need | Chosen | Licence | Why |
|---|---|---|---|
| Card and wallet payment in Egypt | Paymob, Unified Intention API, called directly with `fetch` | No library | Both in one contract and a real test mode. Its official example is MIT; the unofficial SDKs have no licence or are for another language |
| InstaPay | The payee's own `https://ipn.eg/…` link and QR, with a proof the clinic checks | No library | InstaPay has no public merchant API, and Paymob does not offer it |
| Push messages through a company | OneSignal REST API, Web SDK v16, `onesignal_flutter` 5.9.1 | Modified MIT (SDKs) | Free plan, delivery numbers, works next to our offline worker |
| Push messages without any company | `web-push` 4.0.0 with our own VAPID keys | MPL-2.0 | The standard library for the job. MPL asks only for changes to its own files to be published; we change none |
| Push messages by default | Firebase Cloud Messaging | Apache-2.0 / BSD-3 | Was already there and stays the last fallback |
| QR codes | `qrcode` | MIT | Was already there; draws offline |
| Security headers | `helmet` on the API, own lists on the two sites | MIT | Was already there |
| Limits on requests | `express-rate-limit` with our Redis counter | MIT | Was already there |

## 2. Payments

| Project | Stars | Licence | Result |
|---|---|---|---|
| PaymobAccept/Paymob-AI-Integration-Skill | 41 | MIT | **Used as the reference**: written by Paymob, describes the intention call and the signature |
| Nafezly/payments | 497 | MIT | PHP: 20 companies behind one interface. The idea of one interface for all companies is in `gateway.ts` |
| xshaheen/xdot-paymob | 34 | Apache-2.0 | .NET: useful list of fields that can be empty in a message |
| WalidTawfik1/Paymob_Integration_DotNet | 24 | MIT | .NET |
| Abanoub321/paymob-nodejs-integration | 56 | None | Old three-step API; not used |
| muhammedattif/Paymob-Solutions | 35 | None | Python; not used |
| KareemAdelAwwad/kashier-sdk | 6 | MIT | TypeScript. Kashier would be the second choice: same interface, another adapter |
| nadyshalaby/Woocommerce-Fawry, eng-ahmedtaher/Fawry-Payment-Class | 21, 11 | None | Not used |

Egypt is not among the countries where Stripe opens accounts, so it was not looked at further.

**What reading Paymob's own pages changed here**

1. Only part of a message is signed. `merchant_order_id` is not, so a genuine message could have been pointed at another payment. We now go by the order number, which is signed.
2. A refund or a cancelled hold arrives at the same address as a payment. Those are now ignored instead of counted.
3. Wallets can be refunded but not voided; kiosk payments can do neither.
4. The question "what became of this payment?" needs a different key (`PAYMOB_API_KEY`) from the payment itself.

Sources: [create an intention](https://developers.paymob.com/paymob-docs/developers/intention-apis/create-intention), [signature of a message](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac-transaction-callback), [PaymobAccept/Paymob-AI-Integration-Skill](https://github.com/PaymobAccept/Paymob-AI-Integration-Skill).

## 3. Push messages

| Way | Cost | For | Against |
|---|---|---|---|
| OneSignal | Free plan | Dashboard, delivery numbers, one API for web and phone | One more company sees that a message was sent; ad blockers stop its script |
| `web-push` (3,595 stars) | Free | Nothing in between except the browser maker; no script from outside | Browsers only |
| FCM | Free | Was there, web and phone | No delivery numbers for one message |

All three are built in. A device belongs to **one** of them, so nobody gets a message twice:

1. The server says which keys it has (`GET /v1/notifications/push-config`, public numbers only).
2. The device links itself through OneSignal, else through our own web push, else through Firebase. A blocked script simply moves it to the next.
3. If OneSignal does not answer while sending, the phone is reached through Firebase, whose address was saved along with it.

OneSignal's worker is the file `public/push/onesignal/OneSignalSDKWorker.js` with its own scope, `/push/onesignal/`. The offline worker `/sw.js` keeps the scope `/`, so working without internet does not change. OneSignal knows a person only by a code that means nothing outside this system, and the text never holds a name, a medicine or a diagnosis.

The patient site on Firebase Hosting stays with Firebase messages: one OneSignal app serves one web address, and that is the portal on Vercel. The Android app uses OneSignal.

Sources: [OneSignal service worker](https://documentation.onesignal.com/docs/en/onesignal-service-worker), [Web SDK](https://documentation.onesignal.com/docs/en/web-sdk-reference), [send a message](https://documentation.onesignal.com/reference/push-notification), [web-push](https://github.com/web-push-libs/web-push).

## 4. Emergency card and health QR codes

| Project | Stars | Licence | Result |
|---|---|---|---|
| vintasoftware/kill-the-clipboard | 28 | MIT | SMART Health Cards and Links in TypeScript |
| smart-on-fhir/health-cards-dev-tools | 80 | MIT | Checks such cards |
| dvci/health_cards | 19 | Apache-2.0 | Ruby |
| HL7/fhir-ips | 23 | None given | The International Patient Summary itself |

A SMART Health Card puts the whole record in the code, readable by any app that scans it, and a crew needs a special reader to check it. So our card keeps its two codes: a signed link for crews with internet, and plain text with blood type, allergies and a contact for a phone without internet. An export as a FHIR patient summary is a good next step and needs no new library.

## 5. Security middleware

`helmet` (10,755 stars) and `express-rate-limit` (3,323) are in use already. `express-slow-down` (303, MIT) and `rate-limit-redis` (218, MIT) were read: our own counter already works over Redis and also locks an account, which neither does.
