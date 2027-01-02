# Part V: Clinic Desk, Payments, Pharmacy Orders and Daily Health

The first release answered the question "is this prescription genuine?". Around it, daily life in a clinic asks more: who is next, who has paid, is a second visit free, where do I get the medicine, what was my blood pressure last week. Versions 1.4.0 and 1.5.0 added these parts. They follow the same rule as the rest: the service decides, and each rule has a test.

## 3.21 The Clinic Desk

### 3.21.1 Secretary

In an Egyptian clinic the secretary books, calls and takes the money. The role is a role of its own with five permissions, and none of them opens a medical record. It would have been easier to give a doctor's account with fewer buttons; then a single forgotten check would show a diagnosis. A doctor adds a secretary, chooses the rights (queue, days off, payments), and can switch them off. The service reads these rights at each request, so switching off works at once.

![usecase-secretary](diagrams/usecase-secretary.png){h=3.0} Use cases of the secretary

![usecase-pharmacy-team](diagrams/usecase-pharmacy-team.png){h=3.0} Use cases of the pharmacy manager and the staff

### 3.21.2 The queue

{fig:desk-queue-desktop} shows the day of a clinic. The doctor chooses between two orders: first come, first served, or by booked time. An urgent person goes first; the secretary must write a reason, which is stored. A representative of a medicine company is let in after every few patients. The expected time of each person is computed from the length of each kind of visit and from the visit that is running, and the patient sees it on the phone. A patient without an account can be added; the name is encrypted.

![desk-queue-desktop](screenshots/desk-queue-desktop.png){h=2.35} Secretary: queue of the day

**Days off.** When a doctor is away, every patient of that time is told once and chooses a new day or the money back. An emergency closure can begin at any hour of the running day.

### 3.21.3 The follow-up rule

In Egypt a follow-up visit (استشارة) costs little or nothing, but only after an examination (كشف) with the same doctor, and only for some days. Without a check, the cheap visit is booked by people who never had the expensive one.

[[table: follow-up | 3.2,3.2]] When a follow-up visit can be booked
| Situation | Answer of the service |
|---|---|
| A completed examination with this doctor, within the doctor's days | Allowed, with the last day shown |
| No examination, or only with another doctor | Refused; an examination is offered with one press |
| The examination was booked, cancelled or missed, but not completed | Refused |
| One day after the last day | Refused |
| The follow-up was used already | Refused; a cancelled one gives the right back |
| The doctor changes 14 days to 7 | Counts from that moment |
| The doctor or secretary gives a follow-up at the desk | Allowed, and marked as given by the clinic |

The doctor sets between 3 and 30 days (14 at the start) and how many follow-ups belong to one examination. The rule is checked before the time is reserved and again inside the transaction, so two fast requests cannot use one right twice. {fig:web-follow-up-desktop} shows what the patient sees.

![web-follow-up-desktop](screenshots/web-follow-up-desktop.png){h=2.35} Patient: the follow-up visit and its last day

![erd-clinic](diagrams/erd-clinic.png){h=2.4} Data model: clinic, team and queue

## 3.22 Payments

### 3.22.1 Three ways to pay

[[table: pay-ways | 1.2,2.9,1.5,1.0]] Ways to pay
| Way | What the patient does | Who confirms | Time |
|---|---|---|---|
| InstaPay | Sends the exact amount to the shown address, then enters the transfer number and, if wanted, a screenshot | Secretary, doctor or pharmacy | 30 minutes |
| Cash | Pays at the desk or to the courier | Who takes the money | - |
| Card, wallet, Fawry | Pays on the page of the payment company | The company, by a signed message | 24 hours for Fawry |

InstaPay offers no interface that would tell a program about a transfer. A person therefore confirms it, and the system helps: each payment has its own number, the amount is exact, and a transfer number or a screenshot works once in the whole system.

### 3.22.2 One state machine

All rules of a payment are in one file without a database (`payments/engine.ts`). A function receives a payment and an event and returns the changed payment together with the lines for the ledger. The service saves both in one transaction. Because nothing else is needed, every special case can be tested in a millisecond. {fig:state-payment} shows the states.

![state-payment](diagrams/state-payment.png){h=4.0} States of a payment

