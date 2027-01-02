# Part IV: Mobile Application

## 3.18 Feature-First Architecture and Directory Tree

The application is written in Flutter. One code base produces the Android application and the website for patients, pharmacists and crews on Firebase Hosting. Folders follow the features of the product and not the technical layers: all that belongs to the pharmacist is in one place. Each feature has a `data` part that talks to the service and a `presentation` part with screens. Shared parts live in `core`.

```
TREE mobile-app/lib 3
```

**State.** Riverpod providers hold the state. A screen watches a provider and draws one of three forms: loading, error with a way to repeat, or data. The session is a provider too. The router listens to it, so that a sign-out on one screen leads all others back to the entrance.

**Network.** One client adds the token, the language, the version and a request number. A request that books, signs or dispenses carries an idempotency key, so that pressing twice on a slow connection has the effect of pressing once.

[[table: mobile-folders | 1.9,4.4]] Main folders of the application
| Folder | Content |
|---|---|
| `core/config` | Firebase values, given at build time and not stored in the repository |
| `core/network` | Client, error types, connection state |
| `core/security` | Encrypted storage, device key, renewed proof, verification of signatures |
| `core/services` | Push messages, vibration |
| `core/theme` | Generated colours, text styles, movement |
| `core/widgets` | Card, sphere, seal, scanner and other shared elements |
| `features/auth` | Sign-in, registration, waiting and suspended pages |
| `features/patient` | Home, history, appointments, medicines, assistant, photo reading, face enrolment |
| `features/pharmacist` | Scan and dispense |
| `features/paramedic` | Identify and critical profile |
| `features/emergency_card` | Card without internet |
| `features/payments`, `features/shop` | Paying, receipts, medicine orders |
| `features/health` | Measurements, charts, laboratory reports |
| `features/profile` | Photo, address, signed-in devices |
| `features/notifications` | Bell and inbox |
| `l10n` | Texts in Arabic and English |

## 3.19 Visual Design, Responsiveness and Egyptian Arabic

The application uses the same generated colours as the portal and the same three themes. Its texts are written in everyday Egyptian Arabic and not in formal Arabic, because a patient under stress reads "الروشتة اتصرفت" faster than a formal sentence. Medical terms keep the word that patients know, with the trade name of the medicine in Latin letters where the box shows it that way.

[[table: responsive | 1.4,2.4,2.5]] Adaptation to the width of the screen
| Width | Layout | Example |
|---|---|---|
| Phone | One column, navigation at the bottom, two tiles in a row | Home, scanner |
| From 520 | Four tiles in a row | Home |
| From 840 | Navigation at the side, limited line length | Home, appointments, inbox |

The text size can be raised in the settings of the application. Rows then wrap instead of cutting words off; a widget test checks this with text enlarged by 30 per cent. Numbers, doses and file numbers are isolated from the direction of the sentence, as in the portal.

## 3.20 User Flows, Navigation, Widgets, Biometrics and Screens

### 3.20.1 Flows and navigation

{fig:journey-mobile} shows the entrance and the paths of the three roles, {fig:journey-mobile-patient} the pages of the patient. `go_router` contains one list of addresses and one function that decides, for each address, whether the present user may open it. A doctor, secretary, pharmacy manager or administrator is led to a page with a button that opens the web portal.

![journey-mobile](diagrams/journey-mobile.png) User flow of the application: entrance and roles

![journey-mobile-patient](diagrams/journey-mobile-patient.png) User flow of the application: patient

