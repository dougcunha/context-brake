import { describe, expect, it } from 'vitest';
import type { AutoRestartConfig } from '../../src/core/contracts/auto-restart.js';
import { applyAutoRestart, isAutoRestartWanted, mergeAutoRestart } from '../../src/core/services/auto-restart-merge.js';

const NO_FLAGS = { autoRestart: false, noAutoRestart: false };
const CURRENT = { maxConsecutiveRestarts: 5 };
const ON = { maxConsecutiveRestarts: 2 };

describe('auto restart flag merge (prd-11 FR-07, DEC-09, TC-21)', () => {
  it('sets the block only when it is absent, and keeps an existing value (prd-16 FR-08, TC-01)', () => {
    expect(mergeAutoRestart(undefined, { ...NO_FLAGS, autoRestart: true })).toEqual({ update: { kind: 'set' } });
    expect(mergeAutoRestart(CURRENT, { ...NO_FLAGS, autoRestart: true })).toEqual({ update: { kind: 'keep' } });
  });

  it('removes the block only when it is present', () => {
    expect(mergeAutoRestart(CURRENT, { ...NO_FLAGS, noAutoRestart: true })).toEqual({ update: { kind: 'remove' } });
    expect(mergeAutoRestart(undefined, { ...NO_FLAGS, noAutoRestart: true })).toEqual({ update: { kind: 'keep' } });
  });

  it('keeps everything without a flag and rejects both flags together', () => {
    expect(mergeAutoRestart(CURRENT, NO_FLAGS)).toEqual({ update: { kind: 'keep' } });
    expect(mergeAutoRestart(undefined, { autoRestart: true, noAutoRestart: true })).toEqual({ error: '--auto-restart cannot be combined with --no-auto-restart.' });
  });

  it('applies the update to a configuration without mutating it', () => {
    const config: { schemaVersion: number; autoRestart?: AutoRestartConfig } = { schemaVersion: 1 };
    expect(applyAutoRestart(config, { kind: 'set' })).toEqual({ schemaVersion: 1, autoRestart: { maxConsecutiveRestarts: 2 } });
    expect(applyAutoRestart(config, { kind: 'set', maxConsecutiveRestarts: 3 })).toEqual({ schemaVersion: 1, autoRestart: { maxConsecutiveRestarts: 3 } });
    expect(applyAutoRestart({ ...config, autoRestart: CURRENT }, { kind: 'keep' })).toEqual({ schemaVersion: 1, autoRestart: CURRENT });
    expect(applyAutoRestart({ ...config, autoRestart: CURRENT }, { kind: 'remove' })).toEqual(config);
    expect(config).toEqual({ schemaVersion: 1 });
  });

  it('wants the feature when it is being set or already present and not removed', () => {
    expect(isAutoRestartWanted(undefined, { kind: 'set' })).toBe(true);
    expect(isAutoRestartWanted(CURRENT, { kind: 'keep' })).toBe(true);
    expect(isAutoRestartWanted(CURRENT, { kind: 'remove' })).toBe(false);
    expect(isAutoRestartWanted(undefined, { kind: 'keep' })).toBe(false);
  });
});

describe('mergeAutoRestart with a limit (prd-16 FR-09, TC-01)', () => {
  it('turns restart on with the limit (FR-09, TC-01)', () => {
    expect(mergeAutoRestart(undefined, { ...NO_FLAGS, autoRestart: true, maxRestarts: 3 })).toEqual({ update: { kind: 'set', maxConsecutiveRestarts: 3 } });
  });
  it('replaces the stored limit when restart is already on (FR-09, TC-01)', () => {
    expect(mergeAutoRestart(ON, { ...NO_FLAGS, maxRestarts: 5 })).toEqual({ update: { kind: 'set', maxConsecutiveRestarts: 5 } });
  });
  it('keeps the file when the limit is unchanged (FR-09, TC-01)', () => {
    expect(mergeAutoRestart(ON, { ...NO_FLAGS, maxRestarts: 2 })).toEqual({ update: { kind: 'keep' } });
  });
  it('refuses a limit while restart is off and not requested (FR-09, TC-01)', () => {
    expect(mergeAutoRestart(undefined, { ...NO_FLAGS, maxRestarts: 3 })).toEqual({ error: '--max-restarts needs restart to be on: add --auto-restart.' });
  });
});

describe('restart command options in the merge', () => {
  it('keeps the restart command options when the limit changes', () => {
    const restart = { maxConsecutiveRestarts: 2, restartCommand: 'jev-handoff', seed: 'none' as const, switchTimeoutMs: 120_000 };
    const updated = applyAutoRestart({ schemaVersion: 1, autoRestart: restart }, { kind: 'set', maxConsecutiveRestarts: 4 });
    expect(updated.autoRestart).toEqual({ ...restart, maxConsecutiveRestarts: 4 });
  });
});

describe('mergeAutoRestart with the restart command options', () => {
  const JEV = { restartCommand: 'jev-handoff', restartSeed: 'none' as const, switchTimeoutMs: 120_000 };

  it('sets the options together with --auto-restart on a project without restart', () => {
    expect(mergeAutoRestart(undefined, { ...NO_FLAGS, autoRestart: true, ...JEV })).toEqual({ update: { kind: 'set', restartCommand: 'jev-handoff', seed: 'none', switchTimeoutMs: 120_000 } });
  });

  it('refuses an option while restart is off, naming the flag', () => {
    expect(mergeAutoRestart(undefined, { ...NO_FLAGS, restartCommand: 'jev-handoff' })).toEqual({ error: '--restart-command needs restart to be on: add --auto-restart.' });
  });

  it('refuses an option with --no-auto-restart, naming the flag', () => {
    expect(mergeAutoRestart(ON, { ...NO_FLAGS, noAutoRestart: true, switchTimeoutMs: 5_000 })).toEqual({ error: '--switch-timeout cannot be combined with --no-auto-restart.' });
  });

  it('keeps the file when every given option already has that value', () => {
    expect(mergeAutoRestart({ ...ON, restartCommand: 'jev-handoff', seed: 'none' }, { ...NO_FLAGS, restartCommand: 'jev-handoff', restartSeed: 'none' })).toEqual({ update: { kind: 'keep' } });
  });

  it('keeps the stored limit when only the command changes', () => {
    const merge = mergeAutoRestart(CURRENT, { ...NO_FLAGS, restartCommand: 'jev-handoff' });
    expect(merge).toEqual({ update: { kind: 'set', restartCommand: 'jev-handoff' } });
    if (!('update' in merge)) throw new Error('expected an update');
    expect(applyAutoRestart({ schemaVersion: 1, autoRestart: CURRENT }, merge.update).autoRestart).toEqual({ maxConsecutiveRestarts: 5, restartCommand: 'jev-handoff' });
  });
});
