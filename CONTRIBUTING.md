# Contributing to SmartHealth

Thank you for contributing to **SmartHealth** (*One Identity. One Medical Record. One Secure Healthcare System*).

## Development Workflow

1. **Fork & branch** from `main` using a descriptive branch name:
   - `feat/<scope>-<short-description>`
   - `fix/<scope>-<short-description>`
   - `docs/<scope>-<short-description>`
2. **Follow repository rules:**
   - Read `AGENTS.md` and `.agents/rules/` before modifying code.
   - Keep identifiers consistent with `docs/00-INDEX.md` and API shapes synchronized via `packages/contracts`.
   - Maintain strict typing across TypeScript (`strict`, no `any`), Dart (sound null-safety, no `dynamic` in UI/domain).
   - Never hard-code user-facing copy — add both **Arabic (`ar`, RTL)** and **English (`en`, LTR)** strings via i18n/ARB.
   - Never hard-code hex colors in components — update `stitch.config.json` / `packages/ui-tokens` and run `npm run stitch:sync`.
   - Never commit secrets, `.env*`, service account JSONs, `.firebase/` caches, or `*.apk`/`*.aab`/`*.ipa` binaries.
3. **Name tests clearly:** Reference acceptance-criterion IDs (`US-XX-ACY`) or edge-case IDs (`E-XXX-XX`) where applicable.
4. **Before opening a Pull Request:** Run the full local verification suite:
   ```powershell
   npm run build
   npm run contracts:openapi
   npm run contracts:check
   npm run lint
   npm run typecheck
   npm run test
   npm run test:scripts
   npm run stitch:sync
   npm run tokens:contrast
   cd mobile-app
   flutter pub get
   flutter gen-l10n
   flutter analyze --fatal-warnings --no-fatal-infos
   flutter test
   ```
5. **Open a PR** using `.github/pull_request_template.md`, include Arabic RTL and English LTR screenshots for UI changes, and note any security impact.

## Module Ownership

- `firebase/**` — Database & Security Rules
- `backend-api/**` — Backend API, Crypto & Integrated AI/RAG Engine
- `packages/contracts/**` — Shared Zod schemas, OpenAPI v1 & Red-Flag rules
- `packages/ui-tokens/**` — Design Tokens & WCAG Contrast Gate
- `web-admin/**` — Next.js 16 Web Portal
- `mobile-app/**` — Flutter 6-Platform Application

## Reporting Security Issues

Please see [SECURITY.md](./SECURITY.md) — do not file public issues for security vulnerabilities.
