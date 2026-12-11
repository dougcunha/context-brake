import { z } from 'zod/mini';
import { skillNameSchema } from './skill-name.js';

export const DEFAULT_MAX_CONSECUTIVE_RESTARTS = 2;
export const MIN_CONSECUTIVE_RESTARTS = 1;
export const MAX_CONSECUTIVE_RESTARTS = 10;
export const DEFAULT_RESTART_COMMAND = 'clear';
export const RESTART_SEED_MODES = ['after-switch', 'none'] as const;
export type RestartSeedMode = (typeof RESTART_SEED_MODES)[number];
export const DEFAULT_RESTART_SEED_MODE: RestartSeedMode = 'after-switch';
export const DEFAULT_SWITCH_TIMEOUT_MS = 3_000;
export const MIN_SWITCH_TIMEOUT_MS = 1_000;
export const MAX_SWITCH_TIMEOUT_MS = 600_000;

export const RESTART_REASON_CODES = [
  'RESTARTED', 'SKIP_NO_SIGNAL', 'SKIP_DISABLED_ENV', 'SKIP_NON_INTERACTIVE', 'SKIP_HANDOFF_MISSING', 'SKIP_HANDOFF_STALE',
  'PAUSED_LOOP_GUARD', 'SKIP_NO_PROGRESS', 'ERROR_RESTART_REJECTED', 'ERROR_INTERNAL',
] as const;
export type RestartReasonCode = (typeof RESTART_REASON_CODES)[number];

const consecutiveRestarts = z.int().check(z.minimum(MIN_CONSECUTIVE_RESTARTS), z.maximum(MAX_CONSECUTIVE_RESTARTS));
const switchTimeout = z.int().check(z.minimum(MIN_SWITCH_TIMEOUT_MS), z.maximum(MAX_SWITCH_TIMEOUT_MS));

export const autoRestartSchema = z.strictObject({
  maxConsecutiveRestarts: z._default(consecutiveRestarts, DEFAULT_MAX_CONSECUTIVE_RESTARTS),
  restartCommand: z.optional(skillNameSchema),
  seed: z.optional(z.enum(RESTART_SEED_MODES)),
  switchTimeoutMs: z.optional(switchTimeout),
});
export type AutoRestartConfig = z.infer<typeof autoRestartSchema>;
