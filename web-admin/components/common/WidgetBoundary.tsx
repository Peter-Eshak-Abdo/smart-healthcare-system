'use client';

import { RefreshCw, TriangleAlert } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Component, type ReactNode } from 'react';
import { BTN_SECONDARY } from '@/components/common/controls';

function Stopped({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('boundary');
  const prefix = useLocale() === 'en' ? '/en' : '';
  return (
    <div role="alert" data-testid="widget-stopped" className="rounded-2xl border border-warning/40 bg-warning-surface p-4 text-sm">
      <p className="flex items-center gap-2 font-bold text-foreground">
        <TriangleAlert className="h-4 w-4 text-warning" aria-hidden="true" />
        {t('title')}
      </p>
      <p className="mt-1 text-muted-foreground">{t('body')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onRetry} className={BTN_SECONDARY}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t('retry')}
        </button>
        <a href={`${prefix}/offline`} className={BTN_SECONDARY}>{t('offline')}</a>
      </div>
    </div>
  );
}

/** Around the camera, the assistant, 3D pictures and charts: when one of them breaks, the page around it lives on. */
export class WidgetBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    // The name only: a message may contain something about the patient.
    console.warn('[Widget]', error.name);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback ?? <Stopped onRetry={() => this.setState({ failed: false })} />;
  }
}
