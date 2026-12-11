import { DEFAULT_MAX_CONSECUTIVE_RESTARTS, type AutoRestartConfig, type RestartSeedMode } from '../contracts/auto-restart.js';

export type AutoRestartOptions = {
  readonly maxConsecutiveRestarts?: number | undefined;
  readonly restartCommand?: string | undefined;
  readonly seed?: RestartSeedMode | undefined;
  readonly switchTimeoutMs?: number | undefined;
};
export type AutoRestartFlags = {
  readonly autoRestart: boolean;
  readonly noAutoRestart: boolean;
  readonly maxRestarts?: number | undefined;
  readonly restartCommand?: string | undefined;
  readonly restartSeed?: RestartSeedMode | undefined;
  readonly switchTimeoutMs?: number | undefined;
};
export type AutoRestartUpdate = { readonly kind: 'keep' } | ({ readonly kind: 'set' } & AutoRestartOptions) | { readonly kind: 'remove' };
export type AutoRestartMerge = { readonly update: AutoRestartUpdate } | { readonly error: string };
type AutoRestartHolder = { readonly autoRestart?: AutoRestartConfig | undefined };
type OptionKey = keyof AutoRestartOptions;

const AUTO_RESTART_KEY = 'autoRestart';
const TOGGLE_CONFLICT = '--auto-restart cannot be combined with --no-auto-restart.';
const OPTION_FLAGS: Readonly<Record<OptionKey, string>> = {
  maxConsecutiveRestarts: '--max-restarts', restartCommand: '--restart-command', seed: '--restart-seed', switchTimeoutMs: '--switch-timeout',
};
const KEEP: AutoRestartMerge = { update: { kind: 'keep' } };
const AUTO_RESTART_KEY_ORDER: readonly (keyof AutoRestartConfig)[] = ['maxConsecutiveRestarts', 'restartCommand', 'seed', 'switchTimeoutMs'];

function requestedOptions(flags: AutoRestartFlags): AutoRestartOptions {
  const options = { maxConsecutiveRestarts: flags.maxRestarts, restartCommand: flags.restartCommand, seed: flags.restartSeed, switchTimeoutMs: flags.switchTimeoutMs };
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}

function firstFlag(options: AutoRestartOptions): string | undefined {
  const key = (Object.keys(OPTION_FLAGS) as OptionKey[]).find((candidate) => options[candidate] !== undefined);
  return key === undefined ? undefined : OPTION_FLAGS[key];
}

export function mergeAutoRestart(current: AutoRestartConfig | undefined, flags: AutoRestartFlags): AutoRestartMerge {
  if (flags.autoRestart && flags.noAutoRestart) return { error: TOGGLE_CONFLICT };
  const options = requestedOptions(flags);
  const flag = firstFlag(options);
  if (flags.noAutoRestart) return flag === undefined ? removeIfOn(current) : { error: `${flag} cannot be combined with --no-auto-restart.` };
  if (flag !== undefined) return mergeOptions(current, options, { flag, autoRestart: flags.autoRestart });
  if (flags.autoRestart) return current === undefined ? { update: { kind: 'set' } } : KEEP;
  return KEEP;
}

function removeIfOn(current: AutoRestartConfig | undefined): AutoRestartMerge {
  return current === undefined ? KEEP : { update: { kind: 'remove' } };
}

type OptionRequest = { readonly flag: string; readonly autoRestart: boolean };

function mergeOptions(current: AutoRestartConfig | undefined, options: AutoRestartOptions, request: OptionRequest): AutoRestartMerge {
  if (current === undefined && !request.autoRestart) return { error: `${request.flag} needs restart to be on: add --auto-restart.` };
  const isUnchanged = current !== undefined && (Object.keys(options) as OptionKey[]).every((key) => current[key] === options[key]);
  return isUnchanged ? KEEP : { update: { kind: 'set', ...options } };
}

export function applyAutoRestart<T extends AutoRestartHolder>(config: T, update: AutoRestartUpdate): T {
  if (update.kind === 'keep') return config;
  const rest = Object.fromEntries(Object.entries(config).filter(([key]) => key !== AUTO_RESTART_KEY)) as T;
  if (update.kind === 'remove') return rest;
  const defined = Object.fromEntries(Object.entries(update).filter(([key, value]) => key !== 'kind' && value !== undefined));
  const maxConsecutiveRestarts = update.maxConsecutiveRestarts ?? config.autoRestart?.maxConsecutiveRestarts ?? DEFAULT_MAX_CONSECUTIVE_RESTARTS;
  return { ...rest, autoRestart: inKeyOrder({ ...config.autoRestart, ...defined, maxConsecutiveRestarts }) };
}

function inKeyOrder(autoRestart: AutoRestartConfig): AutoRestartConfig {
  const entries = AUTO_RESTART_KEY_ORDER.map((key) => [key, autoRestart[key]] as const).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries) as AutoRestartConfig;
}

export function isAutoRestartWanted(current: AutoRestartConfig | undefined, update: AutoRestartUpdate): boolean {
  return update.kind === 'set' || (update.kind === 'keep' && current !== undefined);
}