- **The service sets the price.** An amount that a browser sends is only compared.
- **Money is a whole number of piastres.** Fractions in binary form cannot hold 0.1 exactly.
- **The ledger only grows.** A correction is a new line, and each line holds the SHA-256 of the line before it.
- **Every change carries a key.** The same key gives the same answer, so a double press pays once.
- **Nobody confirms the own claim.** A dispute is decided by the doctor, the pharmacy or an administrator, not by the secretary who refused the money.

![erd-payments](diagrams/erd-payments.png){h=3.6} Data model: payments and ledger

### 3.22.3 The payment company

Card payments use the interface of Paymob, which serves Egyptian cards and wallets without a monthly fee [24]. Card numbers never reach our service: the patient types them on the page of the company. {fig:sequence-payment} shows that the result arrives on two ways. Only the message from server to server counts. It carries an HMAC-SHA512 over twenty fields; the service computes the same value, compares it in constant time, and then compares the amount and the order number as well. The way back of the browser only tells the patient what the service knows.

![sequence-payment](diagrams/sequence-payment.png) Sequence diagram: payment by card

Reading the rules of the company closely changed our first version in six places. The most important one: the message contains an order number that is **not** covered by the signature. An attacker could have joined a genuine message for five pounds with the number of another order. Now only signed fields are used.

With the setting `PAYMENT_GATEWAY` the owner chooses a built-in test company, Paymob, or none. If a key is missing, online payment is off and the administrator sees the name of the missing setting; the system never falls back to the test company silently. **Paymob was not run with a real merchant account**, because that needs a contract. The interface was tested with messages built by the rules in the company's documents.

### 3.22.4 Thirty special cases

The team collected thirty cases in which money goes wrong, each with the behaviour and an automated test. {tab:edge-payments} gives them in short form.

[[auto: edge-payments | 0.4,2.5,3.6]] Special cases of payment

A receipt is printed in both languages. Its QR code leads to a public page that says whether the receipt is genuine, and for how much, without naming the payer.

[[phones: pay-instapay-mobile, checkout-mobile, order-mobile, receipt-mobile]] Patient on a phone: InstaPay, checkout, order and receipt

![desk-payments-desktop](screenshots/desk-payments-desktop.png){h=2.35} Secretary: transfers that wait for an answer

## 3.23 Pharmacy Orders and the Link to a Till

### 3.23.1 From the prescription to the door

A patient opens a prescription and presses "order". The cart takes the medicines and quantities that are still open. Medicines without prescription can be added; a prescription medicine cannot. Before packing, the pharmacist's page checks the signature of the doctor again. {fig:state-order} shows the steps, which the patient follows live.

![state-order](diagrams/state-order.png){h=3.3} States of an order

**Stock.** A pack that somebody has ordered is reserved in the same transaction as the order, so two patients never buy one pack. Packs with the nearest date leave first, and expired packs cannot be sold. **Delivery** uses the 27 governorates and 367 districts; the pharmacy sets a fee for each district. **Shifts** compare the cash in the drawer with the ledger and ask for a reason when they differ.

![erd-commerce](diagrams/erd-commerce.png){h=3.4} Data model: stock, orders and shifts

![pharmacy-orders-desktop](screenshots/pharmacy-orders-desktop.png){h=2.35} Pharmacy team: orders

### 3.23.2 An outside till

Many pharmacies own a program for their till and will not give it up. The system therefore offers an interface for it. The manager makes a key, which is shown once and stored as a hash, and chooses four rights: stock, prices, orders and dispensing. Messages to the till are signed and repeated after a failure. An address inside our own network is refused, because a typed address could otherwise be used to reach it. A till never receives a name, telephone number, address or diagnosis, and it can never replace the check by a pharmacist.

## 3.24 Measurements and Laboratory Reports

The patient, or a doctor with access, records blood pressure, sugar, pulse, oxygen and weight ({fig:web-health-desktop}). Impossible values are refused. Each value is placed against the usual limits for adults, with the meal time for sugar: 126 mg/dL fasting, 200 otherwise. The answer is one of "within the usual limits", "ask a doctor" or "call now"; it never names an illness. For children there is no answer, because their limits change with age.

