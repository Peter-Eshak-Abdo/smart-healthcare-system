import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Activity, CalendarClock, Building2, ClipboardList, Stethoscope, Pill, UserRound } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { InstallBanner } from '@/components/pwa/InstallApp';
import { portalLoginHref } from '@/lib/auth/roles';
import { MedicalIdCard3D } from '@/components/three/MedicalIdCard3D';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isEn = locale === 'en';
  const prefix = isEn ? '/en' : '';
  const tApp = await getTranslations('app');
  const tNavDoc = await getTranslations('nav.doctor');
  const tNavPh = await getTranslations('nav.pharmacy');
  const tNavEr = await getTranslations('nav.er');
  const tNavAdm = await getTranslations('nav.admin');
  const tAuth = await getTranslations('auth');

  const portals = [
    {
      role: 'patient' as const,
      title: isEn ? 'Patient portal' : 'بوابة المريض',
      badge: isEn ? 'My record' : 'ملفي الطبي',
      description: isEn
        ? 'See your record and prescriptions, book a visit, follow your medicines, and decide who may open your file.'
        : 'شوف ملفك وروشتاتك، احجز كشف، تابع مواعيد دواك، وقرّر مين يفتح ملفك.',
      icon: UserRound,
    },
    {
      role: 'doctor' as const,
      title: isEn ? 'Doctor portal' : 'بوابة الدكتور والعيادات',
      badge: tNavDoc('dashboard'),
      description: isEn
        ? 'Open a patient’s file with a share code, record the visit, check medicines for danger, and sign prescriptions.'
        : 'افتح ملفات المرضى بكود المشاركة، وثّق الكشف، افحص التفاعلات الدوائية، ووقّع الروشتات إلكترونياً.',
      icon: Stethoscope,
    },
    {
      role: 'secretary' as const,
      title: isEn ? 'Clinic desk' : 'مكتب العيادة والسكرتارية',
      badge: isEn ? 'Queue and payments' : 'الدور والحسابات',
      description: isEn
        ? 'Run the queue, take walk-in patients, check transfers, collect cash and close days off. No medical records.'
        : 'نظّم الدور، ضيف مريض من غير حجز، راجع التحويلات، استلم الكاش، واقفل أيام الإجازات. من غير ملفات طبية.',
      icon: CalendarClock,
    },
    {
      role: 'pharmacist' as const,
      title: isEn ? 'Pharmacy portal' : 'بوابة الصيدلية وصرف الدواء',
      badge: tNavPh('verify'),
      description: isEn
        ? 'Check that a prescription is genuine and record what was dispensed. Orders, stock, shifts and the team are here too.'
        : 'اتأكد من توقيع الروشتة وسجّل الصرف. وهنا كمان الطلبات والمخزون والشيفتات والفريق.',
      icon: Pill,
    },
    {
      role: 'paramedic' as const,
      title: isEn ? 'Emergency console' : 'وحدة الطوارئ',
      badge: tNavEr('console'),
      description: isEn
        ? 'Identify a patient by face, emergency card or National ID, and see only the critical facts.'
        : 'دخول طوارئ سريع بالوجه أو كارت الطوارئ أو الرقم القومي لعرض الملف الحرج فقط.',
      icon: Activity,
    },
    {
      role: 'admin' as const,
      title: isEn ? 'Administration and audit' : 'لوحة الإدارة وسجل الرقابة',
      badge: tNavAdm('overview'),
      description: isEn
        ? 'Review licences, facilities, the audit log, emergency openings, system health and backups. No medical data.'
        : 'إدارة تراخيص الطاقم الطبي، اعتماد الصلاحيات، المنشآت، وفحص سلامة سجل التدقيق.',
      icon: Building2,
    },
  ];

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between gap-10 px-6 pb-24 pt-12">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div className="flex items-center gap-3">
          <LogoMark variant="dark" size={44} />
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">{tApp('name')}</h1>
            <p className="text-sm text-muted-foreground">{tApp('tagline')}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={(isEn ? '/' : '/en') as never}
            className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            {isEn ? 'العربية' : 'English'}
          </Link>
          <Link
            data-guide="sign-in"
            href={`${prefix}/login` as never}
            className="rounded-xl bg-primary px-5 py-2 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-95"
          >
            {tAuth('signIn')}
          </Link>
        </div>
      </header>

      <section className="grid items-center gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <span className="sh-glass inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-brand-cyan">
            <ClipboardList className="h-3.5 w-3.5" />
            {isEn ? 'You decide who opens your file' : 'إنت اللي بتقرّر مين يفتح ملفك'}
          </span>
          <h2 className="text-3xl font-extrabold leading-tight text-foreground sm:text-4xl">
            {isEn
              ? 'One medical record, signed prescriptions and help in an emergency'
              : 'ملف طبي واحد، روشتات موقّعة رقمياً، ومساعدة وقت الطوارئ'}
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground">
            {isEn
              ? 'Doctors and pharmacists work only after their licence is reviewed, and every opening of a file is written in a log that shows any change.'
              : 'الدكتور والصيدلي بيشتغلوا بعد مراجعة الترخيص، وكل فتح لملف بيتسجّل في سجل بيكشف أي تعديل.'}
          </p>
          <Link
            data-guide="sign-up"
            href={`${prefix}/register` as never}
            className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-95"
          >
            {tAuth('createAccount')}
          </Link>
        </div>
        <div className="lg:col-span-5">
          <WidgetBoundary fallback={null}><MedicalIdCard3D
            fullName={isEn ? 'SmartHealth Clinical ID' : 'هوية سمارت هيلث'}
            mrn="SH-EG-000102"
            bloodType="O+"
            allergies={[isEn ? 'Verified Emergency Card' : 'بطاقة طوارئ موثّقة']}
          /></WidgetBoundary>
        </div>
      </section>

      <section data-guide="portals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {portals.map((portal, i) => {
          const Icon = portal.icon;
          return (
            <Link
              key={portal.role}
              href={portalLoginHref(portal.role, isEn ? 'en' : 'ar') as never}
              data-testid={`portal-${portal.role}`}
              className="group sh-glass sh-tilt sh-bento-enter rounded-2xl p-6"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  {portal.badge}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-bold text-foreground group-hover:text-primary">
                {portal.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {portal.description}
              </p>
            </Link>
          );
        })}
      </section>
      <InstallBanner />
    </main>
  );
}
