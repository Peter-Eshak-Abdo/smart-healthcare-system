# Appendix V: Full Test Results

This appendix lists what was tested. The names of the tests are read from the test files, so that the list is the one that ran.

## V.1 Browser journeys on both sites

[[auto: e2e-list | 1.6,3.4,0.75,0.75]] Browser journeys with results

## V.2 Tests of the service

Every line is one test. The names say what must be true.

[[auto: names-backend | 1.7,4.8]] Tests of the service by file

## V.3 Tests of the web components

[[auto: names-web | 1.7,4.8]] Tests of the web portal by file

## V.4 Tests of the Flutter application

[[auto: names-mobile | 1.7,4.8]] Tests of the application by file

## V.5 Edge cases of the medical core

The repository contains a list of 200 edge cases with the behaviour of the system and the proof. The two most critical groups follow: medicine safety and dispensing. "T" stands for an automated test, "B" for a browser test and "C" for a review of the code; "GAP" marks a case that is not solved.

[[auto: edge-drugs | 0.4,2.3,2.7,1.1]] Edge cases: medicine safety and prescribing

[[auto: edge-pharmacy | 0.4,2.3,2.7,1.1]] Edge cases: dispensing

## V.6 How to repeat the tests

```
npm ci
npm run build -w @smarthealth/contracts
npm run test --workspaces --if-present
cd mobile-app && flutter pub get && flutter gen-l10n && flutter test

# Browser journeys on the local system: three terminals, then the tests
npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth
npm run dev:emulator -w backend-api -- --seed-lite
npm run dev:emulator -w web-admin
cd web-admin && npx playwright test --workers=2

# The same journeys on the live sites
E2E_WEB_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app
E2E_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app
E2E_APP_BASE_URL=https://smart-healthcare-system-cce19.web.app
E2E_FIREBASE_API_KEY=<web API key of the project>
npx playwright test roles patient-site care-journey patient-journey --workers=1
```