[[table: mobile-routes | 1.5,2.5,2.4]] Addresses, screens and main widgets
| Address | Screen | Main widgets |
|---|---|---|
| `/login`, `/register`, `/forgot-password` | Entrance | `AuthLayout`, step form |
| `/p/home` | Home of the patient | `MedicalIdCard3D`, tiles, bell |
| `/p/history` | Visits and prescriptions | Filters, time line |
| `/p/appointments` | Search, booking, queue | Time picker |
| `/p/medicines` | Doses, prices, alternatives | Dose card |
| `/p/assistant` | Assistant | `AiOrb`, emergency view |
| `/p/vision` | Reading a photo | `SmartVisionScanner` |
| `/p/face-enroll` | Face enrolment | `FaceMeshScanner` |
| `/p/profile` | Contacts, consents, theme | Settings |
| `/p/orders`, `/p/pharmacies` | Cart, orders, delivery | Map, time line |
| `/p/health` | Measurements and laboratory reports | Chart, camera |
| `/card` | Emergency card without internet | Signed QR code |
| `/rx/scan`, `/rx/dispense/:id` | Pharmacist | `QrScanner`, `RxAuthenticitySeal` |
| `/er/scan`, `/er/profile/:sessionId` | Emergency crew | Scanner, `CountdownRing` |
| `/notifications` | Inbox | List |

### 3.20.2 Entrance

{fig:app-login-desktop} shows the sign-in page in the browser, and the row of phones the same entrance on a small screen. The second step of registration keeps its button above the keyboard.

![app-login-desktop](screenshots/app-login-desktop.png){h=2.4} Application in the browser: sign-in

[[phones: app-login-mobile, app-signup-step2-0-mobile, app-signup-step2-1-mobile, app-reset-mobile]] Application: sign-in, registration step 2 for two roles, password reset

### 3.20.3 Patient

The home screen carries the medical card, which can be turned to show its signed code. The card tilts under the finger; people who switched off movement see a still card.

[[phones: app-patient-home-mobile, app-p-history-mobile, app-p-appointments-mobile, app-p-medicines-mobile]] Application, patient: home with the medical card, history, appointments and medicines

[[phones: app-p-assistant-mobile, app-p-profile-mobile, app-inbox-mobile, app-offline-card-mobile]] Application, patient: assistant, profile, inbox and emergency card without internet

![app-patient-home-desktop](screenshots/app-patient-home-desktop.png){h=2.4} Application in the browser: home of the patient

### 3.20.4 Biometrics and the emergency module

Three different things are often called "biometrics", and the system keeps them apart.

**Unlocking a key on the own phone.** The phone stores a private key that can be used only after fingerprint, face or PIN. When the patient opens a pickup code, the service sends a random value, the key signs it, and the service checks the signature. The fingerprint never leaves the phone and the application never sees it.

**Recognising an unconscious person by face.** This is the function of the emergency crew from section 3.3.6. It works only for patients who agreed and enrolled.

**Fingerprint of an unconscious patient.** Many people expect an ambulance crew to press the patient's finger on a phone. This is technically impossible with a normal phone: the system answers only "matches the owner of this phone" and gives no application the print itself. We looked at this wish and replaced it with the emergency card, the National ID and the face.

**The emergency card** works without internet on the patient's side. Its content is signed by the service and valid for 30 days; it is stored in an encrypted box whose key lies in the secure storage of the phone. The application loads the signed card again whenever it is online.

[[phones: app-er-mobile, app-er-profile-mobile, app-offline-card-mobile]] Application, emergency crew: identification, critical profile, and the patient's card

### 3.20.5 Pharmacist

The camera reads the code; the QR reader is part of the website and is not loaded from a foreign server, so that the strict content policy can stay in place. A forged code produces the red seal, and the prescription does not open.

[[phones: app-pharmacy-mobile, app-pharmacy-genuine-mobile, app-pharmacy-forged-mobile]] Application, pharmacist: start, genuine code and forged code

### 3.20.6 Doctor and administrator

[[phones: app-web-only-mobile]] Application: doctors and administrators are led to the web portal

### 3.20.7 Push messages in the application

The three states of section 3.16.2 are handled by one listener. The target of a message is compared with a strict pattern for paths of this application before the router opens it. Push on a real Android phone has not been demonstrated: the application must first be registered in the Firebase project.