![web-health-desktop](screenshots/web-health-desktop.png){h=2.35} Patient: measurements with chart

A laboratory report is a photo or PDF of up to 3 MB. The service checks the first bytes of the file and not its name, encrypts it and stores it in parts. On request, and only after consent, a model reads the file and explains it in simple words. A photo cannot be cleaned of names by a program with certainty, so the page asks the patient to cover the name and National ID before sending. The explanation ends with the advice to show the report to a doctor.

![erd-record](diagrams/erd-record.png){h=2.6} Data model: measurements, reports and signed-in devices

## 3.25 The Emergency Card and the Call to 123

The card had a fault that no test had found: it did not open. On the portal, the button led to the offline page with another section open; in the application, signing out erased the card that the sign-in page offered. The cause in both cases was that the card was saved only when certain pages had been visited.

Now it is saved after every sign-in and after every change of an allergy or medicine, encrypted on the device. Its page is part of the offline copy of the site, draws from the saved data at once and asks the service afterwards. The QR code contains the summary itself, so that a helper can read it with any phone when nobody has a connection. The National ID is printed on the card of the patient and is left out of the code.

**Calling.** A link of the form `tel:123` opens the dialler on a phone. On a computer nothing seemed to happen. The button now opens a bar as well, with the number in large digits, a button to copy it, and the emergency contact. In the application the system's dialler opens; if the device cannot call, the number is shown.

[[phones: web-emergency-card-mobile, app-offline-card-mobile, web-offline-assistant-mobile, web-follow-up-mobile]] Phone: emergency card in the portal and the application, assistant without internet, follow-up visit

## 3.26 Proof and Openness

**A page for everybody.** The printed prescription ({fig:web-rx-print-desktop}) carries a QR code that leads to `/verify-rx`. Whoever scans it, an examiner for example, sees whether the signature is genuine, who signed, when, and whether the medicine was dispensed ({fig:web-verify-rx-desktop}). The page shows no patient and no medicine. Its address contains a code made with a secret key, so that nobody can try numbers.

![web-rx-print-desktop](screenshots/web-rx-print-desktop.png){h=2.35} Printed prescription in two languages

![web-verify-rx-desktop](screenshots/web-verify-rx-desktop.png){h=2.35} Public check of a prescription

**Who viewed my record.** The patient sees name, role, facility, time and reason of each opening, and can end the access with one press. An emergency opening is announced by a push message at once.

**Signed-in devices.** The security page lists each device with browser, system and time. One of them, all others, or all can be signed out; from the next request on their tokens are refused.

## 3.27 Voice, Role Icons and Help

**Voice.** Older patients and people who read little can speak to the assistant in Egyptian Arabic and have the answer read aloud. The browser or the phone turns speech into text. In some browsers the sound goes to the maker of the browser; the page says so before the first use. The recognised text appears in the field and is sent only when the patient presses "send". The rules for danger signs read it like a typed text.

**Role icons.** A staff member often has several portals open. The icon in the browser tab, the title, the logo and the name of an installed site follow the role, and go back to the general emblem after sign-out. On Android the icon on the home screen can follow the role too, if the user switches this on.

**Help.** Every page has a guide with steps, a picture, a film and a voice. Settings for age, sight, colours, movement and sound follow the account. Without internet, the assistant with its danger rules, the medicines of the day and the card still work.

## 3.28 Messages on Three Channels

Section 3.16 described the message queue. Version 1.5.0 puts three channels behind it ({tab:channels}). A device is linked through exactly one of them, so nobody receives a message twice. At sign-out the link is removed.

[[table: channels | 1.3,2.6,2.5]] Channels for push messages
| Channel | Used when | Remark |
|---|---|---|
| OneSignal | Its two keys are set | Free service for browser and phone [25]. Its worker lives under its own path and leaves the offline copy of the site alone |
| Web Push with own keys (VAPID) | Two own keys are set, in browsers | Open standard [26], no company between |
| Firebase Cloud Messaging | Otherwise, and as a second way for phones | As in version 1.0 |

The administrator sees for each message whether it was accepted, by which channel, and why one failed. OneSignal was built and tested with a replacement for its server; **no real account was connected**, since only the owner can create one.
