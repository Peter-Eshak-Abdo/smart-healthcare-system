import { Compass, Home, LogIn } from 'lucide-react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { StatusScreen, statusPrimaryBtn, statusSecondaryBtn } from '@/components/common/StatusScreen';

export default async function NotFoundPage() {
  const locale = await getLocale();
  const prefix = locale === 'en' ? '/en' : '';
  const t = await getTranslations('statusPages');

  return (
    <StatusScreen
      testId="not-found-page"
      icon={Compass}
      tone="info"
      code="404"
      title={t('notFound.title')}
      body={t('notFound.body')}
      tipsTitle={t('tipsTitle')}
      tips={t.raw('notFound.tips') as string[]}
      actions={
        <>
          <Link href={(prefix || '/') as never} className={statusPrimaryBtn}>
            <Home className="h-4 w-4" aria-hidden="true" />
            {t('notFound.home')}
          </Link>
          <Link href={`${prefix}/login` as never} className={statusSecondaryBtn}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {t('notFound.login')}
          </Link>
        </>
      }
      footer={t('help')}
    />
  );
}
