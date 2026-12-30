export type Locale = 'ar' | 'en';
type Copy = Record<Locale, { title: string; body: string }>;

/** Pages a notification can open. The hash router of the mobile app adds `/#` itself. */
const ROUTES = {
  appointments: { web: '/patient/appointments', mobile: '/p/appointments' },
  prescriptions: { web: '/patient/prescriptions', mobile: '/p/history' },
  medicines: { web: '/patient/medicines', mobile: '/p/medicines' },
  access: { web: '/patient/access', mobile: '/p/profile' },
  clinic: { web: '/doctor/clinic', mobile: '/web-only' },
  approvals: { web: '/admin/users', mobile: '/web-only' },
  home: { web: '/', mobile: '/' },
} as const;

interface Entry {
  route: keyof typeof ROUTES;
  copy: Copy;
  /** Shown in red, because the patient may have to act. */
  urgent?: true;
}

/**
 * Every notification the platform can send. The text never contains PHI: no names, diagnoses, drugs or
 * doses, because it shows on a locked screen. The apps open the page, and the page asks for sign-in.
 */
const CATALOG: Record<string, Entry> = {
  emergency_break_glass: {
    route: 'access',
    urgent: true,
    copy: {
      ar: { title: 'تنبيه أمان', body: 'تم الاطلاع على ملفك الطبي في حالة طوارئ. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Security alert', body: 'Your medical profile was accessed in an emergency. Open SmartHealth for details.' },
    },
  },
  emergency_profile_accessed: {
    route: 'access',
    urgent: true,
    copy: {
      ar: { title: 'تنبيه أمان', body: 'تم الاطلاع على ملفك الطبي للطوارئ. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Security alert', body: 'Your emergency medical profile was accessed. Open SmartHealth for details.' },
    },
  },
  rx_issued: {
    route: 'prescriptions',
    copy: {
      ar: { title: 'روشتة جديدة', body: 'الدكتور كتبلك روشتة جديدة موقّعة. افتح سمارت هيلث عشان تشوفها.' },
      en: { title: 'New prescription', body: 'Your doctor issued a signed prescription. Open SmartHealth to see it.' },
    },
  },
  rx_cancelled: {
    route: 'prescriptions',
    copy: {
      ar: { title: 'روشتة اتلغت', body: 'الدكتور لغى روشتة أو جزء منها. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Prescription cancelled', body: 'Your doctor cancelled a prescription or part of it. Open SmartHealth for details.' },
    },
  },
  rx_dispensed: {
    route: 'prescriptions',
    copy: {
      ar: { title: 'الروشتة اتصرفت', body: 'روشتتك اتصرفت. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Prescription dispensed', body: 'Your prescription has been dispensed. Open SmartHealth for details.' },
    },
  },
  doctor_grant_activated: {
    route: 'access',
    copy: {
      ar: { title: 'إذن وصول جديد', body: 'دكتور فتح ملفك بإذن منك. افتح سمارت هيلث لو مش انت اللي وافقت.' },
      en: { title: 'New access grant', body: 'A doctor access grant was activated on your account.' },
    },
  },
  access_grant_created: {
    route: 'access',
    copy: {
      ar: { title: 'إذن وصول جديد', body: 'تم تفعيل إذن وصول لدكتور على حسابك.' },
      en: { title: 'New access grant', body: 'A doctor access grant was activated on your SmartHealth account.' },
    },
  },
  appointment_booked: {
    route: 'appointments',
    copy: {
      ar: { title: 'الحجز اتأكد', body: 'ميعاد الكشف اتحجز. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Appointment booked', body: 'Your appointment is confirmed. Open SmartHealth for details.' },
    },
  },
  appointment_reminder: {
    route: 'appointments',
    copy: {
      ar: { title: 'ميعادك قرّب', body: 'عندك كشف قريب. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Upcoming appointment', body: 'You have an appointment soon. Open SmartHealth for details.' },
    },
  },
  appointment_cancelled_by_clinic: {
    route: 'appointments',
    urgent: true,
    copy: {
      ar: { title: 'الحجز اتلغى', body: 'العيادة لغت ميعادك. افتح سمارت هيلث واحجز ميعاد تاني.' },
      en: { title: 'Appointment cancelled', body: 'The clinic cancelled your appointment. Open SmartHealth to book another.' },
    },
  },
  appointment_new: {
    route: 'clinic',
    copy: {
      ar: { title: 'حجز جديد', body: 'اتحجز ميعاد جديد في عيادتك.' },
      en: { title: 'New booking', body: 'A new appointment was booked at your clinic.' },
    },
  },
  appointment_moved: {
    route: 'clinic',
    copy: {
      ar: { title: 'ميعاد اتغيّر', body: 'مريض غيّر ميعاد الكشف. راجع جدول العيادة.' },
      en: { title: 'Appointment moved', body: 'A patient moved an appointment. Check your clinic list.' },
    },
  },
  appointment_cancelled_by_patient: {
    route: 'clinic',
    copy: {
      ar: { title: 'حجز اتلغى', body: 'مريض لغى ميعاد الكشف، والميعاد بقى فاضي.' },
      en: { title: 'Booking cancelled', body: 'A patient cancelled an appointment, so the slot is free again.' },
    },
  },
  medication_reminder: {
    route: 'medicines',
    copy: {
      ar: { title: 'ميعاد الدواء', body: 'جه ميعاد جرعتك. افتح سمارت هيلث عشان تشوفها وتسجلها.' },
      en: { title: 'Medicine time', body: 'A dose is due. Open SmartHealth to see it and mark it.' },
    },
  },
  account_waiting: {
    route: 'approvals',
    copy: {
      ar: { title: 'حساب مستني موافقة', body: 'فيه حساب طاقم طبي جديد مستني مراجعة الترخيص.' },
      en: { title: 'Account waiting for approval', body: 'A new staff account is waiting for its licence review.' },
    },
  },
  account_approved: {
    route: 'home',
    copy: {
      ar: { title: 'حسابك اتفعّل', body: 'تمت الموافقة على ترخيصك. تقدر تبدأ تستخدم سمارت هيلث.' },
      en: { title: 'Account approved', body: 'Your licence was approved. You can start using SmartHealth.' },
    },
  },
  account_licence_changed: {
    route: 'home',
    urgent: true,
    copy: {
      ar: { title: 'حالة الترخيص اتغيّرت', body: 'الإدارة غيّرت حالة ترخيصك. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Licence status changed', body: 'An administrator changed your licence status. Open SmartHealth for details.' },
    },
  },
};

const FALLBACK: Entry = {
  route: 'home',
  copy: {
    ar: { title: 'سمارت هيلث', body: 'عندك إشعار أمان جديد. افتح التطبيق.' },
    en: { title: 'SmartHealth', body: 'SmartHealth security notification' },
  },
};

const entry = (template: string): Entry => CATALOG[template] ?? FALLBACK;

export const NOTIFICATION_TEMPLATES = Object.keys(CATALOG);
export const renderCopy = (template: string, locale: Locale) => entry(template).copy[locale];
export const routeOf = (template: string) => ROUTES[entry(template).route];

/** What the inbox needs to show one notification in either language. */
export function describe(template: string) {
  const { copy, urgent } = entry(template);
  return {
    title: { ar: copy.ar.title, en: copy.en.title },
    body: { ar: copy.ar.body, en: copy.en.body },
    route: routeOf(template),
    urgent: urgent ?? false,
  };
}
