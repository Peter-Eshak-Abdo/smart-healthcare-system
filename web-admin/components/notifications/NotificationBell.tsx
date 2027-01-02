'use client';

import type {
  NotificationDto,
  NotificationsResponseSchema,
  NotificationsUnreadResponseSchema,
} from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { announceChange } from '@/lib/api/changes';
import { apiFetch } from '@/lib/api/client';
import { formatCairoDateTime } from '@/lib/format/date';
import { PUSH_ARRIVED } from '@/lib/notifications/onesignal';
import { linkPush, pushState, type PushState } from '@/lib/notifications/push';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';

type Inbox = z.infer<typeof NotificationsResponseSchema>;
type Unread = z.infer<typeof NotificationsUnreadResponseSchema>;

const UNREAD = ['notifications', 'unread'];
const LIST = ['notifications', 'list'];
const POLL_MS = 45_000;
const TOAST_MS = 9_000;

/** What the corner message needs. A campaign of the Firebase console has no entry in the inbox, so it has no id. */
type Toast = Pick<NotificationDto, 'title' | 'body' | 'urgent'> & { id?: string; route: { web: string }; stays?: boolean };

interface PushEvent {
  type?: string;
  route?: string;
  notification_id?: string;
  isFirebaseMessaging?: boolean;
  notification?: { title?: string; body?: string };
  data?: Record<string, string>;
}

/** Null for messages of the API: the inbox has those, in both languages. */
export function campaignToast({ notification, data = {} }: PushEvent): Toast | null {
  const [title, body] = [notification?.title?.trim() ?? '', notification?.body?.trim() ?? ''];
  if (data.notification_id || (!title && !body)) return null;
  const route = data.route_web ?? '';
  return {
    title: { ar: title, en: title },
    body: { ar: body, en: body },
    route: { web: /^\/(?![/\\])/.test(route) ? route : '/' },
    urgent: false,
    stays: data.show === 'card',
  };
}

/**
 * The bell in the header: unread count, the list, a toast for new messages, and the switch for push.
 * It also works when push is off or blocked, because it asks the API every 45 seconds.
 */
