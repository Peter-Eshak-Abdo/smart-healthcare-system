import { getTranslations } from 'next-intl/server';
import { LegalPage } from '@/components/legal/LegalPage';

export async function generateMetadata() {
  const t = await getTranslations('legal');
  return { title: `${t('terms.title')} · SmartHealth` };
}

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <LegalPage doc="terms" locale={locale} />;
}
