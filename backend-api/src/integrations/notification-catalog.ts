export type Locale = 'ar' | 'en';
type Copy = Record<Locale, { title: string; body: string }>;

/** Pages a notification can open. The hash router of the mobile app adds `/#` itself. */
const ROUTES = {
  appointments: { web: '/patient/appointments', mobile: '/p/appointments' },
  prescriptions: { web: '/patient/prescriptions', mobile: '/p/history' },
  medicines: { web: '/patient/medicines', mobile: '/p/medicines' },
  access: { web: '/patient/access', mobile: '/p/profile' },
  clinic: { web: '/doctor/clinic', mobile: '/web-only' },
  payments: { web: '/patient/payments', mobile: '/p/payments' },
  orders: { web: '/patient/orders', mobile: '/p/orders' },
  // One address for doctors and secretaries; the page sends each to their own desk.
  desk: { web: '/desk', mobile: '/web-only' },
  pharmacyDesk: { web: '/pharmacy/payments', mobile: '/web-only' },
  pharmacyOrders: { web: '/pharmacy/orders', mobile: '/web-only' },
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
  follow_up_reminder: {
    route: 'appointments',
    copy: {
      ar: { title: 'ميعاد الاستشارة قرّب', body: 'عندك استشارة قريب. جهّز التحاليل اللي الدكتور طلبها.' },
      en: { title: 'Upcoming follow-up', body: 'You have a follow-up visit soon. Have any tests the doctor asked for ready.' },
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
  appointment_must_move: {
    route: 'appointments',
    urgent: true,
    copy: {
      ar: { title: 'لازم تغيّر ميعادك', body: 'العيادة هتقفل في يوم ميعادك. افتح سمارت هيلث واختار ميعاد تاني أو رجّع فلوسك.' },
      en: { title: 'Please move your appointment', body: 'The clinic is closed on your day. Open SmartHealth to choose another time or get your money back.' },
    },
  },
  payment_confirmed: {
    route: 'payments',
    copy: {
      ar: { title: 'الدفع اتأكد', body: 'وصلنا المبلغ. الإيصال موجود في سمارت هيلث.' },
      en: { title: 'Payment confirmed', body: 'Your payment was received. The receipt is in SmartHealth.' },
    },
  },
  payment_partial: {
    route: 'payments',
    urgent: true,
    copy: {
      ar: { title: 'باقي جزء من المبلغ', body: 'المبلغ اللي وصل أقل من المطلوب. افتح سمارت هيلث عشان تكمّل الباقي.' },
      en: { title: 'Part of the amount is missing', body: 'Less than the full amount arrived. Open SmartHealth to pay the rest.' },
    },
  },
  payment_failed: {
    route: 'payments',
    urgent: true,
    copy: {
      ar: { title: 'الدفع ما تمّش', body: 'عملية الدفع ما اتقبلتش. افتح سمارت هيلث عشان تعرف السبب وتجرّب تاني.' },
      en: { title: 'Payment not accepted', body: 'Your payment was not accepted. Open SmartHealth to see why and try again.' },
    },
  },
  payment_expired: {
    route: 'payments',
    copy: {
      ar: { title: 'وقت الدفع خلص', body: 'وقت الدفع انتهى. لو كنت حوّلت فعلاً، ابعت رقم التحويل من سمارت هيلث.' },
      en: { title: 'Payment time is over', body: 'The payment window has closed. If you already sent the money, send the reference in SmartHealth.' },
    },
  },
  refund_started: {
    route: 'payments',
    copy: {
      ar: { title: 'استرداد مبلغ', body: 'بدأنا نرجّعلك مبلغ. افتح سمارت هيلث عشان تتابع أو تختار طريقة الاسترداد.' },
      en: { title: 'Refund started', body: 'A refund was started. Open SmartHealth to follow it or choose how to get it.' },
    },
  },
  refund_done: {
    route: 'payments',
    copy: {
      ar: { title: 'المبلغ رجعلك', body: 'استرداد المبلغ خلص. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Refund sent', body: 'Your refund was sent. Open SmartHealth for details.' },
    },
  },
  payment_to_verify: {
    route: 'desk',
    copy: {
      ar: { title: 'تحويل مستني تأكيد', body: 'فيه مريض بعت إثبات تحويل. راجعه وأكّده.' },
      en: { title: 'Transfer to check', body: 'A patient sent proof of a transfer. Please check it.' },
    },
  },
  payment_disputed: {
    route: 'desk',
    urgent: true,
    copy: {
      ar: { title: 'شكوى على عملية دفع', body: 'فيه مريض فتح شكوى على عملية دفع. راجع التفاصيل.' },
      en: { title: 'Payment dispute', body: 'A patient opened a dispute about a payment. Please review it.' },
    },
  },
  payment_to_verify_pharmacy: {
    route: 'pharmacyDesk',
    copy: {
      ar: { title: 'تحويل مستني تأكيد', body: 'فيه طلب مستني تأكيد التحويل. راجعه وأكّده.' },
      en: { title: 'Transfer to check', body: 'An order is waiting for its transfer to be checked.' },
    },
  },
  payment_disputed_pharmacy: {
    route: 'pharmacyDesk',
    urgent: true,
    copy: {
      ar: { title: 'شكوى على عملية دفع', body: 'فيه عميل فتح شكوى على عملية دفع. راجع التفاصيل.' },
      en: { title: 'Payment dispute', body: 'A customer opened a dispute about a payment. Please review it.' },
    },
  },
  order_new: {
    route: 'pharmacyOrders',
    copy: {
      ar: { title: 'طلب جديد', body: 'وصل طلب جديد للصيدلية.' },
      en: { title: 'New order', body: 'A new order arrived at the pharmacy.' },
    },
  },
  order_progress: {
    route: 'orders',
    copy: {
      ar: { title: 'طلبك اتحرك', body: 'حالة طلبك من الصيدلية اتغيّرت. افتح سمارت هيلث عشان تتابعه.' },
      en: { title: 'Order update', body: 'Your pharmacy order moved on. Open SmartHealth to follow it.' },
    },
  },
  order_on_the_way: {
    route: 'orders',
    copy: {
      ar: { title: 'طلبك في الطريق', body: 'المندوب خرج بطلبك. خلّي تليفونك جنبك.' },
      en: { title: 'Order on the way', body: 'The courier has left with your order. Please keep your phone near you.' },
    },
  },
  order_delivered: {
    route: 'orders',
    copy: {
      ar: { title: 'الطلب وصل', body: 'طلبك اتسلّم. الإيصال موجود في سمارت هيلث.' },
      en: { title: 'Order delivered', body: 'Your order was delivered. The receipt is in SmartHealth.' },
    },
  },
  order_delivery_failed: {
    route: 'orders',
    urgent: true,
    copy: {
      ar: { title: 'معرفناش نوصلّك', body: 'المندوب ما قدرش يوصل لك. افتح سمارت هيلث عشان تشوف ميعاد المحاولة الجاية.' },
      en: { title: 'We could not reach you', body: 'The courier could not reach you. Open SmartHealth to see when the next attempt is.' },
    },
  },
  order_cancelled: {
    route: 'orders',
    copy: {
      ar: { title: 'الطلب اتلغى', body: 'طلبك من الصيدلية اتلغى. افتح سمارت هيلث للتفاصيل.' },
      en: { title: 'Order cancelled', body: 'Your pharmacy order was cancelled. Open SmartHealth for details.' },
    },
  },
  order_substitute: {
    route: 'orders',
    urgent: true,
    copy: {
      ar: { title: 'سؤال من الصيدلية', body: 'الصيدلية بتقترح بديل بنفس المادة الفعالة. افتح سمارت هيلث عشان توافق أو ترفض.' },
      en: { title: 'Question from the pharmacy', body: 'The pharmacy suggests an equivalent medicine. Open SmartHealth to accept or refuse.' },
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
