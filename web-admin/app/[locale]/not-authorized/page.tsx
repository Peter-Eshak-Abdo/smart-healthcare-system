import { Home, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { SwitchAccount } from '@/components/auth/SwitchAccount';
import { StatusScreen, statusPrimaryBtn } from '@/components/common/StatusScreen';
import { localePrefix } from '@/lib/auth/portal';
import { portalPath, roleInToken, SESSION_COOKIE } from '@/lib/auth/roles';

/** Only for someone who is signed in and opened a page of another role. Everybody else is sent to sign in. */
export default async function NotAuthorizedPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ reason?: string }>;
}) {
  const locale = (await params).locale === 'en' ? 'en' : 'ar';
  const { reason } = await searchParams;
  const role = roleInToken((await cookies()).get(SESSION_COOKIE)?.value);
  const blocked = reason === 'suspended' || reason === 'license';
  if (!role && !blocked) redirect(`${localePrefix(locale)}/login` as never);

  const tAuth = await getTranslations('auth');
  const tErr = await getTranslations('errors');
  const tHelp = await getTranslations('errorHelp');
  const tStatus = await getTranslations('statusPages');
  const t = await getTranslations('notAuth');

  const body =
    reason === 'suspended'
      ? `${tErr('ACCOUNT_SUSPENDED')} ${tHelp('ACCOUNT_SUSPENDED')}`
      : reason === 'license'
        ? `${tAuth('notAuthorizedLicense')} ${tHelp('LICENSE_NOT_VALID')}`
        : t('body');

  return (
    <StatusScreen
      testId="not-authorized-page"
      icon={ShieldAlert}
      tone={blocked ? 'danger' : 'info'}
      code="403"
      title={tAuth('notAuthorizedTitle')}
      body={body}
      actions={
        <>
          {role ? (
            <p data-testid="current-role" className="w-full text-sm font-bold text-foreground">
              {t('signedInAs', { role: tAuth(`roles.${role}`) })}
            </p>
          ) : null}
          {role && !blocked ? (
            <Link href={portalPath(role, locale) as never} className={statusPrimaryBtn} data-testid="go-home">
              <Home className="h-4 w-4" aria-hidden="true" />
              {t('home')}
            </Link>
          ) : null}
          <SwitchAccount />
        </>
      }
      footer={tStatus('help')}
    />
  );
}
