import type { AppDeps } from '../app-deps.js';
import { orderService, posBridge } from '../modules/commerce/pos.js';
import { paymentService } from '../modules/payments/service.js';

/** Payment windows that have ended, orders nobody paid, and messages to outside tills. */
export async function runCommerce(deps: AppDeps): Promise<void> {
  const steps = [() => paymentService(deps).sweep(), () => orderService(deps).releaseUnpaid(), () => posBridge(deps).dispatchPending()];
  for (const step of steps) {
    // One part that fails must not stop the others.
    await step().catch((err: unknown) => deps.logger.error({ err: err instanceof Error ? err.message : 'unknown' }, 'Payment and order check failed'));
  }
}

export function startCommerceWorker(deps: AppDeps, intervalMs = 60_000): { stop: () => void } {
  let busy = false;
  const timer = setInterval(() => {
    if (busy) return;
    busy = true;
    void runCommerce(deps).finally(() => {
      busy = false;
    });
  }, intervalMs);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}
