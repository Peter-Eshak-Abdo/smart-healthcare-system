# SmartHealth — Agent Instructions

You are working in the SmartHealth monorepo (graduation project, 8-person team).
Vision: One Identity. One Medical Record. One Secure Healthcare System.

## Sources of truth (read before changing anything)
- Names (tables, enums, error codes, env vars): docs/00-INDEX.md — NEVER invent a name that is not there.
- Requirements & acceptance criteria: docs/01-PRD-AND-USER-STORIES.md
- Edge cases: docs/02-EDGE-CASES-AND-FAILURE-MODES.md
- API contracts: docs/03-API-CONTRACTS-AND-INTEGRATION.md and packages/contracts (generated OpenAPI wins on conflict)
- Role blueprints: docs/role-0X-*.md for the module you touch
- Current stage & allowed files: docs/ANTIGRAVITY-STAGES.md

## Working method
1. Start every task in Planning mode: produce an implementation plan listing files to create/modify, mapped to
   the current stage's "Exact Files" list. Stop and wait for approval if the plan touches files outside that list.
2. Implement in small, reviewable steps. After each step run the module's tests/linters.
3. Never mark a task done until the stage's Definition of Done items you touched are verified (run /verify-stage).
4. If documentation and code disagree, stop and report; do not silently "fix" the docs or the contract.

## Stitch design sync (UI presentation only)
The visual design lives in Google Stitch (`stitch.config.json` → `stitchUrl`); its export is committed in
`docs/UI&UX/stitch-export/` and its baseline hashes in `docs/UI&UX/stitch-snapshot/`.

- **One command:** `/sync-stitch` in Claude Code (or `npm run stitch:sync`) re-checks the export, prints a
  Change Diff Report, regenerates tokens, and guides a surgical UI update. After the UI is updated and the
  verification gate passes, `npm run stitch:sync -- --accept` records the new baseline.
- **Tokens are generated, never hand-edited:** `packages/ui-tokens/tokens.json` →
  `web-admin/app/tokens.css` and `mobile-app/lib/core/theme/sh_colors.dart`. Change the Stitch design (or
  `stitch.config.json` → `tokenMap`), then run `npm run stitch:sync`. No raw hex colours in components.
- **UI Presentation Components (synced from Stitch, safe to rewrite):** markup/Tailwind classes, `components/**`
  (web), `lib/features/**/presentation/**`, `lib/core/theme/**`, `lib/core/widgets/**` (Flutter), brand assets,
  and user-facing copy in `web-admin/i18n/messages/*.json` + `mobile-app/lib/l10n/*.arb`.
- **Logic / Data Hooks & Repositories (NEVER overwritten by a UI sync):** Firebase Auth/Firestore, API clients
  (`apiFetch`, Dio), `web-admin/lib/**`, `web-admin/stores/**`, `proxy.ts` and RBAC guards, validation/schemas,
  `mobile-app/lib/**/data/**`, `lib/core/{security,network,config,platform}/**`, `backend-api/**`,
  `packages/contracts/**`, `firebase/**`, and every test. A UI sync keeps these byte-for-byte.
- If a Stitch screen implies new behaviour (new endpoint/flow), report it as feature work; do not invent it.
