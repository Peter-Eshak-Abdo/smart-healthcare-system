# Part II: Web Application

## 3.5 User Interface Architecture and Directory Tree

The portal is a Next.js 16 application with the App Router. Folder names in brackets group pages without changing the address. Each role has one group with its own layout, and the layout decides on the server whether the person may enter. {tab:web-folders} explains the main folders, and the tree after it shows the structure.

[[table: web-folders | 1.9,4.4]] Main folders of the web portal
| Folder | Content |
|---|---|
| `app/[locale]` | Pages, one folder per address; `(patient)`, `(doctor)`, `(pharmacist)`, `(er)` and `(admin)` are the portals |
| `app/api` | Routes of the portal itself: the session cookie only |
| `components` | Building blocks by subject: prescription, emergency, patient, notifications, shell |
| `lib/api` | One function for all calls to the service, and its error type |
| `lib/auth` | Portal of each role, protection of pages, sign-in steps |
| `lib/crypto` | Verification of signatures in the browser |
| `i18n` | Texts in Arabic and English with the same keys; a test compares them |
| `e2e`, `tests` | Browser journeys; unit and component tests |

```
TREE web-admin 3
```

**Server and client components.** A page is a server component unless it needs interaction. The layout of a portal reads the session cookie on the server, asks the service who the user is, and redirects when the role does not fit. Interactive parts load their data with TanStack Query, which gives each page the three states that a medical screen must distinguish: loading, failed, and loaded but empty. A failed request is never drawn as an empty list. "No allergies" and "we could not load the allergies" must not look alike.

## 3.6 Visual Design System

### 3.6.1 Tokens

Colours and fonts are not written in components. They come from a design file in Google Stitch; a script reads it and writes `tokens.json`, a CSS file for the portal and a Dart file for the application. A style rule rejects a raw colour value in a component. The same change therefore reaches both programs, and an automated check measures the contrast of every pair of text and background.

[[auto: colours | 1.8,0.9,0.9,2.7]] Main colour tokens

Four colours carry a fixed meaning: green for verified, amber for caution, red for danger and cyan for information. Each is always accompanied by an icon or a word, so that a colour-blind user loses nothing.

### 3.6.2 Typography

Headings use Cairo and running text IBM Plex Sans Arabic; both contain Arabic and Latin letters of matching weight. Numbers with a clinical meaning use tabular figures, so that doses stand under each other. In the application the same fonts are part of the package and load without a network.

### 3.6.3 Themes

There are three themes. **Dark** is the default. **Light** suits bright rooms and printing. The **high-contrast emergency** theme has a black background and the largest text, for use in sunlight or in a moving vehicle. The print style forces black on white in each of them.

### 3.6.4 Right to left

Arabic is the default language. The components use logical directions (`start` and `end`) and never left and right, so that one component is correct in both languages. Mixed text needs extra care. A file number or a dose inside an Arabic sentence is isolated with the element `bdi`; without it the browser may move the parts of `500 mg` or of `RX-2026-000123`. Icons that show a direction are mirrored, while icons such as a clock are not.

## 3.7 User Flows

{fig:journey-web-entry} shows the entrance: a guest reaches the start page, signs in or registers, and arrives at the portal of the role. A practitioner whose licence was not yet reviewed sees a waiting page. An address that belongs to another role leads to a page that explains this and offers the way back.

![journey-web-entry](diagrams/journey-web-entry.png){h=5.2} User flow: entrance and registration

{fig:journey-web-patient} continues for the patient. The start page of the portal is the centre, and no important function is more than two steps away from it.

![journey-web-patient](diagrams/journey-web-patient.png) User flow of the patient in the web portal

{fig:journey-web-staff} joins the flows of the four staff roles.

![journey-web-staff](diagrams/journey-web-staff.png) User flows of doctor, pharmacist, emergency crew and administrator

## 3.8 Navigation, Routing and Mapping of Pages to Components

Before a page is built, the file `proxy.ts` does two things. It chooses the language: Arabic has no prefix, and English uses `/en`. And it sends a visitor without a session from a protected address to the sign-in page, keeping the wanted address in `next`. After sign-in this value is accepted only if it is a path of the same portal, so that a prepared link cannot send the user to a foreign site.

