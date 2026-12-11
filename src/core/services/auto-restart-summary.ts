import type { AutoRestartOptions, AutoRestartUpdate } from './auto-restart-merge.js';

const AUTO_RESTART_SUMMARY = { set: 'turn on the automatic restart for interactive Claude Code', remove: 'turn off the automatic restart' } as const;

function optionParts(options: AutoRestartOptions): string[] {
  return [
    options.maxConsecutiveRestarts === undefined ? [] : [`at most ${options.maxConsecutiveRestarts} consecutive restarts`],
    options.restartCommand === undefined ? [] : [`restart command /${options.restartCommand}`],
    options.seed === undefined ? [] : [`seed ${options.seed}`],
    options.switchTimeoutMs === undefined ? [] : [`switch timeout ${options.switchTimeoutMs} ms`],
  ].flat();
}

export function autoRestartSummary(update: Exclude<AutoRestartUpdate, { kind: 'keep' }>): string {
  if (update.kind === 'remove') return AUTO_RESTART_SUMMARY.remove;
  return [AUTO_RESTART_SUMMARY.set, ...optionParts(update)].join(', ');
}
