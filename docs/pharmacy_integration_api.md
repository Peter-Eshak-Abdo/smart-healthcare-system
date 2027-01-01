# Connecting a pharmacy's own till (POS / ERP)

A pharmacy can use SmartHealth in two ways:

| | Mode 1: everything in SmartHealth | Mode 2: with the till it already has |
|---|---|---|
| Stock | Typed in, or loaded from Excel or CSV | Sent by the till |
| Online orders | Page `/pharmacy/orders` | The same page, and the till gets each order |
| Accounts, suppliers, margins | Stay in the pharmacy | **Stay in the till. SmartHealth never asks for them and never sends them.** |
| To do | Nothing | The steps below, about ten minutes |

Both modes can run together. The machine-readable version of this page is the tag `Till connection` in
[`smarthealth.v1.yaml`](../packages/contracts/openapi/smarthealth.v1.yaml).

[Set-up](#1-set-up) · [Rights](#2-rights) · [Calls](#3-calls) · [Messages to the till](#4-messages-to-the-till) · [Errors and limits](#5-errors-and-limits) · [Testing](#6-testing) · [Security](#7-security)

---

## 1. Set-up

The pharmacy manager opens **`/pharmacy/pos`** in the web portal.

1. Switch the connection on and choose what the till may see.
2. Make a key. It is shown **once**. Only a hash of it is stored.
3. Optional: enter an address that starts with `https://` and make a secret for signed messages.
4. Press **test the key**, then **send a test message**.

Base address:

```
https://smart-healthcare-system-huyh.onrender.com/api/integrations/pharmacy/v1
```

Every call carries the key in one of two headers:

```
Authorization: Bearer shpos_…
X-Api-Key: shpos_…
```

---

## 2. Rights

A right counts only when **both** the key and the pharmacy's switch have it. Switching one off on the page works at once, for all keys.

| Right | Opens |
|---|---|
| `READ_STOCK_AVAILABILITY` | Available packs, and sending stock |
| `READ_PRICES` | Selling prices |
| `SYNC_ONLINE_ORDERS` | Open orders, “preparing” and “ready”, messages about orders and payments |
| `SYNC_RX_DISPENSE` | What was dispensed for prescriptions, messages about it |

**Never sent, whatever the rights:** purchase prices, margins, supplier invoices, takings of a shift, and the patient's name, telephone number, address, diagnosis or other medicines.

---

## 3. Calls

| Call | Right | What it does |
|---|---|---|
| `GET /status` | any | Is the key good, and what may it do |
| `GET /stock?updated_since&limit` | stock or prices | Packs and prices. What the key may not see is `null` |
| `POST /stock` | stock | Sets the packs of up to 500 medicines |
| `GET /orders?status&limit` | orders | Open online orders |
| `POST /orders/{id}/status` | orders | `preparing` or `ready_for_pickup` |
| `GET /dispenses` | dispense | The last 50 dispensed prescriptions |

### Is the key good?

```bash
curl -H "X-Api-Key: $KEY" "$BASE/status"
```
```json
{ "pharmacy_id": "fac-cairo-pharm-01", "name": "…", "scopes": ["READ_STOCK_AVAILABILITY"], "server_time": "2027-01-01T18:00:00.000Z" }
```

### Send stock

```bash
curl -X POST "$BASE/stock" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{
  "items": [
    { "drug_id": "drug-aspirin-81", "quantity": 40, "price_egp": 81, "batch": "B12", "expires": "2028-03-31" }
  ]
}'
```
```json
{ "updated": 1, "rejected": [] }
```

- `quantity` is the whole number of packs on the shelf, not a difference. Sending the same list twice is harmless.
- Packs that are promised to open orders stay promised.
- Without `expires` the packs count as good for one year.
- A medicine that SmartHealth does not know comes back in `rejected` with its line; the others are saved.
- `drug_id` is the number in the medicine list. `GET /stock` returns it for everything the pharmacy has.

### Read orders and report progress

```bash
curl -H "X-Api-Key: $KEY" "$BASE/orders?status=pharmacist_verified"
curl -X POST "$BASE/orders/$ORDER/status" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{ "status": "preparing" }'
```
```json
{
  "id": "…", "number": "SH-ORD-800985", "status": "preparing", "fulfilment": "pickup",
  "items": [{ "drug_id": "drug-aspirin-81", "name": "Jusprin 81mg Tab", "quantity": 1, "unit_price_egp": 81 }],
  "total_egp": 81, "payment_status": "CONFIRMED", "payment_method": "CASH",
  "created_at": "2027-01-01T18:00:00.000Z", "updated_at": "2027-01-01T18:05:00.000Z"
}
```

A till can move an order, but it cannot replace the pharmacist. Checking the prescription, packing and handing over happen in SmartHealth, by a person who is signed in.
`ready_for_pickup` is refused until the order is packed there. Send the `version` from a message, if you have it, to avoid changing an order that somebody else has just changed.

### Without programming

`/pharmacy/stock` loads an **Excel or CSV** file. The first line names the columns: `drug`, `quantity`, and if wanted `batch`, `expires`, `price`.
`drug` is the number or the English name. Wrong lines are listed with their number and the reason.

---

## 4. Messages to the till

SmartHealth sends `POST` to the address of the pharmacy:

| Event | When | Right |
|---|---|---|
| `order.created` | A patient has ordered | `SYNC_ONLINE_ORDERS` |
| `order.status_changed` | The order moved | `SYNC_ONLINE_ORDERS` |
| `payment.updated` | Paid, partly paid, refunded, disputed | `SYNC_ONLINE_ORDERS` |
| `rx.dispensed` | A prescription was dispensed, or that was taken back | `SYNC_RX_DISPENSE` |
| `ping` | The manager pressed “test” | none |

```
X-SmartHealth-Event: order.created
X-SmartHealth-Delivery: 4f0c…            the same number for every attempt
X-SmartHealth-Timestamp: 1798826400      seconds
X-SmartHealth-Signature: sha256=…

{ "id": "…", "event": "order.created", "created_at": "…", "data": { … } }
```

**Check the signature before reading the message:** HMAC-SHA256 of `timestamp + "." + body` with the secret, over the bytes as they arrived.

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function isGenuine(secret, headers, rawBody) {
  const time = headers['x-smarthealth-timestamp'];
  if (Math.abs(Date.now() / 1000 - Number(time)) > 300) return false; // older than five minutes
  const mine = Buffer.from(`sha256=${createHmac('sha256', secret).update(`${time}.${rawBody}`).digest('hex')}`);
  const theirs = Buffer.from(headers['x-smarthealth-signature'] ?? '');
  return mine.length === theirs.length && timingSafeEqual(mine, theirs);
}
```

- **Answer with any 2xx within 8 seconds**, and do the work afterwards.
- No answer, or another status: SmartHealth tries again after 1, 5, 30, 120 and 720 minutes. Then the message counts as failed and is shown on the page.
- A message can arrive twice, or in another order. Use `X-SmartHealth-Delivery` to notice it, and `GET /orders` for the truth.
- An order never waits for the till. If the till is off, orders go on.

---

## 5. Errors and limits

Errors are `application/problem+json` with a `code`:

| Status | `code` | Meaning |
|---|---|---|
| 401 | `POS_KEY_INVALID` | No key, wrong key, or revoked |
| 403 | `POS_SCOPE_FORBIDDEN` | Connection off (`connection_off`), or `detail` names the missing right |
| 404 | `RESOURCE_NOT_FOUND` | No such order in this pharmacy |
| 409 | `ORDER_STATE_INVALID` | The order cannot go there now, for example `not_packed` |
| 409 | `CONFLICT_VERSION` | Somebody changed the order first. Read it again |
| 422 | `VALIDATION_FAILED` | A field is missing or wrong |
| 429 | `RATE_LIMITED` | More than 240 calls a minute with one key. Wait for `Retry-After` |

---

## 6. Testing

- **On the page:** “test the key” calls `GET /status` like a till would. “Send a test message” shows the exact text and headers, and the answer of your server.
  Without an address it only shows them, so a programmer can copy a genuine, signed example.
- **Test messages** have `"test": true` inside `data`.
- **Automatic tests:** `backend-api/test/unit/pharmacy-ecosystem.test.ts`, part “The connection to an outside till”, and
  `web-admin/e2e/payments-and-orders.spec.ts`, “a till key that works and is revoked”.

---

## 7. Security

- A key belongs to one pharmacy. It cannot name another one in any call.
- Keys are compared in constant time and stored only as a salted scrypt hash. The webhook secret is encrypted with AES-256-GCM.
- Making and revoking a key, a new secret, and changed rights are written to the audit log.
- A revoked key stops with the next call.
- Addresses inside a private network are refused when they are saved **and** again when a message is sent, so a name that later points inside is found too. Redirects are not followed.
- Keep the key on the server of the till. It must not be in an app or a web page.
