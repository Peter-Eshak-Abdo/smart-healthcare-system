# Deploy

What runs where: API on Render, web portal on Vercel, Flutter web and Firestore rules on Firebase.

**One public address.** Browsers and phones call the API as `https://<web portal>/v1/...`; `web-admin/next.config.ts` forwards it to
`NEXT_PUBLIC_API_BASE_URL` (Render). Some networks in Egypt drop every connection to `*.onrender.com`, so a client that calls Render
directly cannot sign in there. Build the mobile app with `API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app`.
The web portal needs no service-account key: remove `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` from Vercel.

**Before**

1. The verification gate in `CLAUDE.md` passes, and CI is green on the pull request.
2. New settings from `env.example` exist in Render and Vercel. The API needs at least: `FIREBASE_*`, `KEK_K1`, `KEK_CURRENT_ID`,
   `BLIND_INDEX_KEY`, `RX_SIGNING_*`, `EMERGENCY_CARD_SIGNING_*`, `BIOMETRIC_TRANSFORM_SECRET`, `WEB_ORIGIN`, Redis, `APP_ENV=production`.
3. New queries have their index in `firebase/firestore.indexes.json`. **Indexes go first**: a missing index makes the query fail.

**Deploy**

1. Rules and indexes: `npx firebase-tools deploy --only firestore --project <id>` (or push a `v*` tag, which runs `deploy-prod.yml`).
   Wait until the indexes are "Enabled" in the Firebase console.
2. Merge to `main`. Render and Vercel build by themselves.

**After**

1. `GET /v1/ready` answers `200` with `db`, `redis` and `crypto` = `ok`.
2. Sign in as one user of each role.
3. Administrator → Audit: the chain is intact.
4. If anything is wrong: `rollback.md`.
