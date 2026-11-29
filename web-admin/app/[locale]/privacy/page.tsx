import { getTranslations } from 'next-intl/server';
import { LegalPage } from '@/components/legal/LegalPage';

export async function generateMetadata() {
  const t = await getTranslations('legal');
  return { title: `${t('privacy.title')} · SmartHealth` };
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <LegalPage doc="privacy" locale={locale} />;
}
