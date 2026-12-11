import { DEFAULT_SWITCH_TIMEOUT_MS } from '../../../../core/contracts/auto-restart.js';
import { RESTART_LOG_RELATIVE_DIR } from '../../../../core/contracts/restart-log.js';

export const MOD_VERSION = '1.3.3';
export const MOD_LOG_DIR = `${RESTART_LOG_RELATIVE_DIR}/claude-code`;
export const CONFIG_FILE = 'context-brake.config.json';
export const PERSON_PROMPT_ORIGINS: readonly string[] = ['composer', 'bridge'];
export const SEED_SWITCH_POLL_MS = 100;
export const SEED_SWITCH_LIMIT_MS = DEFAULT_SWITCH_TIMEOUT_MS;
export const HANDOFF_COMMAND_NAME = 'handoff';
export const HANDOFF_SUBMIT_DELAY_MS = 100;
