# Open-source research, and what came of it

31 December 2026. Stars, licences and activity come from the GitHub API on that day. The question for each project: does it solve a problem we
have, is its licence compatible with ours, and is it safe to add shortly before the defence?

**Short answer.** One new package went in (`compression`). For the rest we used the ideas, not the code, or opened an issue. A cache in front of
medical records decides who sees what, so we wrote a small one that we can test completely, instead of adapting a general one.

## 1. What is in version 1.2.0

| Idea | Seen in | In our code |
|---|---|---|
| Memory with a time limit and a size limit | [isaacs/node-lru-cache](https://github.com/isaacs/node-lru-cache), [isaacs/ttlcache](https://github.com/isaacs/ttlcache), [jaredwray/cacheable](https://github.com/jaredwray/cacheable) | `backend-api/src/firebase/cached-firestore.ts` |
| Equal questions at the same moment are asked once | [sindresorhus/p-memoize](https://github.com/sindresorhus/p-memoize), [vercel/swr](https://github.com/vercel/swr) | the same file; `mobile-app/lib/core/network/answer_cache.dart` |
| Short client memory, emptied after each change | [TanStack/query](https://github.com/TanStack/query) (already in use), [zeshuaro/firestore_cache](https://github.com/zeshuaro/firestore_cache) | `AppProviders.tsx`, `lib/api/changes.ts`; the app's `answer_cache.dart` |
| Ask the second AI provider while the first is still silent | [BerriAI/litellm](https://github.com/BerriAI/litellm), [Portkey-AI/gateway](https://github.com/Portkey-AI/gateway) | `backend-api/src/ai/llm-router.ts` |
| Compressed answers | [expressjs/compression](https://github.com/expressjs/compression) | **used as a package**, `backend-api/src/app.ts` |
| Animation code only where something moves | [motiondivision/motion](https://github.com/motiondivision/motion) (already in use) | `components/three/Decoration.tsx`, `lib/motion/features.ts` |
| Size limit per page in CI | [ai/size-limit](https://github.com/ai/size-limit) | `web-admin/scripts/page-weight.mjs --check` |

### Measured result

| Database reads | 1.1.0 | 1.2.0 | Saved |
|---|---|---|---|
| Patient: first visit after a server start / next visit | 822 / 822 | 547 / 93 | 33 % / 89 % |
| Doctor | 1,233 / 1,233 | 627 / 207 | 49 % / 83 % |
| Pharmacist | 30 / 30 | 12 / 3 | 60 % / 90 % |
| Administrator | 1,040 / 1,040 | 835 / 68 | 20 % / 93 % |
| One hour without visitors | 240 | 18 | 93 % |
| **A whole day with 32 visits** | **34,700** | **9,557** | **72 %** |

`npm run db:reads -w backend-api` prints this table. It replays the requests of each page on data of the size of the demo database and counts like
Firestore bills. `test/unit/read-budget.test.ts` fails when the numbers grow again.

| Other measurements | 1.1.0 | 1.2.0 |
|---|---|---|
| Script on `/er` (compressed) | 394 KB | 272 KB |
| Script on the prescription page | 396 KB | 297 KB |
| Script on the login page | 272 KB | 244 KB |
| Fonts loaded in advance | 12 files, 333 KB | 5 files, 166 KB |
| List of 50 users from the API | 11.8 KB | 1.5 KB |
| Wait before the second AI provider is asked, if the first is silent | 8 to 16 s | 3 s (4.5 s for the larger model) |
| Android download | 86 MB | @APK@ MB |

**No cache can promise that the limit is never reached:** a crowd, an attack, or a server that restarts all day still costs reads. Three more things
protect the day: answers are kept four times longer once 80 % of the limit is used, the administrator sees today's reads on the system page, and the
API explains the situation in both languages if the limit is reached all the same. Only the paid plan removes the limit (issue [#79](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/79)).

## 2. Everything we looked at

"Now" = in 1.2.0. "Later" = after the defence, with the issue. "No" = not suitable.

### Fewer database reads

| Project | Stars | Licence | What it could solve for us | Decision |
|---|---|---|---|---|
| [TanStack/query](https://github.com/TanStack/query) | 50,946 | MIT | Pages repeat known answers | Now (tuned) |
| [vercel/swr](https://github.com/vercel/swr) | 32,508 | MIT | The same | No, one library is enough |
| [isaacs/node-lru-cache](https://github.com/isaacs/node-lru-cache) | 5,927 | BlueOak-1.0.0 | Memory with a limit | Now (idea) |
| [isaacs/ttlcache](https://github.com/isaacs/ttlcache) | 233 | BlueOak-1.0.0 | Memory with a time limit | Now (idea) |
| [node-cache/node-cache](https://github.com/node-cache/node-cache) | 2,372 | MIT | The same | No, last change 2024 |
| [jaredwray/cacheable](https://github.com/jaredwray/cacheable) | 2,014 | MIT | Memory plus Redis for several servers | Later, [#91](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/91) |
| [jperasmus/stale-while-revalidate-cache](https://github.com/jperasmus/stale-while-revalidate-cache) | 82 | MIT | Old answer first, new one behind it | No, wrong for medical data |
| [sindresorhus/p-memoize](https://github.com/sindresorhus/p-memoize) | 454 | MIT | One question for equal requests | Now (idea) |
| [firebase/firestore-bundle-builder](https://github.com/firebase/firestore-bundle-builder), [firebase/extensions](https://github.com/firebase/extensions) | 14, 979 | Apache-2.0 | Ready-made packs of public lists | Later, [#91](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/91); our clients never read Firestore directly |
| [zeshuaro/firestore_cache](https://github.com/zeshuaro/firestore_cache) | 37 | MIT | Cache in Flutter | Now (idea) |
| [firebase/firebase-admin-node](https://github.com/firebase/firebase-admin-node) | 1,749 | Apache-2.0 | The library underneath | In use |

### Records, medicines and AI

| Project | Stars | Licence | What it could solve for us | Decision |
|---|---|---|---|---|
| [medplum/medplum](https://github.com/medplum/medplum) | 2,904 | Apache-2.0 | FHIR types in TypeScript | Later, [#86](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/86) |
| [hapifhir/hapi-fhir](https://github.com/hapifhir/hapi-fhir) | 2,471 | Apache-2.0 | FHIR validator | Later, [#86](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/86) |
| [bluehalo/node-fhir-server-core](https://github.com/bluehalo/node-fhir-server-core), [microsoft/fhir-server](https://github.com/microsoft/fhir-server) | 416, 1,408 | MIT | FHIR server | Later, [#86](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/86) (reading) |
| [openemr/openemr](https://github.com/openemr/openemr), [openmrs/openmrs-core](https://github.com/openmrs/openmrs-core) | 5,741, 2,039 | GPL-3.0, other | How complete systems model a visit | No, whole systems |
| [FDA/openfda](https://github.com/FDA/openfda) | 727 | CC0 | Medicine labels and interactions | Later, [#85](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/85) |
| [karem505/egyptian-drug-database](https://github.com/karem505/egyptian-drug-database), [Todd5540/Egypt-drugs-database](https://github.com/Todd5540/Egypt-drugs-database) | 121, 13 | **none** | Egyptian medicine names | Not without the authors' permission, [#85](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/85) |
| [AdarshBP/LLM-Drug-Interaction-Checker](https://github.com/AdarshBP/LLM-Drug-Interaction-Checker) | 9 | GPL-3.0 | Asks a model about interactions | No, a model must not decide this |
| [BerriAI/litellm](https://github.com/BerriAI/litellm), [Portkey-AI/gateway](https://github.com/Portkey-AI/gateway) | 66,472, 13,581 | other, MIT | Switching between AI providers | Now (idea); a second server does not fit the free plan |
| [vercel/ai](https://github.com/vercel/ai) | 28,831 | other | One interface for all models | No, our router also handles several keys |
| [nodeshift/opossum](https://github.com/nodeshift/opossum) | 1,695 | Apache-2.0 | Stops calling a broken service | In use |
| [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo), [vibrantlabsai/ragas](https://github.com/vibrantlabsai/ragas) | 29,089, 16,737 | MIT, Apache-2.0 | Measures and attacks an assistant | Later, [#84](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/84) |
| [NVIDIA-NeMo/Guardrails](https://github.com/NVIDIA-NeMo/Guardrails), [SantanderAI/autoguardrails](https://github.com/SantanderAI/autoguardrails) | 7,906, 128 | other, Apache-2.0 | Rules around a model | Later, [#84](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/84) |
| [guardrails-ai/guardrails](https://github.com/guardrails-ai/guardrails), [protectai/llm-guard](https://github.com/protectai/llm-guard) | 7,728, 3,237 | Apache-2.0, MIT | The same | No, both are archived |
| [data-privacy-stack/presidio](https://github.com/data-privacy-stack/presidio) | 12,978 | MIT | Finds personal data in text | No, `ai/pii.ts` covers our cases without a Python server |
| [CAMeL-Lab/camel_tools](https://github.com/CAMeL-Lab/camel_tools), [CAMeL-Lab/CAMeLBERT](https://github.com/CAMeL-Lab/CAMeLBERT), [ARBML/ARBML](https://github.com/ARBML/ARBML) | 617, 60, 420 | MIT | Arabic dialects | Later, [#87](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/87) |
| [linuxscout/pyarabic](https://github.com/linuxscout/pyarabic) | 506 | GPL-3.0 | Arabic letter rules | Later, [#87](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/87) (reading only) |
| [aub-mind/arabert](https://github.com/aub-mind/arabert) | 748 | none | Arabic model | No |
| [gzxiong/MedRAG](https://github.com/gzxiong/MedRAG), [yolo-hyl/medical-rag](https://github.com/yolo-hyl/medical-rag) | 617, 314 | other, MIT | Search-based medical answers | Later, [#84](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/84) (test questions) |

We found no active Arabic medical language project with a clear licence and more than a few stars. Our own word lists stay the best choice for now.

### Signed QR codes, emergency and face check

| Project | Stars | Licence | What it could solve for us | Decision |
|---|---|---|---|---|
| [hildjj/node-cbor](https://github.com/hildjj/node-cbor), [kriszyp/cbor-x](https://github.com/kriszyp/cbor-x), [erdtman/cose-js](https://github.com/erdtman/cose-js) | 379, 406, 27 | MIT, MIT, Apache-2.0 | Shorter signed codes | Later, [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83) |
| [ehn-dcc-development/eu-dcc-hcert-spec](https://github.com/ehn-dcc-development/eu-dcc-hcert-spec) | 361 | none, archived | The format of the European certificate | Later, [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83) (reading) |
| [smart-on-fhir/health-cards](https://github.com/smart-on-fhir/health-cards), [vintasoftware/kill-the-clipboard](https://github.com/vintasoftware/kill-the-clipboard) | 274, 28 | other, MIT | SMART Health Cards | Later, [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83) |
| [paulmillr/noble-curves](https://github.com/paulmillr/noble-curves), [paulmillr/noble-ed25519](https://github.com/paulmillr/noble-ed25519) | 983, 529 | MIT | Ed25519 in the browser | Later, [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83), if a browser has none |
| [soldair/node-qrcode](https://github.com/soldair/node-qrcode) | 8,199 | MIT | Draws QR codes | In use, now loaded only when needed |
| [Sec-ant/zxing-wasm](https://github.com/Sec-ant/zxing-wasm), [cozmo/jsQR](https://github.com/cozmo/jsQR), [mebjas/html5-qrcode](https://github.com/mebjas/html5-qrcode) | 318, 4,060, 6,263 | MIT, Apache-2.0, Apache-2.0 | Reads QR codes | No, the reader in use works offline |
| [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe), [vladmandic/human](https://github.com/vladmandic/human) | 38,471, 3,442 | Apache-2.0, MIT | Face points on the device | Later, [#88](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/88) |
| [minivision-ai/Silent-Face-Anti-Spoofing](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing) | 1,871 | Apache-2.0 | Recognises a photo or a screen | Later, [#88](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/88) |
| [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | 8,107 | MPL-2.0 | Checks the emergency page for accessibility | Later, [#89](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/89) |

### Speed, builds and security

| Project | Stars | Licence | What it could solve for us | Decision |
|---|---|---|---|---|
| [expressjs/compression](https://github.com/expressjs/compression) | 2,808 | MIT | Smaller answers | **Now** |
| [ai/size-limit](https://github.com/ai/size-limit) | 7,065 | MIT | Size limit per page | Now (idea) |
| [GoogleChrome/lighthouse-ci](https://github.com/GoogleChrome/lighthouse-ci), [treosh/lighthouse-ci-action](https://github.com/treosh/lighthouse-ci-action), [GoogleChrome/web-vitals](https://github.com/GoogleChrome/web-vitals) | 7,211, 1,293, 8,733 | Apache-2.0, MIT, Apache-2.0 | Loading times | Later, [#89](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/89) |
| [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks), [aquasecurity/trivy](https://github.com/aquasecurity/trivy) | 32,288, 41,526 | MIT, Apache-2.0 | Finds secrets and unsafe packages | Later, [#90](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/90) |
| [ossf/scorecard](https://github.com/ossf/scorecard), [step-security/harden-runner](https://github.com/step-security/harden-runner) | 5,984, 1,329 | Apache-2.0 | Safer builds | Later, [#90](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/90) |
| [mcollina/autocannon](https://github.com/mcollina/autocannon) | 8,562 | MIT | Load tests | No; on the live site it would use up the free limits |
| [webpro-nl/knip](https://github.com/webpro-nl/knip) | 12,934 | ISC | Finds unused code | No need now |
| [amannn/next-intl](https://github.com/amannn/next-intl) | 4,410 | MIT | Only the texts a page needs | In use; later, [#92](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/92) |
| [flutter/flutter](https://github.com/flutter/flutter) | 181,945 | BSD-3-Clause | One small app file per processor | Later, [#82](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/82) |

Dependabot and CodeQL are already active in this repository.

## 3. Issues, in the order we would do them

| Priority | Issue |
|---|---|
| P1 | [#82](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/82) One app file per processor · [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83) Shorter QR codes · [#84](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/84) Fixed test questions for the assistant |
| P2 | [#85](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/85) Medicine interactions · [#86](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/86) FHIR export · [#87](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/87) Arabic spellings · [#88](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/88) Stronger face check · [#89](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/89) Speed and accessibility checks · [#90](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/90) Safer builds |
| P3 | [#91](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/91) Answer memory for several servers · [#92](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/92) Only the texts a page shows |