This first check is a convenience and not a protection. The protection is `requireRole()` in the layout, and behind it the service, which checks each request again.

[[table: routes | 2.0,2.3,2.2]] Pages, main components and calls to the service
| Address | Main component | Calls under `/v1` |
|---|---|---|
| `/login` | Sign-in form | `/me` after Firebase |
| `/register` | Two-step form | `/auth/register` |
| `/forgot-password` | Reset form | Firebase |
| `/patient` | Overview, critical facts | `/patients/me/critical-info` |
| `/patient/appointments` | Doctor search, time picker, queue | `/doctors`, `/appointments` |
| `/patient/prescriptions` | List, pickup code | `/patients/me/prescriptions` |
| `/patient/medicines` | Dose list, reminder form | `/patients/me/medications` |
| `/patient/access` | Share code, grants, access log | `/patients/me/access-grants` |
| `/patient/assistant` | Conversation | `/assistant/sessions` |
| `/patient/scanner` | Photo reading | `/ai/vision` |
| `/patient/security` | Passkeys, consents, face | `/auth/passkeys`, `/biometrics` |
| `/doctor` | Queue of today | `/doctor/appointments` |
| `/doctor/clinic` | Hours, fee | `/doctor/schedule` |
| `/doctor/patients/[id]` | Chart, safety banner | `/doctor/patients/:id/summary` |
| `/doctor/patients/[id]/encounters/[id]` | Visit form, `RxBuilder` | `/prescriptions/check`, `/prescriptions` |
| `/pharmacy` | Scanner, `RxSeal`, dispensing form | `/pharmacy/prescriptions/verify` |
| `/er` | Identification, `EmergencyProfile` | `/emergency/identify`, `/emergency/sessions` |
| `/admin` | Numbers of the day | `/admin/metrics` |
| `/admin/users` | Licence review | `/admin/users`, `/admin/approvals` |
| `/admin/audit` | Audit log and chain check | `/admin/audit-logs` |
| `/admin/system` | Health and backups | `/admin/system-health`, `/admin/backups` |

## 3.9 Assistant Integration, API Layer, Authentication and Registration

### 3.9.1 One way to the service

All calls use one function, `apiFetch`. It adds the token, a request number, the language and the version of the client, sets a time limit, and turns an error into a typed object. A page then shows a sentence that names the problem and what to do about it. The original English detail of a technical error is never shown to a patient.

### 3.9.2 Authentication

Sign-in has four steps: Firebase checks the password; the portal asks the service for the profile; the portal stores the token in a cookie that scripts cannot read; and the user is sent to the portal of the role. {tab:signin-errors} lists the failures that are distinguished. The distinction is a result of this project's first phase. All of them used to produce the same message, "check your internet connection", although the usual cause was something else.

[[table: signin-errors | 2.4,4]] Failures at sign-in and what the user reads
| Cause | Reaction |
|---|---|
| Wrong password or unknown address | One message for both, so that nobody can test which addresses exist |
| Too many attempts | The message says to wait and offers a password reset |
| The service is starting | "The server is waking up", with automatic repetition |
| No network | The message about the connection, only in this case |
| Account suspended | Its own page with the reason |
| Licence under review | The waiting page |

### 3.9.3 Registration in two steps

Step 1 asks for the role, name, address, telephone number and password. Step 2 depends on the role: National ID, sex and blood type for a patient, licence number and specialty for a practitioner. An earlier version had a dead end here. The form checked required fields of the second step while the first was visible; the browser refused silently, and the button of the second step was below the visible area on small screens. Now each step validates its own fields, moves the focus to the first error, and keeps its button in view. An error of the service, such as a number that is already in use, leads back to the step that contains the field.

### 3.9.4 The assistant

The page keeps one conversation. While the answer is prepared, an animated sphere shows the state in words and form. If a rule finds a danger, the whole page changes: the number 123 can be called with one press, and the conversation stops asking questions. Without consent the assistant still answers from its rules, and the page says so.
