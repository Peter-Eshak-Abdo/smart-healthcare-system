# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **SmartHealth**, please **do not** open a public GitHub issue.

Instead, report it privately via one of the following channels:
- **GitHub Security Advisories:** Use the repository's **Security → Report a vulnerability** tab.
- **Maintainer Contact:** Reach out directly to `@Peter-Eshak-Abdo` via GitHub with a clear description, affected component/route, reproduction steps, and potential impact.

Please allow up to **48 hours** for initial acknowledgement and avoid exposing patient-like data, credentials, or keys in your report.

## Supported Versions

| Branch / Target | Supported |
|---|---|
| `main` (production release) | Yes |
| Older feature branches / tags | No |

## Security Architecture Summary

SmartHealth enforces defense-in-depth across every layer of the stack:

1. **Zero-Trust Identity & RBAC:**
   - Firebase Authentication with custom claims (`role`, `session_epoch`, `license_status`) verified on every API call.
   - Express 5 routes enforce `requirePermission(...)`; unauthorized patient-scoped reads return `404` to prevent resource enumeration.
   - Session revocation bumps `session_epoch` atomically in Firestore and Firebase custom claims.
2. **Cryptography & Data Classification:**
   - **Tier-3 PHI (`*_enc`)** encrypted with **AES-256-GCM** using per-field AAD (`table|column|rowId`) before Firestore persistence.
   - **National ID lookups** use HMAC-SHA256 blind indexes (`BLIND_INDEX_KEY`), never plaintext queries.
   - **E-Prescriptions (`SH1.`) & Emergency Cards (`SHEC1.`)** are canonicalized (JCS) and signed with **Ed25519**.
   - Single-use pickup token `jti` claims are enforced via atomic Redis `SET NX`.
3. **Immutable Audit & Tamper Evidence:**
   - All clinical mutations and sensitive non-owner reads append to a **SHA-256 hash-chained** `system_logs` ledger.
   - Chain integrity is verified both in the Admin Command Center and nightly GitHub Actions.
4. **Deterministic Clinical & Biometric Safety:**
   - Drug-drug interactions, allergy cross-reactivity, and emergency red-flag triage (`123` / `08008880700`) run on deterministic local rules — never delegated to an LLM.
   - Raw face images are processed transiently and never persisted; biometric embeddings are never logged or returned.
5. **Transport, Input & Secret Hygiene:**
   - Strict Zod request validation (`.strict()`) rejects unknown fields at the API boundary.
   - Closed response schema on Emergency Profile endpoints prevents accidental PHI leakage.
   - `gitleaks` secret scanning runs in pre-commit hooks; `.env`, private keys, service accounts, and release binaries (`*.apk`, `*.aab`, `*.ipa`) are strictly gitignored.
6. **Zero-PHI Logging:**
   - Request/response bodies, National IDs, names, phones, clinical notes, chat messages, images, and tokens are never logged.

## Legal & Compliance Note

SmartHealth is designed with Egypt's **Personal Data Protection Law No. 151 of 2020** principles in mind (explicit consent, data minimization, encryption at rest, auditability). Because this is a graduation/reference engineering project, legal review is required before handling real clinical workloads.