export function NotificationBell() {
  const locale = useLocale() as 'ar' | 'en';
  const t = useTranslations('notifications');
  const router = useRouter();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [push, setPush] = useState<PushState>('unsupported');
  const [linking, setLinking] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const lastCount = useRef<number | null>(null);

  const unread = useQuery({
    queryKey: UNREAD,
    queryFn: () => apiFetch<Unread>('/v1/notifications/unread-count', { locale }),
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
  });
  const loadList = useCallback(() => apiFetch<Inbox>('/v1/notifications', { locale }), [locale]);
  const list = useQuery({ queryKey: LIST, queryFn: loadList, enabled: open });
  const count = unread.data?.unread_count ?? 0;

  const markRead = useMutation({
    mutationFn: (ids?: string[]) =>
      apiFetch<Unread>('/v1/notifications/read', { method: 'POST', locale, body: ids ? { ids } : {} }),
    onSuccess: (data) => {
      lastCount.current = data.unread_count;
      client.setQueryData(UNREAD, data);
      void client.invalidateQueries({ queryKey: LIST });
    },
  });
  const { mutate: mark } = markRead;

  const go = useCallback(
    (route: string, id?: string) => {
      setOpen(false);
      setToast(null);
      if (id) mark([id]);
      if (route !== '/') router.push(`${locale === 'ar' ? '' : '/en'}${route}` as never);
    },
    [locale, mark, router],
  );

  // A higher count than before means something new arrived: show the newest one.
  useEffect(() => {
    if (unread.data === undefined) return;
    const before = lastCount.current;
    lastCount.current = count;
    if (before === null || count <= before) return;
    // Somebody did something for this user, such as a new prescription: the pages behind may be old.
    announceChange();
    void client.invalidateQueries({ queryKey: LIST });
    let current = true;
    loadList()
      .then((inbox) => current && setToast(inbox.data.find((n) => n.read_at === null) ?? null))
      .catch(() => undefined); // The badge already shows that there is something new.
    return () => {
      current = false;
    };
  }, [client, count, loadList, unread.data]);

  useEffect(() => {
    if (!toast || toast.stays) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Signed in and already allowed: refresh the token, which Firebase changes from time to time.
  useEffect(() => {
    setPush(pushState());
    linkPush({ ask: false }).then(setPush).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as PushEvent | null;
      if (data?.isFirebaseMessaging) {
        const campaign = campaignToast(data);
        if (campaign) setToast(campaign);
        else void client.invalidateQueries({ queryKey: UNREAD });
      }
      if (data?.type === 'sh-open' && data.route) go(data.route, data.notification_id);
    };
    const arrived = () => void client.invalidateQueries({ queryKey: UNREAD });
    window.addEventListener(PUSH_ARRIVED, arrived);
    navigator.serviceWorker.addEventListener('message', onMessage);
    navigator.serviceWorker.startMessages();
    return () => {
      window.removeEventListener(PUSH_ARRIVED, arrived);
      navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, [client, go]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const enablePush = async () => {
    setLinking(true);
    setPush(await linkPush({ ask: true }).catch(() => 'off' as const));
    setLinking(false);
  };

  return (
    <div ref={root}>
      <button
        type="button"
        data-testid="notification-bell"
        aria-expanded={open}
        aria-label={count > 0 ? t('bellUnread', { count }) : t('title')}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex items-center rounded-xl border border-border bg-card p-2 text-foreground hover:bg-muted"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {count > 0 ? (
          <span
            data-testid="notification-badge"
            className="clinical-num absolute -end-1.5 -top-1.5 min-w-5 rounded-full bg-destructive px-1 text-center text-[11px] font-bold leading-5 text-destructive-foreground"
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <section
          aria-label={t('title')}
          data-testid="notification-panel"
          className="absolute end-3 top-[4.25rem] z-50 flex max-h-[70vh] w-[min(24rem,calc(100vw-1.5rem))] flex-col rounded-2xl border border-border bg-card shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border p-3">
            <h2 className="text-sm font-bold text-foreground">{t('title')}</h2>
            {count > 0 ? (
              <button
                type="button"
                onClick={() => mark(undefined)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('markAll')}
              </button>
            ) : null}
          </div>

          {push === 'off' ? (
            <button
              type="button"
              disabled={linking}
              onClick={() => void enablePush()}
              data-testid="enable-push"
              className="m-3 mb-0 flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3 text-start text-xs font-semibold text-foreground disabled:opacity-60"
            >
              <BellRing className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              {linking ? t('enabling') : t('enable')}
            </button>
          ) : null}
          {push === 'blocked' ? <p className="m-3 mb-0 text-xs text-muted-foreground">{t('blocked')}</p> : null}

          <ul className="flex-1 overflow-y-auto p-2">
            {list.isPending ? <li><HoloLoader className="p-2" /></li> : null}
            {list.isError ? <li className="p-4 text-center text-xs text-destructive">{t('failed')}</li> : null}
            {list.data?.data.length === 0 ? (
              <li className="p-6 text-center text-xs text-muted-foreground">{t('empty')}</li>
            ) : null}
            {list.data?.data.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => go(n.route.web, n.read_at ? undefined : n.id)}
                  className={`flex w-full items-start gap-2 rounded-xl p-3 text-start hover:bg-muted ${n.read_at ? 'opacity-70' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-border' : n.urgent ? 'bg-destructive' : 'bg-primary'}`}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-foreground">{n.title[locale]}</span>
                    <span className="block text-xs text-muted-foreground">{n.body[locale]}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">{formatCairoDateTime(n.created_at, locale)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {toast ? (
        <div
          role={toast.urgent ? 'alert' : 'status'}
          data-testid="notification-toast"
          className={`absolute end-3 top-[4.25rem] z-50 flex w-[min(22rem,calc(100vw-1.5rem))] items-start gap-2 rounded-2xl border bg-card p-3 shadow-xl ${
            toast.urgent ? 'border-destructive' : 'border-primary/50'
          }`}
        >
          <button type="button" onClick={() => go(toast.route.web, toast.id)} className="min-w-0 flex-1 text-start">
            <span className="block text-sm font-bold text-foreground">{toast.title[locale]}</span>
            <span className="block text-xs text-muted-foreground">{toast.body[locale]}</span>
          </button>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t('dismiss')}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
