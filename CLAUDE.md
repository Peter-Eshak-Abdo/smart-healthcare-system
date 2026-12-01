# SmartHealth — Claude Code instructions

Read `AGENTS.md` first (sources of truth, working method, Stitch sync rules). This file adds Claude Code specifics.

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
npm run test --workspaces --if-present
npm run stitch:sync            # expect: Up to date — 0 pending changes
cd mobile-app && flutter pub get && flutter gen-l10n && flutter analyze --fatal-warnings && flutter test && flutter build web --release
```

## Gotchas
- Build `@smarthealth/contracts` before typechecking `web-admin`/`backend-api` (they import its `dist`).
- Do not run `dart format` over whole directories; it reformats logic files. Format only files you changed.
- Default theme is Dark; Light and High-Contrast Emergency are toggled in the app shell. Print stylesheets force white/black.
- Flutter tests use a wide test font; keep layouts wrap-safe (`Wrap`, `Flexible`) when narrowing widths.
