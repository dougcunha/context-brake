import { MAX_CONSECUTIVE_RESTARTS, MAX_SWITCH_TIMEOUT_MS, MIN_CONSECUTIVE_RESTARTS, MIN_SWITCH_TIMEOUT_MS, RESTART_SEED_MODES, type RestartSeedMode } from '../core/contracts/auto-restart.js';
import { skillNameProblem } from '../core/contracts/skill-name.js';
import { CliArgumentError } from './argument-validator.js';

const MAX_RESTARTS_RULE = `--max-restarts must be an integer from ${MIN_CONSECUTIVE_RESTARTS} to ${MAX_CONSECUTIVE_RESTARTS}.`;
const MAX_RESTARTS_CONFLICT = '--max-restarts cannot be combined with --no-auto-restart.';
const MIN_TRIGGER_PERCENTAGE = 1;
const MAX_TRIGGER_PERCENTAGE = 100;
const TRIGGER_PERCENTAGE_RULE = `--snapshot-trigger-percentage must be an integer from ${MIN_TRIGGER_PERCENTAGE} to ${MAX_TRIGGER_PERCENTAGE}.`;
const TRIGGER_CONFLICT = '--snapshot-trigger cannot be combined with --snapshot-trigger-percentage.';
const INTEGER_PATTERN = /^\d+$/;
const RESTART_SEED_RULE = `--restart-seed must be one of: ${RESTART_SEED_MODES.join(', ')}.`;
const SWITCH_TIMEOUT_RULE = `--switch-timeout must be an integer from ${MIN_SWITCH_TIMEOUT_MS} to ${MAX_SWITCH_TIMEOUT_MS} (milliseconds).`;

export function parseRestartCommand(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const problem = skillNameProblem(value);
  if (problem !== null) throw new CliArgumentError(`--restart-command needs a bare command name: ${problem}.`);
  return value;
}

export function parseRestartSeed(value: string | undefined): RestartSeedMode | undefined {
  if (value === undefined) return undefined;
  const mode = RESTART_SEED_MODES.find((candidate) => candidate === value);
  if (mode === undefined) throw new CliArgumentError(RESTART_SEED_RULE);
  return mode;
}

export function parseSwitchTimeout(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = INTEGER_PATTERN.test(value) ? Number(value) : Number.NaN;
  if (!(parsed >= MIN_SWITCH_TIMEOUT_MS && parsed <= MAX_SWITCH_TIMEOUT_MS)) throw new CliArgumentError(SWITCH_TIMEOUT_RULE);
  return parsed;
}

export function parseMaxRestarts(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = INTEGER_PATTERN.test(value) ? Number(value) : Number.NaN;
  if (!(parsed >= MIN_CONSECUTIVE_RESTARTS && parsed <= MAX_CONSECUTIVE_RESTARTS)) throw new CliArgumentError(MAX_RESTARTS_RULE);
  return parsed;
}

export function parseTriggerPercentage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = INTEGER_PATTERN.test(value) ? Number(value) : Number.NaN;
  if (!(parsed >= MIN_TRIGGER_PERCENTAGE && parsed <= MAX_TRIGGER_PERCENTAGE)) throw new CliArgumentError(TRIGGER_PERCENTAGE_RULE);
  return parsed;
}

export function assertTriggerCompatible(flags: { readonly zone: string | undefined; readonly percentage: number | undefined }): void {
  if (flags.zone !== undefined && flags.percentage !== undefined) throw new CliArgumentError(TRIGGER_CONFLICT);
}

export function assertMaxRestartsCompatible(maxRestarts: number | undefined, noAutoRestart: boolean): void {
  if (maxRestarts !== undefined && noAutoRestart) throw new CliArgumentError(MAX_RESTARTS_CONFLICT);
}

export function assertGitIgnoreCompatible(flags: { readonly gitignore: boolean; readonly noGitignore: boolean }): void {
  if (flags.gitignore && flags.noGitignore) throw new CliArgumentError('--gitignore cannot be combined with --no-gitignore.');
}

export function assertInteractiveCompatible(flags: { readonly interactive: boolean; readonly yes: boolean; readonly json: boolean }): void {
  if (!flags.interactive) return;
  if (flags.yes) throw new CliArgumentError('--interactive cannot be combined with --yes.');
  if (flags.json) throw new CliArgumentError('--interactive cannot be combined with --json.');
}
