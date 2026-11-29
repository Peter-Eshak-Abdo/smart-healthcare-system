import { ArrowRight, LogIn, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { StatusScreen, statusPrimaryBtn, statusSecondaryBtn } from '@/components/common/StatusScreen';

export default async function NotAuthorizedPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ reason?: string }>;
}) {
  const { locale } = await params;
  const { reason } = await searchParams;
  const prefix = locale === 'en' ? '/en' : '';
  const tAuth = await getTranslations('auth');
  const tCommon = await getTranslations('nav.common');
  const tErr = await getTranslations('errors');
  const tHelp = await getTranslations('errorHelp');
  const tStatus = await getTranslations('statusPages');

  const body =
    reason === 'suspended'
      ? `${tErr('ACCOUNT_SUSPENDED')} ${tHelp('ACCOUNT_SUSPENDED')}`
      : reason === 'license'
        ? `${tAuth('notAuthorizedLicense')} ${tHelp('LICENSE_NOT_VALID')}`
        : tHelp('category.forbidden');

  return (
    <StatusScreen
      testId="not-authorized-page"
      icon={ShieldAlert}
      tone="danger"
      code="403"
      title={tAuth('notAuthorizedTitle')}
      body={body}
      actions={
        <>
          <Link href={`${prefix}/login` as never} className={statusPrimaryBtn}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {tAuth('signIn')}
          </Link>
          <Link href={(prefix || '/') as never} className={statusSecondaryBtn}>
            <ArrowRight className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" aria-hidden="true" />
            {tCommon('back')}
          </Link>
        </>
      }
      footer={tStatus('help')}
    />
  );
}
