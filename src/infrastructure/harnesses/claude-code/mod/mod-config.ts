import { DEFAULT_RESTART_COMMAND, DEFAULT_RESTART_SEED_MODE, DEFAULT_SWITCH_TIMEOUT_MS, type AutoRestartConfig, type RestartSeedMode } from '../../../../core/contracts/auto-restart.js';
import type { ContextBrakeConfig, SnapshotConfig } from '../../../../core/contracts/configuration.js';
import { configurationSchema } from '../../../../core/contracts/configuration.js';
import { restartMode, type RestartMode } from '../../../../core/services/restart-mode.js';
import type { ModHost } from './host.js';
import { CONFIG_FILE } from './mod-info.js';

export type RestartCommandSettings = {
  readonly command: string;
  readonly seed: RestartSeedMode;
  readonly switchTimeoutMs: number;
};

export type ModConfig = {
  readonly root: string;
  readonly maxConsecutive: number;
  readonly mode: RestartMode;
  readonly snapshot: SnapshotConfig;
  readonly restart: RestartCommandSettings;
};

async function readConfigText($: ModHost, root: string): Promise<string | undefined> {
  const path = `${root}/${CONFIG_FILE}`;
  if (!(await $.fs.exists(path))) return undefined;
  const text = await $.fs.read(path);
  return typeof text === 'string' ? text : undefined;
}

function parseConfig(text: string): ContextBrakeConfig | undefined {
  try {
    const result = configurationSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

export function restartCommandSettings(autoRestart: AutoRestartConfig): RestartCommandSettings {
  return {
    command: autoRestart.restartCommand ?? DEFAULT_RESTART_COMMAND,
    seed: autoRestart.seed ?? DEFAULT_RESTART_SEED_MODE,
    switchTimeoutMs: autoRestart.switchTimeoutMs ?? DEFAULT_SWITCH_TIMEOUT_MS,
  };
}

export async function readModConfig($: ModHost): Promise<ModConfig | undefined> {
  const root = await $.session.root();
  const text = await readConfigText($, root);
  const config = text === undefined ? undefined : parseConfig(text);
  if (config?.autoRestart === undefined) return undefined;
  return {
    root,
    maxConsecutive: config.autoRestart.maxConsecutiveRestarts,
    mode: restartMode(config),
    snapshot: config.snapshot,
    restart: restartCommandSettings(config.autoRestart),
  };
}
