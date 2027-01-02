# Payments and orders: 30 edge cases and 30 user stories

How money moves in SmartHealth, what happens when something goes wrong, and which test proves it.
Every row names a real test. `npm run test:scripts` fails when a test named here does not exist any more.

[How it works](#1-how-it-works) · [30 edge cases](#2-the-30-edge-cases) · [30 user stories](#3-the-30-user-stories) · [What is not real](#4-what-is-not-real)

---

## 1. How it works

**Three ways to pay**, for a visit and for a pharmacy order:

| Way | What the patient does | Who confirms | Time limit |
|---|---|---|---|
| `INSTAPAY` | Sends the exact amount to the shown address with the number `SH-PAY-…`, then enters the transfer number, with a screenshot if wanted | Doctor, secretary or pharmacy | 30 minutes to send the proof, 30 minutes for the answer |
| `CASH` | Pays at the desk, or the courier on delivery | Whoever takes the money | Until the visit or the delivery |
| `FALLBACK_GATEWAY` | Card, mobile wallet, or a Fawry number | The payment company, by a signed message | 24 hours for Fawry |

**States**

```mermaid
stateDiagram-v2
  [*] --> AWAITING_PROOF: InstaPay
  [*] --> PENDING_AT_DESK: cash
  [*] --> PROCESSING_GATEWAY: card, wallet, Fawry
  AWAITING_PROOF --> AWAITING_VERIFICATION: proof sent
  AWAITING_PROOF --> EXPIRED: 30 minutes
  EXPIRED --> AWAITING_VERIFICATION: late proof
  AWAITING_VERIFICATION --> PENDING_RECONCILIATION: no answer in time
  AWAITING_VERIFICATION --> CONFIRMED: accepted
  PENDING_RECONCILIATION --> CONFIRMED: accepted
  AWAITING_VERIFICATION --> PARTIALLY_PAID: too little
  PARTIALLY_PAID --> CONFIRMED: rest paid
  AWAITING_VERIFICATION --> FAILED: rejected
  FAILED --> AWAITING_VERIFICATION: new proof
  PENDING_AT_DESK --> CONFIRMED: cash taken
  PROCESSING_GATEWAY --> CONFIRMED: signed message
  PROCESSING_GATEWAY --> FAILED: refused
  CONFIRMED --> REFUND_PENDING: cancelled, or too much
  REFUND_PENDING --> REFUNDED: sent back
  CONFIRMED --> DISPUTED: patient objects
```

**Rules that always hold**

- **The server decides the price.** It reads the doctor's fee or the pharmacy's shelf. An amount from the phone is only compared.
- **Every change has an `Idempotency-Key`.** The same key gives the same answer, also after Redis restarts.
- **The ledger only grows.** A correction is a new line. Each line holds the SHA-256 of the line before it, so a changed line is found (`chain_ok: false`).
- **Money is counted in piastres**, as whole numbers.
- **Nobody confirms their own claim.** The receiver confirms; a dispute is not closed by the person who took the money.
- **The receipt** is in both languages, can be printed or saved as PDF, and has a QR code that anybody can check without seeing a name.

**Where the code is**

| Part | File |
|---|---|
| State machine, without database | `backend-api/src/modules/payments/engine.ts` |
| Database, ledger, receipts, clock | `backend-api/src/modules/payments/service.ts` |
| Payment companies behind one interface | `backend-api/src/modules/payments/gateway.ts` |
| Orders and stock | `backend-api/src/modules/commerce/orders.ts` |
| Web pages | `web-admin/components/pay`, `web-admin/components/shop` |
| Phone app | `mobile-app/lib/features/payments`, `mobile-app/lib/features/shop` |

---

## 2. The 30 edge cases

All of them are in one file, [`payment-edge-cases.test.ts`](../backend-api/test/unit/payment-edge-cases.test.ts), and go through the real HTTP routes.
Run them: `npx vitest run test/unit/payment-edge-cases.test.ts` in `backend-api`.

### 1. Double click on “Pay now”

- **What happens:** The patient presses twice, or the phone sends twice.
- **What the system does:** Every change needs an `Idempotency-Key`. A visit or order has one payment document, so a second request returns the first payment. A request without a key is refused with 400.
- **Result:** One payment
- **Test:** `1. a double click on "Pay now" makes one payment`

### 2. InstaPay sent twice by accident

- **What happens:** Two transfers with two different numbers arrive for one visit.
- **What the system does:** The second transfer is accepted as money received. What is above the price becomes credit with that doctor or pharmacy, or goes back to the patient's InstaPay address.
- **Result:** `CONFIRMED`, credit 400
- **Test:** `2. two InstaPay transfers for one visit: the second becomes credit`

### 3. Money left the bank, but nobody has confirmed

- **What happens:** 30 minutes after the transfer number was sent there is no answer.
- **What the system does:** The payment becomes `PENDING_RECONCILIATION`, the slot or the packs stay held, the doctor or pharmacy is reminded, and the patient can open a dispute.
- **Result:** `PENDING_RECONCILIATION`
- **Test:** `3. nobody confirms the transfer in time: reconciliation, the visit stays held, a dispute is possible`

### 4. Fake, unreadable or already used number or picture

- **What happens:** Somebody sends the number of an old transfer.
- **What the system does:** A number can be used once in the whole system: 409 `PAY_REFERENCE_USED`, and the administrator sees a warning. Rejecting needs a written reason, which the patient reads; the patient can send another number.
- **Result:** `FAILED`, then a new proof
- **Test:** `4. a reference that was used before is refused, and a fake one is rejected with a reason`

### 5. Too little money

- **What happens:** The patient sends 250 instead of 400.
- **What the system does:** The receiver writes what really arrived. The rest can be paid by a second transfer or in cash. More than the rest is refused at the desk.
- **Result:** `PARTIALLY_PAID`
- **Test:** `5. too little money: partly paid, the rest in cash or by a second transfer`

### 6. Too much money

- **What happens:** The patient sends 500 instead of 400.
- **What the system does:** The receiver chooses: credit, or refund of the difference.
- **Result:** Refund 100
- **Test:** `6. too much money: the excess goes back or becomes credit`

### 7. The window closed, but the patient had paid

- **What happens:** The 30 minutes are over before the number was sent.
- **What the system does:** `EXPIRED` still takes a proof. It is marked as late, and the receiver decides. If the clinic wants payment in advance and the time was given away, all the money goes back.
- **Result:** `EXPIRED` → `AWAITING_VERIFICATION`
- **Test:** `7. the window closed although the patient had paid: a late proof is still taken`

### 8. Connection lost after “Confirm”

- **What happens:** The server did the work, but the answer never arrived.
- **What the system does:** The same key gives the same answer. The last 30 keys are kept in the payment itself, so this also works after Redis restarts.
- **Result:** Nothing twice
- **Test:** `8. the answer was lost: the same key gives the same answer and changes nothing`

### 9. Paying without internet

- **What happens:** The patient fills the cart in the metro.
- **What the system does:** The cart is kept on the device (encrypted in the app). Nothing is sent without a connection, and when it is back, the price is checked again: 409 `price_changed` with the new total.
- **Result:** No order at an old price
- **Test:** `9. offline: nothing is sent without a key, and a draft priced long ago is checked again`

### 10. The patient cancels after paying

- **What happens:** A plan changes.
- **What the system does:** 12 hours or more before the visit: everything back. 2 to 12 hours: half. Later: nothing. An order can be cancelled until packing starts, with everything back.
- **Result:** `REFUND_PENDING`
- **Test:** `10. the patient cancels after paying: how much goes back depends on the time`

### 11. The doctor has an emergency

- **What happens:** Paid visits exist on a day that becomes free.
- **What the system does:** “Move or refund everybody” sends each patient a message and moves the visits or opens refunds. The money is always complete, whatever the time.
- **Result:** Moved, or `REFUND_PENDING`
- **Test:** `11. the doctor has an emergency: everybody is told and can move or get the money back`

### 12. Visit type changes after payment

- **What happens:** كشف becomes استشارة, or the other way.
- **What the system does:** The price is worked out again by the server. Too much becomes credit or a refund; what is missing is asked for.
- **Result:** Difference only
- **Test:** `12. a visit changes its type after it was paid: the difference is paid or given back`

### 13. A medicine is missing after payment

- **What happens:** The last pack was sold at the counter.
- **What the system does:** The pharmacist offers an equal medicine, which the patient accepts or refuses, or packs a part. The price of the missing part goes back by itself.
- **Result:** Partly dispensed, refund
- **Test:** `13. a medicine is missing after payment: a partial order gives its price back, or an equivalent is used`

### 14. The cart changes while the pharmacist confirms

- **What happens:** Both press at the same moment.
- **What the system does:** Each order has a version number. The older version gets 409 and sees the new order.
- **Result:** 409 `version_conflict`
- **Test:** `14. the cart changes right before the pharmacist confirms: the old version is refused`

### 15. Two patients, one pack

- **What happens:** Both order the last pack.
- **What the system does:** Packs are reserved in the same transaction that makes the order. One gets it, the other gets 409 `ORDER_OUT_OF_STOCK`.
- **Result:** One order
- **Test:** `15. two patients want the last pack: one of them gets it`

### 16. Cash on delivery refused at the door

- **What happens:** The patient does not want the order any more.
- **What the system does:** The packs go back on the shelf and the prescription opens again. After 3 refusals the account must pay first.
- **Result:** `cod_refused`
- **Test:** `16. cash on delivery is refused: packs and prescription go back, and after three times it must be prepaid`

### 17. Nobody opens the door

- **What happens:** The patient does not answer the phone.
- **What the system does:** The order is tried again; the patient sees the next time. After 3 tries the order is closed and the packs go back.
- **Result:** `delivery_failed`
- **Test:** `17. nobody opens the door: another attempt, and after the last one the packs go back`

### 18. Another district

- **What happens:** The patient changes the address.
- **What the system does:** The fee always comes from the district list of the pharmacy. A district that is not on the list cannot be ordered to.
- **Result:** New total, or `area_not_covered`
- **Test:** `18. another district changes the delivery fee before the order is confirmed`

### 19. InstaPay does not work

- **What happens:** The network of the banks is down.
- **What the system does:** The administrator switches InstaPay off in one place. The payment stays, and the patient chooses another way. Booking and cart are kept.
- **Result:** Same payment, other method
- **Test:** `19. InstaPay is down: the same payment goes on through the fallback and the booking stays`

### 20. The card company does not answer

- **What happens:** Unknown whether the money was taken.
- **What the system does:** A second attempt is locked until the company has been asked. The patient can ask at once; a worker asks as well.
- **Result:** 409 `PAY_GATEWAY_UNRESOLVED`
- **Test:** `20. the gateway gives no answer: a second attempt is locked until the company has been asked`

### 21. The card company sends its message twice

- **What happens:** Or sends it late, or somebody else sends it.
- **What the system does:** The signature (HMAC) is checked first. A transaction number counts once.
- **Result:** One ledger line
- **Test:** `21. the company sends its message twice: the money counts once`

### 22. A price changed inside the browser

- **What happens:** Somebody sends 1 EGP.
- **What the system does:** The server never reads a price from the request. It reads the fee of the doctor or the shelf of the pharmacy. The expected total is only compared.
- **Result:** 422 or 409
- **Test:** `22. a price from the phone is never used`

### 23. Prescription expired or cancelled in the cart

- **What happens:** The doctor cancels while the patient shops.
- **What the system does:** The prescription is read again at the quote and at the order.
- **Result:** `rx_expired`, `rx_cancelled`
- **Test:** `23. the prescription ran out or was cancelled while it was in the cart`

### 24. Dispensed at pharmacy A, ordered at pharmacy B

- **What happens:** A second use of one prescription.
- **What the system does:** What is left is counted from the dispensing records of the signed prescription, for all pharmacies together.
- **Result:** `rx_dispensed`
- **Test:** `24. a prescription that pharmacy A has dispensed cannot be ordered at pharmacy B`

### 25. Cash entered by mistake

- **What happens:** The secretary presses the wrong patient.
- **What the system does:** Nothing is deleted. A void or a correction with a reason adds a new line; the old one stays. Both are in the audit log.
- **Result:** `VOID` line
- **Test:** `25. cash was entered by mistake: a void with a reason, and both lines stay in the ledger`

### 26. The shift ends in the middle of a check

- **What happens:** A transfer waits while the employee goes home.
- **What the system does:** At clock-out the open checks go back to the list, and the next shift reads the handover note.
- **Result:** Claimed by the next person
- **Test:** `26. the shift ends while a transfer is being checked: it goes back to the queue with the handover note`

### 27. Refund, but no address saved

- **What happens:** The patient has no InstaPay address in the profile.
- **What the system does:** The patient chooses: address, credit, or cash at the place. With an address in the profile nobody has to ask.
- **Result:** `needs_destination`
- **Test:** `27. a refund without a saved address: the patient is asked, or takes credit`

### 28. Booking in the app and walk-in at the desk

- **What happens:** Both want 13:00.
- **What the system does:** Both use the same slot document, so the second gets 409.
- **Result:** One visit
- **Test:** `28. a booking in the app and a walk-in at the desk want the same time: one of them gets it`

### 29. The database has no free reads left

- **What happens:** The daily limit of the free plan is used up.
- **What the system does:** Each receipt is also kept as a copy in Redis for 90 days. The receipt opens from there and says so. The QR check uses the same copy.
- **Result:** `from_snapshot: true`
- **Test:** `29. the database has no reads left: the receipt comes from the saved copy and is refreshed later`

### 30. Dispute

- **What happens:** “The box was open”, “I was charged twice”.
- **What the system does:** A ticket that the receiver and the administrator see, with the whole history. The employee who took the money cannot close it. The end needs a written decision: keep, or give back an amount.
- **Result:** `DISPUTED` → closed
- **Test:** `30. a dispute is seen by the pharmacy and the administrator and ends with a written decision`

---

## 3. The 30 user stories

Web addresses start with `/ar` or `/en`. “App” is the Flutter app and the patient site.

### Patients (10)

**1. As a patient, I want to pay a doctor with InstaPay, so that my place is certain before I leave home.**

- Where: `/patient/payments/new`, `/patient/payments/:id` · app `/p/pay`
- Accepted when: address, exact amount and the number `SH-PAY-…` can be copied
- Accepted when: a clock shows how long the place is held
- Accepted when: after the doctor's team confirms, the receipt opens
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `visit: InstaPay, wrong then right proof, receipt, refund`
- Test: `mobile-app/test/payments_orders_test.dart` → `InstaPay: address, amount and reference, then the proof`

**2. As a patient, I want to order my prescription and pay the courier, so that I do not need a card.**

- Where: `/patient/pharmacies/:id` · app `/p/pharmacies/:id`
- Accepted when: the cart is filled from my active prescriptions
- Accepted when: the total shows medicines and delivery apart
- Accepted when: the payment says “pay in cash” until the courier takes it
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `order: cart, cash on delivery, check, pack, courier, delivered`

**3. As a patient, I want to change how many packs I take, so that I do not buy what I still have at home.**

- Where: `/patient/pharmacies/:id`
- Accepted when: less is always possible
- Accepted when: more than prescribed is marked “needs the pharmacist's approval”
- Accepted when: the total changes at once
- Test: `mobile-app/test/payments_orders_test.dart` → `a prescription becomes an order; more than prescribed is marked`
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `goes from placed to delivered, and the pharmacist answers for what is above the prescription`

**4. As a patient, I want to add something without a prescription, so that I order once.**

- Where: `/patient/pharmacies/:id`
- Accepted when: the search shows only what this pharmacy sells without a prescription
- Accepted when: a medicine that needs one cannot be added by search
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `fills the cart from the active prescription and finds pharmacies that have it`
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `order: cart, cash on delivery, check, pack, courier, delivered`

**5. As a patient, I want to pay another way when InstaPay fails, so that I do not lose my booking.**

- Where: `/patient/payments/:id`
- Accepted when: “Pay another way” keeps the same payment and number
- Accepted when: an unclear card payment must be asked about first
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `online payment: unclear answer, decline, switch to cash`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `19. InstaPay is down: the same payment goes on through the fallback and the booking stays`

**6. As a patient, I want to see and print my receipts, so that I can prove what I paid.**

- Where: `/patient/payments/:id`, `/print/receipts/:id` · app `/p/receipt/:id`
- Accepted when: Arabic and English
- Accepted when: the QR code opens a page that says genuine or not, without my name
- Accepted when: it opens from the saved copy when the database is unavailable
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `visit: InstaPay, wrong then right proof, receipt, refund`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `29. the database has no reads left: the receipt comes from the saved copy and is refreshed later`

**7. As a patient, I want to get my money back when the doctor cancels, so that I am not punished for it.**

- Where: `/patient/payments/:id`
- Accepted when: everything comes back, whatever the time
- Accepted when: I choose address, credit or cash
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `11. the doctor has an emergency: everybody is told and can move or get the money back`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `27. a refund without a saved address: the patient is asked, or takes credit`

**8. As a patient, I want to follow my order, so that I know when to be at home.**

- Where: `/patient/orders/:id` · app `/p/orders/:id`
- Accepted when: Placed → Pharmacist verified → Preparing → Out for delivery → Delivered, each with its time
- Accepted when: I can call the courier and the pharmacy
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `order: cart, cash on delivery, check, pack, courier, delivered`

**9. As a patient, I want to pay the rest after a transfer that was too small, so that one mistake does not cancel the visit.**

- Where: `/patient/payments/:id`
- Accepted when: the page shows paid and left
- Accepted when: a second transfer or cash closes it
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `5. too little money: partly paid, the rest in cash or by a second transfer`

**10. As a patient, I want to open a dispute about an order, so that somebody has to answer me.**

- Where: `/patient/payments/:id`
- Accepted when: I choose what it is about and write a reason
- Accepted when: I read the decision on the same page
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `30. a dispute is seen by the pharmacy and the administrator and ends with a written decision`

### Doctors and secretaries (8)

**11. As a doctor or secretary, I want to set my prices and my InstaPay address, so that patients pay the right amount to the right place.**

- Where: `/doctor/clinic/settings`
- Accepted when: price for كشف and استشارة, minutes for each, days in which a follow-up is possible
- Accepted when: a doctor without an address is not offered InstaPay
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `a follow-up is cheaper, and only for somebody who was here lately`

**12. As a doctor or secretary, I want to check InstaPay transfers, so that nobody comes in with an invented number.**

- Where: `/desk/payments`
- Accepted when: accept with the amount that arrived, or reject with a reason
- Accepted when: a used number is stopped before I see it
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `visit: InstaPay, wrong then right proof, receipt, refund`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `4. a reference that was used before is refused, and a fake one is rejected with a reason`

**13. As a doctor or secretary, I want to take cash at the desk, so that the patient gets a receipt at once.**

- Where: `/desk/payments`
- Accepted when: the amount cannot be more than what is left
- Accepted when: the receipt is made immediately
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `desk: walk-in, representative, cash, call next, finish`

**14. As a doctor or secretary, I want to close a day and move or refund everybody, so that I can have an emergency.**

- Where: `/doctor/clinic/leaves`, `/desk/leaves`
- Accepted when: full day, half day or emergency; the closed time cannot be booked
- Accepted when: one button: everybody is moved or gets the money back, with a message
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `11. the doctor has an emergency: everybody is told and can move or get the money back`
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `a half-day leave blocks only its half, and reopening gives the time back`
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `doctor: own medicines list, days off, and no desk for a doctor`

**15. As a doctor or secretary, I want to see the takings of a day or a shift, so that the drawer is right in the evening.**

- Where: `/desk/payments`, `/doctor/payments`
- Accepted when: sums by way of paying and by person
- Accepted when: a mistake is corrected by a new line, never erased
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `shows the daily takings by method and by person`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `25. cash was entered by mistake: a void with a reason, and both lines stay in the ledger`

**16. As a doctor or secretary, I want to put an urgent patient first and take the money later, so that the sick do not wait for a form.**

- Where: `/desk`, `/doctor/clinic/queue`
- Accepted when: a reason is required and logged
- Accepted when: everybody else sees the new waiting time
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `runs the day: arrival, next patient, urgent case, order by hand, and the patient sees the waiting time`
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `desk: walk-in, representative, cash, call next, finish`

**17. As a doctor or secretary, I want to write down a medical representative without a fee, so that they wait, but do not pay.**

- Where: `/desk`
- Accepted when: company and product are optional, the price is 0
- Accepted when: one representative after every N patients
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `spaces representatives, puts urgent people first and adds up the minutes of each visit type`
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `desk: walk-in, representative, cash, call next, finish`

**18. As a doctor or secretary, I want to see what the clinic earned, so that I can plan.**

- Where: `/doctor/payments`, `/doctor`
- Accepted when: InstaPay, cash and online apart, refunds taken off
- Accepted when: a secretary without the payments right does not see it
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `shows the daily takings by method and by person`
- Test: `backend-api/test/unit/clinic-ecosystem.test.ts` → `the doctor makes, limits and switches off an account of a secretary`

### Pharmacy manager and staff (8)

**19. As a pharmacist, I want to set delivery fees by district and the InstaPay address, so that the fee is right without a phone call.**

- Where: `/pharmacy/settings`
- Accepted when: fee and minutes for each district
- Accepted when: a district that is not listed cannot be ordered to
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `18. another district changes the delivery fee before the order is confirmed`

**20. As a pharmacist, I want to review an order with a prescription, so that nothing leaves that should not.**

- Where: `/pharmacy/orders`
- Accepted when: what is above the prescription must be approved one by one
- Accepted when: controlled medicines cannot go above the limit
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `goes from placed to delivered, and the pharmacist answers for what is above the prescription`
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `order: cart, cash on delivery, check, pack, courier, delivered`

**21. As a pharmacist, I want to have the doctor's signature checked before packing, so that a changed prescription is never packed.**

- Where: `/pharmacy/orders`
- Accepted when: the Ed25519 signature is checked again at the order
- Accepted when: a changed text stops the order and is logged
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `refuses a prescription whose text was changed after the doctor signed it`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `24. a prescription that pharmacy A has dispensed cannot be ordered at pharmacy B`

**22. As a pharmacist, I want to offer an equal medicine, so that the patient is not sent away.**

- Where: `/pharmacy/orders`
- Accepted when: only same ingredient, strength and form
- Accepted when: the patient says yes or no in the app
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `13. a medicine is missing after payment: a partial order gives its price back, or an equivalent is used`
- Test: `mobile-app/test/payments_orders_test.dart` → `an order is changed with its version, and a substitute is answered`

**23. As a pharmacist, I want to pack a part and give the rest of the money back, so that the patient gets what is there today.**

- Where: `/pharmacy/orders`
- Accepted when: the price of the missing part is refunded by itself
- Accepted when: the prescription keeps the rest open
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `13. a medicine is missing after payment: a partial order gives its price back, or an equivalent is used`

**24. As a pharmacist, I want to confirm the cash of the courier, so that the order and the money close together.**

- Where: `/pharmacy/orders`
- Accepted when: “Delivered” for cash also books the payment
- Accepted when: refused at the door: packs go back
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `order: cart, cash on delivery, check, pack, courier, delivered`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `16. cash on delivery is refused: packs and prescription go back, and after three times it must be prepaid`

**25. As a pharmacist, I want to hand over the shift with the drawer, so that a difference is found the same day.**

- Where: `/pharmacy/shifts`
- Accepted when: expected cash comes from the ledger, I only type what I counted
- Accepted when: the next person reads my note and the open checks
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `pharmacy: shift with a difference, and a till key that works and is revoked`
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `closes a shift with the cash that the ledger knows, and shows the difference`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `26. the shift ends while a transfer is being checked: it goes back to the queue with the handover note`

**26. As a pharmacist, I want to connect the till we already have, so that I do not type everything twice.**

- Where: `/pharmacy/pos`
- Accepted when: I choose what the till may see; purchase prices and margins never leave
- Accepted when: a key can be revoked and stops at once
- Accepted when: a test message shows whether it works
- Test: `web-admin/e2e/payments-and-orders.spec.ts` → `pharmacy: shift with a difference, and a till key that works and is revoked`
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `gives only what the key and the switches allow, and nothing after the key is revoked`
- Test: `backend-api/test/unit/pharmacy-ecosystem.test.ts` → `sends signed messages and tries again when the till does not answer`

### Administration and compliance (4)

**27. As an administrator, I want to check the ledger and the disputes, so that money questions have an answer.**

- Where: `/admin/finance`
- Accepted when: each ledger line carries the hash of the line before it
- Accepted when: a broken chain is shown
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `30. a dispute is seen by the pharmacy and the administrator and ends with a written decision`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `25. cash was entered by mistake: a void with a reason, and both lines stay in the ledger`

**28. As an administrator, I want to see how often the fallback is used, so that I know when InstaPay is weak.**

- Where: `/admin/finance`
- Accepted when: share of each way, failed and unclear payments
- Accepted when: one switch turns InstaPay off for everybody
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `19. InstaPay is down: the same payment goes on through the fallback and the booking stays`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `20. the gateway gives no answer: a second attempt is locked until the company has been asked`

**29. As an administrator, I want to find doubled or suspicious numbers, so that fraud is seen early.**

- Where: `/admin/finance`
- Accepted when: the second use of a number or picture makes a warning
- Accepted when: after 3 refused deliveries the account must pay first
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `4. a reference that was used before is refused, and a fake one is rejected with a reason`
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `16. cash on delivery is refused: packs and prescription go back, and after three times it must be prepaid`

**30. As an administrator, I want to export the finance records, so that the auditor can work.**

- Where: `/admin/finance`
- Accepted when: CSV with number, time, way, amount and status
- Accepted when: no names of patients, no medicines, no diagnoses
- Test: `backend-api/test/unit/payment-edge-cases.test.ts` → `the administrator sees the figures and exports the ledger without names or medicines`

---

## 4. What is not real

- **InstaPay has no public interface** that tells a program about a transfer. That is why a person confirms it. The system helps: exact amount, own number, used numbers refused.
- **The payment company is a test company** (`PAYMENT_GATEWAY=sandbox`) until somebody sets keys. Pages that use it say “test”. Paymob is complete behind the same interface: payment page,
  signed messages, way back (`/payment/callback`), question about a lost message, refunds. The keys to paste are in [`info.md`](../info.md), section 4. It has not been run with a real merchant account.
  Its rules were read closely for 1.5.0: only fields covered by the HMAC are used, because our order number beside them (`merchant_order_id`) is **not** signed. Tests: `paymob.test.ts`.
- **Refunds to InstaPay are sent by a person**, who then enters the number of the transfer. Credit is given by the system at once.
- All names, addresses and amounts of the demo are invented.
