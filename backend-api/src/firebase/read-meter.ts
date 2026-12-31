import type { Logger } from 'pino';
import { requestContext } from '../shared/request-context.js';

/** The free plan of Firestore. The day starts at midnight Pacific time: 10:00 in Cairo, 09:00 in summer. */
export const DAILY_READ_LIMIT = 50_000;

const pacificDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });
const KEEP_SECONDS = 2 * 86_400;

interface CounterStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
}

/**
 * Counts database reads the way Firestore bills them: one per document, and at least one per query. The number
 * is what this server has read; scripts and the Firebase console come on top.
 */
export class ReadMeter {
  private day = pacificDay.format(new Date());
  private today = 0;
  private savedToday = 0;
  private flushed = 0;
  readonly byCollection = new Map<string, number>();

  add(reads: number, collection: string): void {
    this.rollOver();
    this.today += reads;
    this.byCollection.set(collection, (this.byCollection.get(collection) ?? 0) + reads);
    const request = requestContext.getStore();
    if (request) request.dbReads = (request.dbReads ?? 0) + reads;
  }

  /** Most of the day's free reads are used: from here on the cache keeps its answers longer. */
  get isScarce(): boolean {
    this.rollOver();
    return this.today > DAILY_READ_LIMIT * 0.8;
  }

  /** Reads that the cache made unnecessary. */
  save(reads: number): void {
    this.rollOver();
    this.savedToday += reads;
  }

  snapshot(): { day: string; reads: number; saved: number } {
    this.rollOver();
    return { day: this.day, reads: this.today, saved: this.savedToday };
  }

  /** The free server restarts often; without this the count would start at zero each time. */
  async restore(store: CounterStore): Promise<void> {
    this.rollOver();
    const day = this.day;
    const before = Number((await store.get(`firestore:reads:${day}`)) ?? 0);
    if (day === this.day && Number.isFinite(before)) this.today += before;
  }

  /** Keeps the count in the store every few minutes, and warns once a day when most of the limit is used. */
  start(store: CounterStore, logger: Pick<Logger, 'warn'>, intervalMs = 5 * 60_000): { stop: () => Promise<void> } {
    let warned = '';
    const save = () =>
      this.flush(store).catch((err: unknown) => {
        logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'The number of database reads was not saved');
      });
    const restored = this.restore(store).catch(() => undefined);
    const timer = setInterval(() => {
      void restored.then(save);
      if (this.isScarce && warned !== this.day) {
        warned = this.day;
        logger.warn({ reads: this.today, by_collection: Object.fromEntries(this.byCollection) }, 'Most of the free database reads of today are used');
      }
    }, intervalMs);
    timer.unref();
    return {
      stop: async () => {
        clearInterval(timer);
        await restored.then(save);
      },
    };
  }

  async flush(store: CounterStore): Promise<void> {
    this.rollOver();
    if (this.today === this.flushed) return;
    const total = this.today;
    await store.set(`firestore:reads:${this.day}`, String(total), 'EX', KEEP_SECONDS);
    this.flushed = total;
  }

  private rollOver(): void {
    const now = pacificDay.format(new Date());
    if (now === this.day) return;
    this.day = now;
    this.today = 0;
    this.savedToday = 0;
    this.flushed = 0;
    this.byCollection.clear();
  }
}
