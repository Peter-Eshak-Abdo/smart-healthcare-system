# Change keys

New keys: `npm run keys:dev` prints a complete set. Do it on a safe computer and never commit the output.
**Never delete an old key until the step that says so.** Data encrypted with a lost key is lost.

## Field encryption (`KEK_*`), once a year or after a leak

1. Take a backup (`backup-restore.md`).
2. Add `KEK_K2` next to `KEK_K1` and set `KEK_CURRENT_ID=k2`. New data uses k2; old data is still read with k1.
3. In `backend-api`, with production settings: `npx tsx scripts/crypto-rewrap.ts` counts, `npx tsx scripts/crypto-rewrap.ts --apply` moves.
4. Run it again. Only when it says **0 to move and 0 unreadable** may `KEK_K1` be removed. Keep it offline as long as backups made with it exist.

## Prescription and card signatures (`RX_SIGNING_*`, `EMERGENCY_CARD_SIGNING_*`)

1. Open `/v1/.well-known/rx-jwks.json` and copy the `kid` and `x` of the current key.
2. Set the new private key, a **new** key id, and `RX_SIGNING_PREVIOUS_PUBLIC_KEYS={"<old kid>":"<old x>"}`.
   For cards: `emergency-card-jwks.json` and `EMERGENCY_CARD_SIGNING_PREVIOUS_PUBLIC_KEYS`.
3. After 30 days every older prescription and card has expired and the old public key may go.
4. If the private key **leaked**, do not list the old key: open prescriptions become invalid and doctors must issue them again.

## Keys that cannot simply be changed

- `BLIND_INDEX_KEY`: search by National ID, share codes and limits depend on it. A change needs every index to be recalculated from the encrypted
  National ID; there is no script for that.
- `BIOMETRIC_TRANSFORM_SECRET`: old face templates stop matching. Delete them and ask patients to enrol again.

## Outside services

Firebase service account, Gemini, Groq, Redis, SMS: make the new key, set it, check `/v1/ready`, then disable the old one.
