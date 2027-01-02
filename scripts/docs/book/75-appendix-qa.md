# Appendix V: Full Test Results

This appendix lists what was tested. The numbers are read from the test files. One written test can run many times with different data, so the totals of {tab:tests} are higher.

## V.1 Browser journeys on both sites

[[auto: e2e-list | 1.6,3.4,0.75,0.75]] Browser journeys with results

## V.2 Tests of the service

The name of a file says what it covers; each test in it has a sentence that says what must be true.

[[auto: names-backend | 1.6,0.5,1.6,0.5,1.6,0.5]] Tests of the service by file

## V.3 Tests of the web components

[[auto: names-web | 1.6,0.5,1.6,0.5,1.6,0.5]] Tests of the web portal by file

## V.4 Tests of the Flutter application

[[auto: names-mobile | 1.6,0.5,1.6,0.5,1.6,0.5]] Tests of the application by file

## V.5 Edge cases

The file `docs/EDGE_CASES_200.md` in the repository lists 200 edge cases with the behaviour of the system and the proof, and `docs/payment_edge_cases_and_stories.md` the thirty cases of payment with their tests ({tab:edge-payments}). A script fails when a test named there no longer exists.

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
npx playwright test roles patient-site care-journey patient-journey record-and-safety --workers=1
```
