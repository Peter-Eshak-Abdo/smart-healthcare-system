import type { RedisClientLike } from '../../integrations/redis.js';
import { AppError } from '../../shared/errors.js';

/**
 * A pickup QR is single-use. The first successful verify burns its `jti` with an atomic `SET NX`
 * that lives exactly as long as the token itself; any later verify of the same QR (for example
 * from a screenshot) is rejected with 401 PICKUP_TOKEN_INVALID (detail `pickup_token_reused`).
 */
export async function consumePickupToken(
  redis: Pick<RedisClientLike, 'set'>,
  jti: string,
  expEpochSeconds: number,
  nowMs: number = Date.now(),
): Promise<void> {
  const ttl = Math.max(1, expEpochSeconds - Math.floor(nowMs / 1000));
  const firstUse = await redis.set(`rx:pickup:used:${jti}`, '1', 'EX', ttl, 'NX');
  if (firstUse === null) {
    throw new AppError('PICKUP_TOKEN_INVALID', { detail: 'pickup_token_reused' });
  }
}
