import { z } from 'zod';
import { TimestampSchema, UuidSchema } from './common.js';

export const BiometricChallengeQuerySchema = z
  .object({
    purpose: z.enum(['enroll', 'verify']),
  })
  .strict();

/** Poses the user is asked to take, one photo each, in the given order. */
export const LivenessActionSchema = z.enum(['look_straight', 'turn_left', 'turn_right']);

export const BiometricChallengeResponseSchema = z
  .object({
    challenge_id: UuidSchema,
    sequence: z.array(LivenessActionSchema).length(3),
    expires_in: z.number().int().positive(),
  })
  .strict();

export const BiometricFaceEnrollBodySchema = z
  .object({
    challenge_id: UuidSchema,
    /** Sent by older apps and ignored: the server measures the poses itself. */
    client_signals: z.unknown().optional(),
  })
  .strict();

export const BiometricEnrollResponseSchema = z
  .object({
    enrolled: z.literal(true),
    template_count: z.number().int().min(1),
    model_version: z.string(),
    enrolled_at: TimestampSchema,
  })
  .strict();

export const BiometricFaceStatusSchema = z
  .object({
    enrolled: z.boolean(),
    enrolled_at: TimestampSchema.nullable(),
    needs_reenrolment: z.boolean(),
  })
  .strict();
