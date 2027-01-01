'use client';

import './globals.css';

/**
 * Last-resort boundary (the root layout itself failed). It renders outside every layout, so it
 * imports the global stylesheet itself and uses bilingual copy (translations are unavailable here).
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className="flex min-h-[100dvh] items-center justify-center bg-background p-6 text-foreground">
        <main
          data-testid="global-error"
          className="sh-pop-in w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-xl shadow-black/5"
        >
          <div
            aria-hidden="true"
            className="sh-float mx-auto mb-4 flex h-[72px] w-[72px] items-center justify-center rounded-full bg-destructive/15 text-3xl font-black text-destructive"
          >
            !
          </div>
          <h1 className="text-xl font-bold">حصلت مشكلة مش متوقعة</h1>
          <p className="mt-1 text-sm font-semibold text-muted-foreground" dir="ltr">
            Something went wrong
          </p>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            دي غلطة عندنا مش عندك، وبياناتك في أمان. دوس «جرّب تاني»، ولو فضلت المشكلة ارجع للصفحة الرئيسية.
            <br />
            <span dir="ltr">It’s on our side and your data is safe. Try again, or go back home.</span>
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              جرّب تاني · Try again
            </button>
            {/* plain <a>: a full reload is the safest way out when the root layout has crashed */}
            <a href="/" className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted">
              الرئيسية · Home
            </a>
            <a href="/offline" className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium hover:bg-muted">
              وضع عدم الاتصال · Use Offline Mode
            </a>
          </div>
          {error.digest ? (
            <p className="mt-5 text-xs text-muted-foreground">
              رقم المرجع · Reference: <bdi dir="ltr" className="font-mono">{error.digest}</bdi>
            </p>
          ) : null}
          <p className="mt-2 text-xs font-semibold text-destructive">في حالة طوارئ اتصل بـ 123 · In an emergency call 123</p>
        </main>
      </body>
    </html>
  );
}
