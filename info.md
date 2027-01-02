# SmartHealth: testing and demo guide

Everything needed to try the system by hand: links, accounts, steps for each role, and what to do before and after the defence.
Button names are written as they appear on the screen, in Arabic. **English** at the top of each page switches the language.

> **دليل سريع:** الدكتور والسكرتارية ومدير الصيدلية وموظفينها والأدمن بيدخلوا من موقع Vercel بس. المريض والصيدلي والمسعف يقدروا يدخلوا من Vercel أو Firebase أو تطبيق الأندرويد.
> لو موقع Firebase مافتحش على شبكة القاعة، استخدم Vercel. كلمة السر واحدة لكل الحسابات.

[Links](#1-links) · [Accounts](#2-accounts) · [Tests by role](#3-tests-by-role) · [Defence and operation](#4-defence-and-operation) · [Problems](#5-if-something-goes-wrong)

---

## 1. Links

| What | Address |
|---|---|
| **Web portal** (Vercel), all eight roles | https://smart-healthcare-system-web-admin.vercel.app |
| **Patient site** (Firebase): patient, pharmacist, emergency crew | https://smart-healthcare-system-cce19.web.app |
| **Android app** | https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/releases/latest/download/smarthealth.apk |
| **API** (Render) | https://smart-healthcare-system-huyh.onrender.com |
| API alive? | https://smart-healthcare-system-huyh.onrender.com/health |
| Database, cache, AI and keys ready? | https://smart-healthcare-system-web-admin.vercel.app/v1/ready |

- **Open the last link first.** The free server sleeps when nobody uses it and needs up to a minute to wake. Good answer: `"db":"ok"`.
- Some networks in Egypt cannot open `onrender.com`. That is why both sites reach the API through Vercel; only the `/health` link is affected.

### Which one for whom

| Role | Web portal (Vercel) | Patient site (Firebase) | Android app |
|---|---|---|---|
| Patient | ✅ | ✅ | ✅ best: camera, notifications, card without internet |
| Pharmacist | ✅ | ✅ | ✅ best: camera |
| Emergency crew | ✅ | ✅ | ✅ best: camera |
| Doctor, secretary | ✅ **only here** | ➡️ shows a button to the web portal | ➡️ same |
| Pharmacy manager, pharmacy staff | ✅ **only here** | ➡️ shows a button to the web portal | ➡️ same |
| Administrator | ✅ **only here** | ➡️ shows a button to the web portal | ➡️ same |

**Fallback rule:** if the patient site hangs or shows a connection error, use the web portal for that role. Some networks break connections to `*.web.app`
for minutes; Vercel is not affected. A phone as hotspot also helps.

---

## 2. Accounts

**Password of all 24 accounts: `SmartHealth@2026!`** All people and numbers are invented.

### Patients: Vercel, Firebase or Android

| Name | Email | Patient code | National ID | Good for |
|---|---|---|---|---|
| منى محمد حسن | `mona.patient@smarthealth.eg` | `SH-EG000102` | `29605121234567` | **Main demo.** O+, allergic to penicillin and peanuts, full history |
| أحمد محمود الشافعي | `ahmed.patient@smarthealth.eg` | `SH-EG000204` | `27808211910255` | A+, takes Marevan, allergic to painkillers like ibuprofen |
| فاطمة علي عبدالرحمن | `fatma.patient@smarthealth.eg` | `SH-EG000306` | `28503140110364` | B+, diabetes, no allergies |
| عمر حسن المنصوري | `omar.patient@smarthealth.eg` | `SH-EG000408` | `26511020210495` | AB+, blood pressure and asthma, allergic to ibuprofen |
| مريم يوسف صادق | `mariam.patient@smarthealth.eg` | `SH-EG000510` | `30101252110506` | O-, healthy; low iron, credit at Dr. Karim's clinic |

The patient code or National ID is what an emergency crew or a doctor asks for.

### Doctors: Vercel only

| Name | Email | Specialty | Licence |
|---|---|---|---|
| د. كريم أحمد سامي | `karim.doctor@smarthealth.eg` | Internal medicine. **Main demo**, already has access to Mona | `EG-MD-90421` |
| د. نادية محمد المنصوري | `nadia.cardio@smarthealth.eg` | Cardiology | `EG-MD-90422` |
| د. شريف خالد الشافعي | `sherif.peds@smarthealth.eg` | Children | `EG-MD-90423` |
| د. هبة طارق الخطيب | `heba.neuro@smarthealth.eg` | Neurology | `EG-MD-90424` |
| د. يوسف إبراهيم فهمي | `youssef.ortho@smarthealth.eg` | Orthopaedics | `EG-MD-90425` |

### Pharmacists: Vercel, Firebase or Android

| Name | Email | Pharmacy | Licence |
|---|---|---|---|
| د. سلمى إبراهيم حسين | `salma.pharmacist@smarthealth.eg` | الأمل المركزي، التحرير. **Main demo** | `EG-PH-40001` |
| د. عمرو مصطفى الجندي | `amr.pharmacist@smarthealth.eg` | العزبي، الإسماعيلية | `EG-PH-40002` |
| د. رانيا عادل صادق | `rania.pharmacist@smarthealth.eg` | سيف، المعادي | `EG-PH-40003` |
| د. خالد سمير رشدي | `khaled.pharmacist@smarthealth.eg` | رشدي، سموحة | `EG-PH-40004` |
| د. دينا هشام كامل | `dina.pharmacist@smarthealth.eg` | مصر، الدقي | `EG-PH-40005` |

### Secretaries, pharmacy manager and pharmacy staff: Vercel only

| Name | Email | Works for | May |
|---|---|---|---|
| نهى محمود عبد الله | `noha.secretary@smarthealth.eg` | د. كريم. **Main demo** | Queue, days off, payments. No medical record |
| هبة سعيد فؤاد | `heba.secretary@smarthealth.eg` | د. شريف | Same |
| د. هاني فتحي جرجس | `hany.manager@smarthealth.eg` | الأمل المركزي، التحرير. **Manager** | Everything in the pharmacy |
| مي أشرف السيد | `mai.staff@smarthealth.eg` | الأمل المركزي، التحرير | Orders, dispensing, stock, cash |

### Emergency crews: Vercel, Firebase or Android

| Name | Email | Unit |
|---|---|---|
| أ. طارق محمود | `tarek.paramedic@smarthealth.eg` | `AMB-ISM-01`. **Main demo** |
| أ. مصطفى سعيد | `mostafa.ems@smarthealth.eg` | `AMB-ISM-02` |
| أ. سارة علي | `sara.ems@smarthealth.eg` | `AMB-ISM-03` |

### Administrators: Vercel only

| Name | Email |
|---|---|
| مسؤول النظام الرئيسي | `admin@smarthealth.eg` |
| م. عمر الشناوي | `security.admin@smarthealth.eg` |

**Tip:** use one browser profile (or private window) per role. Two roles in one browser sign each other out.

---

## 3. Tests by role

New in version 1.5.0: section 3.17. Best order: 3.1 to 3.11 in one go takes about an hour. Tests 3.4 to 3.6 belong together, because one prescription goes through all of them.

### 3.1 Sign-up, step 1 and step 2 (both sites and the app)

1. [ ] Open the site → **اعمل حساب جديد** (Create account).
2. [ ] Choose **مريض**. Fill in name, a new email, a mobile number such as `01012345678`, and the password twice. Press **التالي**.
3. [ ] **Step 2 opens and the button إنشاء الحساب is visible.** Fill in:
   - National ID, 14 digits that fit the date of birth. For 20 May 1990 in Cairo: `290052001` and any five more digits
   - Date of birth `1990-05-20`, sex, blood type (or **مش عارف**)
4. [ ] Tick the terms → **إنشاء الحساب** → you are on the patient home page.
5. [ ] **Same email again:** sign out, repeat with that email → a clear message that the email is already registered, with a way to sign in.
6. [ ] **Staff:** repeat as **طبيب** with licence `EG-MED-12345` → page **حسابك قيد المراجعة**. Nobody from the staff gets in before an administrator approves (3.9).

### 3.2 Start page and sign-in

0. [ ] Signed out, press each of the five cards on the start page of Vercel → sign-in opens with that role already chosen, never "not allowed". After
   signing in you are in that portal. Signed in, the start page opens your own portal at once.

1. [ ] Each main account from section 2 opens its own page: patient, doctor, pharmacist, emergency, administrator.
2. [ ] Wrong password → a clear message, no technical text.
3. [ ] **نسيت كلمة السر** → type an email of your own account → a message that the link was sent.
4. [ ] Doctor or administrator on the patient site → a page with the button **افتح بوابة الويب**.
5. [ ] Signed out, open `/admin` on the web portal → sign-in, prepared for the administrator.
6. [ ] Signed in as Mona, type `/doctor` into the address → a page that says whose account is open, with a button home and one to change accounts.
7. [ ] The eye in the password field shows and hides the password. Choosing another role changes the light of the 3D picture.
8. [ ] **الإعدادات** → choose Light: the whole portal turns light, and stays so after loading the page again.

### 3.3 Patient (Mona)

**Medical card (patient site or app)**

1. [ ] Home shows the 3D card: name, code, blood type **O+**, allergies. Move the mouse over it: it tilts.
2. [ ] Tap the card → it turns and shows the emergency QR code.
3. [ ] App only: open it once with internet, then switch on flight mode → the emergency card still opens.

**Booking and double booking**

4. [ ] **الحجوزات** → search `كريم` → choose the doctor → choose a time → **أكّد الحجز** → "تم الحجز".
5. [ ] **Two people, one time:** open the same doctor as Ahmed in a second browser, and choose the same time in both *before* confirming. Confirm in the first,
   then in the second → the second gets "حد تاني لسه حاجز الميعاد ده. اختار ميعاد غيره."
6. [ ] The same patient cannot hold two visits at the same time either.
7. [ ] **إلغاء** → **أيوه، الغيه** → the time is free again.

**Other pages**

8. [ ] **أدويتي** → search `كونكور` → price in pounds → **اعرض البدايل**. Then **ضيف ميعاد دواء** → tick a dose with **أخدتها**; the ring counts it.
   **غيّر المواعيد**: every 8 or 12 hours or your own times, and how long "later" waits. The switch turns one reminder off.
   - **Android app:** press **شغّل** in the blue note and allow notifications. Set a time two minutes ahead, close the app, switch on flight mode → it still rings,
     with **أخدتها** and **فكّرني بعدين** on the notification.
   - **Website:** an open page rings by itself; a closed one only with notifications allowed and internet.
9. [ ] **الدكاترة والصلاحيات** → who has access, and who opened the record.

### 3.4 Doctor (Karim, Vercel)

**Clinic hours**

1. [ ] **العيادة** → **مواعيد العمل** → change a time → **احفظ المواعيد** → "اتحفظت." The new times appear when a patient books.
2. [ ] When a patient has booked for today and pressed **أنا وصلت**: **ابدأ الكشف** → **افتح الملف** → **خلّص**.

**Access to a patient**

3. [ ] As Mona on the web portal: home → **اطلع كود مشاركة** → password → six digits.
4. [ ] As a doctor without access, for example Nadia: **كود المريض** → `SH-EG000102` and the six digits → **افتح الملف**.

**A prescription that is stopped, and one that is signed**

5. [ ] As Karim: **المرضى** → Mona → write a complaint → **فتح مساحة الكشف**.
6. [ ] Search the diagnosis `E11` → choose it → tick **أضف للأمراض المزمنة** if it is chronic → **تثبيت التشخيص**.
7. [ ] **كتابة روشتة لهذه الزيارة** → search `Augmentin` → **red alert, the sign button is off**. Mona is allergic to penicillin.
8. [ ] **امسح الصنف** → search `Panadol` → **وقّع وأصدر الروشتة** → a number `RX-2026-…` and a paper code.

### 3.5 Pickup code (Mona)

1. [ ] **روشتاتي** → the new prescription → **كود الصرف** → password → the QR code. Nothing covers it, and it is valid for 10 minutes.
2. [ ] **اشرحلي الروشتة بالعامية** → an explanation in plain Arabic, marked as AI.

### 3.6 Pharmacist (Salma): signature and dispensing

1. [ ] App: point the camera at the QR code. Web: **امسح كود QR**, or paste the text that starts with `SH1.`
2. [ ] Without a phone: **رقم الروشتة + الكود** → the `RX-…` number and the paper code from 3.4.
3. [ ] Green seal **التوقيع سليم (Ed25519)**, and the patient's allergies on top.
4. [ ] Tick **شرحت للمريض طريقة الاستخدام والجرعة** → **تأكيد الصرف** → "تم الصرف بنجاح".
5. [ ] **Same code again** → refused: already dispensed.
6. [ ] **Forged code:** change one letter in the middle of the `SH1.` text → "الروشتة دي مش سليمة — ماتصرفهاش".

### 3.7 Emergency crew (Tarek)

1. [ ] **الرقم القومي** → `29605121234567` → blood type O+, allergies, illnesses, medicines, emergency contacts, and nothing else.
2. [ ] **كارت الطوارئ (QR)** → scan the back of Mona's card from 3.3.
3. [ ] **الوش:** first the patient registers. App: home → **سجّل بصمة الوش**; web: **الأمان وبصمة الوش** → **فعّل بصمة الوش للطوارئ**. Look straight,
   left, right. Then the crew chooses **الوش** and points the camera. A likely match still asks the crew to confirm.
4. [ ] A valid number that nobody has → "مفيش مريض مسجّل مطابق" and what to do next.
5. [ ] **اقفل جلسة الطوارئ**. Then as Mona: a notification, and the visit under **مين فتح ملفي**.

Use a volunteer who agrees, and delete the face afterwards with **امسح بيانات وشي**. No more than five searches a minute are allowed.

### 3.8 AI assistant (Mona)

1. [ ] **المساعد الذكي** → `عندي صداع خفيف من امبارح` → agree the first time → advice and a suitable specialty.
2. [ ] `صدري واجعني ودراعي الشمال منمل` → red page **اتصل بالإسعاف 123 دلوقتي** within about two seconds. This comes from rules, never from a model.
3. [ ] **Failover:** as administrator open **النظام والنسخ** → **مفاتيح الذكاء الاصطناعي**. It counts the answers from Gemini, from the second provider (Groq)
   and from the rules. When Gemini takes longer than three seconds or refuses, question 1 raises the Groq number: that is the failover, live.

### 3.9 Administrator (Vercel)

1. [ ] **الإحصائيات** → numbers, and "سلسلة التدقيق سليمة (SHA-256) ✓".
2. [ ] **المستخدمين** → the doctor from 3.1 is waiting → **توثيق الترخيص** → that doctor can sign in.
3. [ ] **النظام والنسخ** → every service with its state. The text messages service is off on purpose.
4. [ ] **Backup:** **اعمل نسخة دلوقتي** → **اختبار** → "النسخة دي ينفع نسترجعها" → **تنزيل** (asks for the password).
   "النسخة الاحتياطية هتستنى لبكرة" means that too few free reads are left today; it is made by itself the next day.
5. [ ] **Restore:** never on the live site. It is a command, practised on emulators:
   ```
   npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth     # first terminal
   npm run backup:drill -w backend-api                                                      # second terminal
   ```
   It saves, deletes everything, restores and compares every record. Real case: `docs/runbooks/backup-restore.md`.
6. [ ] **مراجعة الطوارئ** → the opening from 3.7. No page of the administrator shows a diagnosis.

### 3.10 Notifications on Android

**Not yet tried on a real phone, so test this one early**, and the medicine alarms of 3.3 with it. Automated tests cover the code, not the delivery.

**Prepare**

1. [ ] Download the APK on the phone, open it, and allow installing from this source.
2. [ ] Sign in as Mona → bell → **شغّل التنبيهات** → allow.
3. [ ] On a laptop: Karim, signed in on Vercel, with Mona's page open.

**Three states.** Each time, sign a Panadol prescription as in 3.4 and wait up to a minute.

| State of the app | Expected | Tap |
|---|---|---|
| 4. [ ] **Open** | A message inside the app, and the bell counts up | **افتح** → her record |
| 5. [ ] **In the background** (home button) | A notification of the phone | Opens her record |
| 6. [ ] **Closed** (swiped away from recent apps) | A notification of the phone | Starts the app at her record |

7. [ ] The text says "روشتة جديدة", with no medicine or name.

Do not use "Force stop" in the Android settings: Android then blocks all messages until the app is opened again. On Xiaomi, Oppo and similar phones allow
automatic start for SmartHealth.

### 3.11 A campaign from the Firebase console

Firebase console → **Messaging** → new campaign → **Firebase Notification messages**. It reaches people who signed in and allowed notifications.

1. [ ] Write the title and the text in Arabic: a campaign is not translated. Never a name, a medicine or a diagnosis.
2. [ ] **Target → Topic**: `patient` for all patients, `all` for everybody. The other groups are named like the roles, such as `pharmacist` and `doctor`.
3. [ ] **Additional options → Custom data**, each one optional:

| Key | Value | What it does |
|---|---|---|
| `show` | `card` | With the app open: a card in the middle of the page (patient site and Android), or a message that stays (portal). Without it: a line that goes away |
| `route_mobile` | `/p/medicines` | The page that opens on the patient site and Android |
| `route_web` | `/patient/medicines` | The page that opens on the portal |

4. [ ] Patient site open → the line or the card. Site closed or behind another window → a notification of the system.

- To try it on one device only, use **Send test message** with the token of that device; a topic reaches everybody in it.
- A group exists after the first person of that role has opened the site. New groups can take a day to show in the list of the console.
- Campaigns do not appear in the bell, and quiet hours do not hold them back. Messages of the system itself do both.
- **Firebase In-App messages**, the other kind in that list, work in Android and iOS apps only, never on a website, so they are not built in. The card does that job.

### 3.11 Without internet, settings and page guides (both sites and the app)

1. [ ] **Install:** Chrome or Edge offers **ثبّت التطبيق**; on iPhone: Share → Add to Home Screen. The icon is the blue shield with the pulse.
2. [ ] Sign in as Mona, open **أدويتي** once, then switch the internet off and reload → the page **من غير إنترنت** opens with the assistant, her medical card and today's medicines.
3. [ ] Ask `عندي وجع في صدري وعرقان` → red answer with 123. Ask `عندي صداع` → advice in steps. Nothing is sent anywhere.
4. [ ] Without internet, try to book or to change a reminder → "needs internet", with a button that goes on by itself when the connection is back. A dose marked as taken is kept and sent later.
5. [ ] When the daily database limit is used up, a signed-in patient still sees the last saved record, with a strip that says when it was saved.
6. [ ] ⚙️ on every page → **راحة الكبار**: large text, large buttons, no motion, and it reads messages aloud. Also text size, colours (also for colour blindness), language, voice speed and quiet hours. The choices follow the account to the other devices.
7. [ ] **شرح الصفحة (؟)** on every page → steps, a numbered picture, a short film, **اسمع الشرح**, and **وريني على الصفحة**, which walks over the real page.

### 3.12 Paying a visit with InstaPay (Mona and Noha)

Use two browser profiles. **No real money moves.** The InstaPay address of the demo does not exist; never send anything to it.

1. [ ] Mona: **الحجوزات** → book د. كريم → **ادفع** → **InstaPay** → **كمّل بالطريقة دي**. The page shows the address, the exact amount, a number `SH-PAY-…` and a clock of 30 minutes.
2. [ ] Enter any transfer number, for example `IPN12345678` → **أنا حوّلت** → the payment waits for a check.
3. [ ] Noha: **الحسابات** → **تحويلات للمراجعة** → the payment is there → **مرفوض** with a reason → Mona reads the reason and can send another number.
4. [ ] Mona sends another number → Noha: **وصل، وافق** → Mona opens **الإيصال**: both languages, print or PDF, and a QR code. Scan it: the check page says genuine and shows no patient name.
5. [ ] **Used number:** book a second visit and enter the same transfer number → refused. The administrator sees it in **المدفوعات**.
6. [ ] **Too little:** Noha writes a smaller amount in **اللي وصل فعلاً** → Mona sees what is left, and can pay it in cash.
7. [ ] **Cancel:** Mona cancels the visit more than 12 hours before → all money is shown as going back, and she chooses where: **على إنستاباي**, **رصيد** or **كاش من المكان**.

### 3.13 Ordering medicine, cash and the test company (Mona, Mai)

1. [ ] Mona: **اطلب دواك** → choose the governorate or **استخدم مكاني الحالي** → الأمل المركزي. The cart holds the medicines of her open prescriptions.
2. [ ] Press **+** above the prescribed number → a warning that the pharmacist must agree. Remove something, and add something with **ضيف حاجة تانية**.
3. [ ] **توصيل للبيت** → address and pin on the map → fee and total → **كاش** → **أكّد الطلب** → the timeline starts.
4. [ ] Mai: **الطلبات** → the order → **موافق على الكمية** if asked → **راجعت الطلب والروشتة** (now the doctor's signature is checked) → **الطلب اتجهّز** → **خرج للتوصيل** → **اتسلّم** with the cash. Mona's page follows within half a minute.
5. [ ] **Fallback:** order again and choose **Bank card** → **افتح صفحة الدفع** → the test page offers *الدفع ينجح*, *الكارت يترفض* and two kinds of *النت يقطع*.
   After "net cut", a second attempt is refused until **اسألهم تاني** has an answer.
6. [ ] **InstaPay down:** administrator → **المدفوعات** → switch InstaPay off → Mona sees that it is down and continues another way with the same payment. **Switch it on again.**
7. [ ] **Dispute:** Mona opens a paid payment → **قدّم شكوى** → Hany sees it under **شكاوى** and decides with a reason. Mai cannot close it.

### 3.14 Clinic desk (Noha and Karim)

1. [ ] Noha: **الدور** → **مريض من غير حجز**, **مندوب شركة**, **وصل**, **نادي اللي بعده**, **خليه مستعجل** (asks for a reason). Everybody's expected time changes.
2. [ ] Type `/doctor` or `/doctor/patients` into the address as Noha → refused. There is no medical record for this role.
3. [ ] **الإجازات** → close a day with bookings → **ابعتلهم ينقلوا الميعاد** or **الغي ورجّع الفلوس**.
4. [ ] Karim: **العيادة** → queue by arrival or by time, minutes for each kind of visit, price of a follow-up, InstaPay address, team.
5. [ ] Karim: a patient's page → **سجل المريض عندي** (what changed since the last visit) and **السجل الطبي الشامل** (medicines of other doctors are marked).
6. [ ] Karim: **أدويتي المفضلة** → mark medicines, add an own one → they come first when writing a prescription. The allergy check runs as before.

### 3.15 Pharmacy management and the till (Hany)

1. [ ] **المخزون** → packs, batches, dates within 30, 60 and 90 days. Load a file: **stock.csv** on the page is an example.
2. [ ] **الشيفتات** → **ابدأ الشيفت** → sell something → **سلّم الشيفت واقفل** with a counted amount that is 5 pounds short → the difference is shown.
3. [ ] **ربط الكاشير** → switch on, choose rights → **اعمل مفتاح** → copy it → **جرّب المفتاح** → "المفتاح شغال". **الغيه** → the same key is refused.
4. [ ] **ابعت تجربة** shows the signed message that a real till would get. Programmers: [docs/pharmacy_integration_api.md](docs/pharmacy_integration_api.md).

### 3.16 Profile, map and role icon (everybody)

1. [ ] **ملفي الشخصي** → photo, both names, National ID (only the last digits are shown), telephones, backup contact.
2. [ ] Address → **استخدم مكاني الحالي**, or search, or drag the pin; governorate and district are filled in. Without a Google key the map is OpenStreetMap.
3. [ ] After signing in, the icon of the browser tab and the sign in the page show the role; after signing out the general one is back.
   Android: **الإعدادات** can also change the icon on the home screen. On iPhone the icon stays the general one.

### 3.17 New in version 1.5.0

**Emergency card and 123 (Mona)**

1. [ ] Sign in, then home → **كارت الطوارئ** → blood type, allergies, illnesses, medicines, contact, National ID and a QR code.
2. [ ] Switch the internet off and open the card again → the same card at once. Scan the QR code with a normal phone camera: it shows the medical summary as text, without the National ID.
3. [ ] **اتصل بالإسعاف 123**: a phone opens its dialler with 123. **Do not press call.** A computer shows a bar with the number, a copy button and the contact.

**Follow-up visit**

4. [ ] Mona books with a doctor who never examined her → **استشارة** is off, the reason is written, and one press changes to **كشف**.
5. [ ] After a completed examination with Karim → **استشارة** is open, with the last day. Karim: **العيادة** → days (3 to 30) and number of follow-ups.

**A printed prescription that anybody can check**

6. [ ] Mona or Karim: open a prescription → print → choose A5 or A4. Scan the QR code with a phone that is not signed in → genuine or not, doctor, date, dispensed or not. No patient, no medicine.

**Measurements and lab reports (Mona)**

7. [ ] **القياسات والتحاليل** → write blood pressure and sugar → chart and level. Add a photo or PDF of a lab report → **اشرحه بكلام بسيط** (agree the first time).

**Voice, openness, devices**

8. [ ] Assistant → microphone → speak → the words appear in the field; press send. The loudspeaker under an answer reads it.
9. [ ] **الدكاترة والصلاحيات** → who opened the record, role, place, time and reason.
10. [ ] **الأمان** → **الأجهزة الداخلة على حسابك** → **خرّجه** for one, or **خرّج كل الأجهزة التانية**. That device is out at its next action.

**Administrator**

11. [ ] **المدفوعات** shows which payment company is active and which key is missing. **النظام والنسخ** → messages sent, by which service, and why one failed.

All 30 special cases and their tests: [docs/payment_edge_cases_and_stories.md](docs/payment_edge_cases_and_stories.md).

### After the tests: tidy up

```
npm run demo:clean -w backend-api               # shows what does not belong into the five patient records
npm run demo:clean -w backend-api -- --apply    # removes it
npm run demo:day -w backend-api                 # today's queue, payments, orders and shifts for every role
```
For the live site set `DEMO_API_BASE_URL=https://smart-healthcare-system-web-admin.vercel.app` and `FIREBASE_WEB_API_KEY=<public web key>` first. It withdraws added
allergies, double diagnoses and Panadol prescriptions that nobody collected. Dispensed prescriptions stay, because they are signed history.

---

## 4. Defence and operation

### ⚠️ The daily limit of the database

The free plan allows **50,000 reads a day**. When they are used up, nobody can sign in, and the sites say that the daily limit is reached.
**It starts anew at 10:00 in the morning, Cairo time.**

- [ ] **No automatic browser tests the day before the defence or on the day.** One full run costs a large part of a day.
- [ ] They never start by themselves. By hand, after 10:00, at most once a day: `gh workflow run live-e2e.yml`
- [ ] Testing by hand is fine: since version 1.2.0 a page that was open before costs almost nothing. Administrator → **النظام والنسخ** shows the reads of today.
- [ ] Only the button **Check the whole log again** on the audit page reads the whole audit log. Once is enough. In Arabic: **افحص السجل كله من جديد**.
- [ ] After a change made directly in the Firebase console, the sites may show the old value for up to 15 minutes (up to an hour when most of the daily limit is used). Restarting the API in Render shows it at once.
- [ ] No limit at all: change the project to the Blaze plan in the Firebase console (needs a payment card; the free amount stays free).

### Speed and reads since version 1.2.0

| | 1.1.0 | 1.2.0 |
|---|---|---|
| Database reads on a day with 32 visits | 34,700 | 9,557 (**72 % less**) |
| Reads of an hour without visitors | 240 | 18 |
| Script on the emergency and prescription pages | 394 and 396 KB | 272 and 297 KB |
| Wait before the second AI provider is asked | 8 to 16 s | 3 to 4.5 s |
| Android download | 86 MB | 39 MB |

How it was measured, and what we took from other projects: [docs/github_research_improvements.md](docs/github_research_improvements.md).

### Open tasks on GitHub

| Issues | What |
|---|---|
| [#77](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/77) [#78](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/78) [#79](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/79) [#80](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/80) [#81](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/81) | Before the defence: clean demo records, last live run, operation checklist, notifications on a phone, README names |
| [#82](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/82) [#83](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/83) [#84](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/84) | After it, first: one app file per processor, shorter QR codes, fixed test questions for the assistant |
| [#85](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/85) [#86](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/86) [#87](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/87) [#88](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/88) [#89](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/89) [#90](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/90) | Then: medicine interactions, FHIR export, Arabic spellings, stronger face check, speed and accessibility checks, safer builds |
| [#91](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/91) [#92](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/92) | Later: answer memory for several servers, only the texts a page shows |
| [#27](https://github.com/Peter-Eshak-Abdo/smart-healthcare-system/issues/27) | Older: Firebase Storage |

### New Gemini keys in Render

1. Make a key at https://aistudio.google.com/apikey. Several keys from different projects are better than one.
2. https://dashboard.render.com → the API service → **Environment** → `GEMINI_API_KEYS` → paste the keys separated by commas, without spaces.
3. **Save, rebuild, and deploy**. Wait until `/v1/ready` answers again, about three minutes.
4. Check: administrator → **النظام والنسخ** → **مفاتيح الذكاء الاصطناعي** shows **جاهز**, and an assistant question raises the Gemini number.

Never put a key into a file of this repository: it is public.

### Keys to paste: real payments and OneSignal

Everything works without them: online payment uses the built-in test company, and Firebase sends the messages. All keys go into **Render only** (Dashboard, service `smart-healthcare-system`, Environment, Add Environment Variable, Save). Vercel, Firebase and the app need nothing: they ask the server. Never put a key in a file of the project or in a chat.

**Paymob (card and mobile wallets).** Sign up at accept.paymob.com. Test mode works at once; real money needs Paymob's contract.

| Name in Render | Where it is in Paymob's dashboard |
|---|---|
| `PAYMENT_GATEWAY` | Type `paymob` |
| `PAYMOB_SECRET_KEY` | Settings, API Keys, Secret key (`egy_sk_test_…`) |
| `PAYMOB_PUBLIC_KEY` | The same page, Public key (`egy_pk_test_…`) |
| `PAYMOB_HMAC_SECRET` | The same page, HMAC |
| `PAYMOB_API_KEY` | The same page, API key. Optional: lets the server ask about a payment whose message was lost |
| `PAYMOB_CARD_INTEGRATION_ID` | Settings, Payment Integrations, the number of the card integration |
| `PAYMOB_WALLET_INTEGRATION_ID` | The same page, the number of the mobile wallet integration |

Then, in each integration at Paymob, set **Transaction processed callback** to `https://smart-healthcare-system-huyh.onrender.com/v1/payments/webhooks/paymob` and **Transaction response callback** to `https://smart-healthcare-system-web-admin.vercel.app/payment/callback`.

Check: sign in as administrator, Payments. "Payment company" must say **Paymob: test mode**; if a key is missing, its name is written there. To take real money, replace the two keys and the two numbers with the live ones: the page then says **Paymob: real money**. To go back at any time, set `PAYMENT_GATEWAY` to `sandbox`, or to `off`.

**InstaPay and bank transfer.** No key. In the clinic's and the pharmacy's settings, write the InstaPay address and, if you like, the payment link (`https://ipn.eg/…`) from the InstaPay app.

**OneSignal.** Create a free app at onesignal.com with two platforms:

1. **Web**, custom code: site address `https://smart-healthcare-system-web-admin.vercel.app`, service worker path `/push/onesignal/`, file `OneSignalSDKWorker.js`, scope `/push/onesignal/`.
2. **Google Android (FCM)**: upload a service account file of the Firebase project (Firebase console, Project settings, Service accounts, Generate new private key). Without this step phones stay with Firebase by themselves.

| Name in Render | Where it is in OneSignal's dashboard |
|---|---|
| `ONESIGNAL_APP_ID` | Settings, Keys & IDs, OneSignal App ID |
| `ONESIGNAL_REST_API_KEY` | The same page, REST API key (`os_v2_app_…`) |

Check: administrator, System, "Messages sent". OneSignal must be **on**. Sign in again on one device, let it receive a message, and the line says "OneSignal · 1 accepted".

**Our own web push (optional).** `npx web-push generate-vapid-keys` prints two values for `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Used when OneSignal is not set or is blocked in the browser.

### The day of the defence

- [ ] One hour before: open `/v1/ready` until all parts say `ok`
- [ ] Open both sites on the network of the room, several times. If the patient site hangs: Vercel for everything, or a phone as hotspot
- [ ] One browser profile per role, already signed in; the app installed, the emergency card opened once
- [ ] **The Android app shows black when the phone is mirrored, recorded or photographed by a screenshot.** It protects medical data on purpose. For the projector use the
      patient site in a browser, and hand the phone around or film it with a camera
- [ ] Order of the demonstration and likely questions: [docs/HANDOFF.md](docs/HANDOFF.md), section 6

### After the defence: change the public passwords

The demo password is public, administrators included. With the live values in `backend-api/.env` (details: [AI_HANDOFF.md](AI_HANDOFF.md), section 9), in Git Bash:

```bash
npm run demo:accounts -w backend-api        # only counts the accounts

DEMO_NEW_PASSWORD='<at least 12 characters>' SEED_CONFIRM_PROJECT=smart-healthcare-system-cce19 \
  npm run demo:accounts -w backend-api -- --rotate --apply
```
In PowerShell:
```powershell
$env:DEMO_NEW_PASSWORD='<at least 12 characters>'; $env:SEED_CONFIRM_PROJECT='smart-healthcare-system-cce19'
npm run demo:accounts -w backend-api -- --rotate --apply
```
Everybody is signed out, and the accounts left by the browser tests are closed. Close them all instead with `--disable --apply`; this needs an administrator account of your own.

---

## 5. If something goes wrong

| You see | Reason | Do this |
|---|---|---|
| "النظام وصل لحد الاستخدام اليومي" or sign-in fails for everybody | Daily database limit | Wait until 10:00, or Blaze plan |
| First page takes up to a minute | The free server was asleep | Open `/v1/ready` and wait |
| Patient site does not load, connection error | The network breaks `*.web.app` | Use the web portal or a hotspot |
| `/health` does not open | The network blocks `onrender.com` | Use `/v1/ready` on Vercel |
| "محاولات كتير" | More than ten sign-ins or five emergency searches in a minute | Wait one minute |
| No free times for a doctor | Clinic hours: Sunday to Thursday 17:00–21:00, Saturday 10:00–14:00 | Choose another day, or set hours as in 3.4 |
| Mirrored phone or screenshot is black | Protection of medical data in the app | Show the patient site in a browser |
| "App not installed" on Android | An older copy with another signature | Remove the old app, install again |
| No notification or medicine alarm | Not allowed, battery saver, or force-stopped | See 3.10 |
| A strip says "saved copy" | The server or database does not answer | The copy is real but may be old. It goes away by itself |
| An old version after an update | The browser still shows the kept copy | Reload once more |

Test evidence: [docs/qa_e2e_report.md](docs/qa_e2e_report.md) · Current state and limits: [docs/HANDOFF.md](docs/HANDOFF.md)
