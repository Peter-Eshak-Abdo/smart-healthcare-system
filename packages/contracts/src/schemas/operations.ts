import { z } from 'zod';
import { TimestampSchema, UuidSchema } from './common.js';

/** `clinical`: everything people entered. `full` adds the drug and code lists, which the seed scripts can rebuild. */
export const BackupScopeSchema = z.enum(['clinical', 'full']);
export const BackupStatusSchema = z.enum(['running', 'completed', 'failed']);

export const BackupDtoSchema = z
  .object({
    id: UuidSchema,
    status: BackupStatusSchema,
    scope: BackupScopeSchema,
    trigger: z.enum(['manual', 'scheduled', 'cli']),
    started_at: TimestampSchema,
    finished_at: TimestampSchema.nullable(),
    duration_ms: z.number().int().nonnegative().nullable(),
    size_bytes: z.number().int().nonnegative(),
    raw_bytes: z.number().int().nonnegative(),
    document_count: z.number().int().nonnegative(),
    account_count: z.number().int().nonnegative(),
    collections: z.record(z.string(), z.number().int().nonnegative()),
    sha256: z.string().nullable(),
    verified_at: TimestampSchema.nullable(),
    error: z.string().nullable(),
  })
  .strict();
export type BackupDto = z.infer<typeof BackupDtoSchema>;

export const BackupPolicySchema = z
  .object({
    interval_hours: z.number().int().positive(),
    keep_daily: z.number().int().positive(),
    keep_weekly: z.number().int().positive(),
    keep_monthly: z.number().int().positive(),
    rpo_hours: z.number().int().positive(),
    rto_minutes: z.number().int().positive(),
  })
  .strict();

export const BackupsResponseSchema = z
  .object({ data: z.array(BackupDtoSchema), policy: BackupPolicySchema })
  .strict();

export const CreateBackupRequestSchema = z.object({ scope: BackupScopeSchema.default('clinical') }).strict();

export const BackupIdParamSchema = z.object({ backupId: UuidSchema }).strict();

/** A rehearsed restore: the file was read back, decrypted, unpacked and counted against its own manifest. */
export const VerifyBackupResponseSchema = z
  .object({
    ok: z.boolean(),
    checksum_ok: z.boolean(),
    document_count: z.number().int().nonnegative(),
    account_count: z.number().int().nonnegative(),
    duration_ms: z.number().int().nonnegative(),
    error: z.string().nullable(),
  })
  .strict();

export const HealthStateSchema = z.enum(['ok', 'degraded', 'down', 'off']);
export type HealthState = z.infer<typeof HealthStateSchema>;

export const HealthComponentSchema = z
  .object({
    name: z.enum([
      'database',
      'cache',
      'encryption_keys',
      'signing_keys',
      'ai_assistant',
      'push',
      'sms',
      'notification_queue',
      'backups',
    ]),
    state: HealthStateSchema,
    latency_ms: z.number().int().nonnegative().nullable(),
    /** A fixed code the page translates. Never an exception text. */
    detail: z.string().nullable(),
    value: z.number().nullable(),
  })
  .strict();

export const AiKeyStatusSchema = z
  .object({
    /** Masked, such as `AIza...x9Qk`. */
    key: z.string(),
    state: z.enum(['ready', 'cooling_down']),
    reason: z.enum(['per_minute', 'per_day', 'rejected']).nullable(),
    retry_at: TimestampSchema.nullable(),
  })
  .strict();

export const AdminSystemHealthResponseSchema = z
  .object({
    state: HealthStateSchema,
    checked_at: TimestampSchema,
    version: z.string(),
    commit: z.string(),
    uptime_sec: z.number().int().nonnegative(),
    memory_mb: z.number().int().nonnegative(),
    components: z.array(HealthComponentSchema),
    /** Documents this server has read since the daily limit of the free plan started anew. */
    database_reads: z
      .object({
        today: z.number().int().nonnegative(),
        saved_today: z.number().int().nonnegative(),
        daily_limit: z.number().int().positive(),
      })
      .strict(),
    ai: z
      .object({
        keys: z.array(AiKeyStatusSchema),
        backup_provider: z.boolean(),
        calls: z.record(z.string(), z.number().int().nonnegative()),
        last_success_at: TimestampSchema.nullable(),
      })
      .strict(),
  })
  .strict();
export type AdminSystemHealth = z.infer<typeof AdminSystemHealthResponseSchema>;
