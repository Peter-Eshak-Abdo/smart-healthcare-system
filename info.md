للدكتور والأدمن: ادخل دايماً من Vercel (Web Admin).
للمريض والصيدلي والمسعف: يشتغلوا على التلاتة (والـ APK هو الأفضل على الموبايل عشان الكاميرا والـ Offline Emergency Card).

---

| الدور (Role)               | حساب تجريبي (من `DEMO-ACCOUNTS.md`) | Web Admin (Vercel)               | Flutter Web (Firebase)       | Android APK                     |
| -------------------------- | ----------------------------------- | -------------------------------- | ---------------------------- | ------------------------------- |
| مريض (`patient`)           | `mona.patient@smarthealth.eg`       | ✅ يدخل → `/patient`             | ✅ يدخل → Patient Home       | ✅ يدخل + بطاقة أوفلاين وكاميرا |
| صيدلي (`pharmacist`)       | `salma.pharmacist@smarthealth.eg`   | ✅ يدخل → `/pharmacy`            | ✅ يدخل → مسح وصرف الروشتة   | ✅ يدخل + مسح QR بالكاميرا      |
| مسعف / طوارئ (`paramedic`) | `tarek.paramedic@smarthealth.eg`    | ✅ يدخل → `/er` (وضع Sunlight)   | ✅ يدخل → مسح الطوارئ السريع | ✅ يدخل + مسح QR بالكاميرا      |
| دكتور (`doctor`)           | `karim.doctor@smarthealth.eg`       | ✅ يدخل → `/doctor`              | ❌ ممنوع → شاشة `Web Only`   | ❌ ممنوع → شاشة `Web Only`      |
| أدمن (`admin`)             | `admin@smarthealth.eg`              | ✅ يدخل → `/admin` (الـ 6 صفحات) | ❌ ممنوع → شاشة `Web Only`   | ❌ ممنوع → شاشة `Web Only`      |

---

| المنصة                                       | التقنية والاستضافة               | معمول لمين وليه؟                                                                                                                  |
| -------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| smart-healthcare-system-web-admin.vercel.app | Next.js 16 على Vercel            | البوابة الكاملة على الويب (لابتوب / تابلت / موبايل): شغل العيادات والروشتات والملف الكامل وإدارة النظام والـ Console              |
| smart-healthcare-system-cce19.web.app        | Flutter Web على Firebase Hosting | نسخة الويب من تطبيق الموبايل (PWA): للمريض والمسعف والصيدلي من أي متصفح من غير ما يثبّت حاجة                                      |
| `smarthealth.apk` (GitHub Release v1.0.1)    | Flutter Android Native (79.7 MB) | نفس تطبيق Flutter بس متثبّت Native على أندرويد: كاميرا أسرع للمسح، تخزين مشفّر محلي (Hive)، وبطاقة طوارئ أوفلاين حقيقية من غير نت |
