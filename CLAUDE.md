# SmartHealth — Claude Code instructions

Read `AGENTS.md` first: setup, demo accounts, environment, AI and RAG, safety rules, Stitch sync. Then `docs/ARCHITECTURE.md`, and
`docs/HANDOFF.md` for the current state. This file adds Claude Code specifics.

## Design sync
- `/sync-stitch` (`.claude/commands/sync-stitch.md`) or `npm run stitch:sync` syncs the Google Stitch design into
  the UI **presentation layer only**. Logic/data layers (Firebase, API clients, stores, RBAC guards, validation,
  security, backend, contracts, tests) are never edited by a UI sync — see `AGENTS.md` → "Stitch design sync".
- Design tokens are generated into `packages/ui-tokens/tokens.json`, `web-admin/app/tokens.css`,
  `mobile-app/lib/core/theme/sh_colors.dart`. Never hand-edit them; never write raw hex in components
  (ESLint enforces it for web-admin).

## Verification gate (run before calling anything done)
```
npm run lint --workspaces --if-present
npm run typecheck --workspaces --if-present
npm run build -w @smarthealth/contracts && npm run build -w backend-api && npm run build -w web-admin
npm run test --workspaces --if-present && npm run test:scripts
npm run contracts:openapi && npm run contracts:check    # git diff must be empty afterwards
npm run tokens:contrast
npm run stitch:sync            # expect: Up to date — 0 pending changes
cd mobile-app && flutter pub get && flutter gen-l10n && flutter analyze --fatal-warnings && flutter test && flutter build web --release
```

## Browser tests
With the three local servers from `AGENTS.md` and `node scripts/serve-hosting.mjs 5050` (the built Flutter site) running, in `web-admin`:
```
npx playwright test --workers=2 --reporter=line          # all specs, about 6 minutes
npx playwright test care-journey -g mobile               # one journey, one size
```
- They cover desktop, tablet and phone sizes and fail on any console error, HTTP error or sideways scroll.
- Signing out ends every session of that account. A spec that signs out needs accounts no other spec uses.
- Live sites and pictures: `E2E_*` variables, see `AI_HANDOFF.md` section 7. Record results in `docs/qa_e2e_report.md` and `scripts/docs/qa.json`.
- Restart the API after backend changes first; it does not reload in emulator mode.
- With other emulator ports, set `EMULATOR_PROJECT_ID`, `FIREBASE_AUTH_EMULATOR_HOST` and `FIRESTORE_EMULATOR_HOST` for every command.
- The first visit to a page compiles it, so a timeout on a cold start is not yet a failure: run that spec again.

## Gotchas
- Never commit `web-admin/tsconfig.tsbuildinfo` or `web-admin/next-env.d.ts`; builds change them.
- Backend tests use `test/helpers/world.ts` (in-memory Firestore and users). Start there for a new API test.
- The API query name for searches is `query`, not `q`, except `/v1/ai/smart-search`.
- Build `@smarthealth/contracts` before typechecking `web-admin`/`backend-api` (they import its `dist`).
- Do not run `dart format` over whole directories; it reformats logic files. Format only files you changed.
- Default theme is Dark; Light and High-Contrast Emergency are toggled in the app shell. Print stylesheets force white/black.
- Flutter tests use a wide test font; keep layouts wrap-safe (`Wrap`, `Flexible`) when narrowing widths.
