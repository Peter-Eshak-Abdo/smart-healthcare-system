'use client';

/** The parts of OneSignal's Web SDK v16 that are used here. */
interface OneSignalSdk {
  init(options: Record<string, unknown>): Promise<void>;
  login(externalId: string): Promise<void>;
  logout(): Promise<void>;
  Notifications: { addEventListener(name: 'foregroundWillDisplay', fn: (e: { preventDefault(): void }) => void): void };
  User: {
    PushSubscription: {
      id: string | null | undefined;
      optedIn: boolean | undefined;
      optIn(): Promise<void>;
      addEventListener(name: 'change', fn: () => void): void;
      removeEventListener(name: 'change', fn: () => void): void;
    };
  };
}
type Waiting = Array<(sdk: OneSignalSdk) => void>;

const SDK = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
const WAIT_MS = 12_000;
/** A message came while the page is open. The bell listens and shows its own line instead of a system notification. */
export const PUSH_ARRIVED = 'sh-push-arrived';

let loading: Promise<OneSignalSdk> | null = null;

function inTime<T>(job: Promise<T>): Promise<T> {
  return Promise.race([job, new Promise<never>((_, no) => setTimeout(() => no(new Error('onesignal_no_answer')), WAIT_MS))]);
}

/**
 * Loads OneSignal only after sign-in and only when the server uses it. Its worker has a file and a scope of its own, so
 * the offline copy of the site (`/sw.js`, scope `/`) is never replaced.
 */
function load(appId: string): Promise<OneSignalSdk> {
  loading ??= new Promise<OneSignalSdk>((resolve, reject) => {
    const w = window as unknown as { OneSignalDeferred?: Waiting };
    (w.OneSignalDeferred ??= []).push((sdk) => {
      sdk
        .init({
          appId,
          serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
          serviceWorkerParam: { scope: '/push/onesignal/' },
          notificationClickHandlerMatch: 'origin',
          notificationClickHandlerAction: 'navigate',
          welcomeNotification: { disable: true },
          notifyButton: { enable: false },
        })
        .then(() => {
          sdk.Notifications.addEventListener('foregroundWillDisplay', (e) => {
            e.preventDefault();
            window.dispatchEvent(new Event(PUSH_ARRIVED));
          });
          resolve(sdk);
        }, reject);
    });
    const script = document.createElement('script');
    script.src = SDK;
    script.defer = true;
    script.onerror = () => reject(new Error('onesignal_blocked'));
    document.head.append(script);
  });
  return loading;
}

/** Links this browser and returns its subscription number. The permission must already be given. */
export async function linkOneSignal({ app_id, external_id }: { app_id: string; external_id: string }): Promise<string | null> {
  const sdk = await inTime(load(app_id));
  await inTime(sdk.login(external_id));
  const sub = sdk.User.PushSubscription;
  if (!sub.optedIn) await inTime(sub.optIn());
  if (sub.id) return sub.id;
  return inTime(
    new Promise<string>((resolve) => {
      const look = () => {
        if (!sub.id) return;
        sub.removeEventListener('change', look);
        resolve(sub.id);
      };
      sub.addEventListener('change', look);
      look();
    }),
  );
}

/** After sign-out, so that the next person on this computer is somebody else for OneSignal too. */
export async function leaveOneSignal(): Promise<void> {
  if (loading) await inTime(loading.then((sdk) => sdk.logout())).catch(() => undefined);
}
