import { describe, expect, it } from 'vitest';
import { hasConfigurationFlag, parseInit } from '../../src/cli/init-arguments.js';
import { autoRestartSummary } from '../../src/core/services/auto-restart-summary.js';

const JEV_FLAGS = ['--auto-restart', '--restart-command', 'jev-handoff', '--restart-seed', 'none', '--switch-timeout', '120000'];

describe('--restart-command, --restart-seed and --switch-timeout parsing', () => {
  it('reads the three restart options', () => {
    expect(parseInit(JEV_FLAGS).restart).toEqual({ restartCommand: 'jev-handoff', restartSeed: 'none', switchTimeoutMs: 120_000 });
  });

  it('leaves the options out when no flag is given', () => {
    expect(parseInit(['--auto-restart']).restart).toEqual({ restartCommand: undefined, restartSeed: undefined, switchTimeoutMs: undefined });
  });

  it.each(['/jev-handoff', 'Jev', ''])('rejects the restart command %j with the bare-name rule', (value) => {
    expect(() => parseInit(['--auto-restart', `--restart-command=${value}`])).toThrow('--restart-command needs a bare command name');
  });

  it('accepts a plugin-qualified command', () => {
    expect(parseInit(['--restart-command', 'fast-jev:jev-handoff']).restart?.restartCommand).toBe('fast-jev:jev-handoff');
  });

  it('rejects an unknown seed mode naming the allowed ones', () => {
    expect(() => parseInit(['--restart-seed', 'later'])).toThrow('--restart-seed must be one of: after-switch, none.');
  });

  it.each(['999', '600001', '1.5', 'abc'])('rejects the switch timeout %j naming the range', (value) => {
    expect(() => parseInit([`--switch-timeout=${value}`])).toThrow('--switch-timeout must be an integer from 1000 to 600000 (milliseconds).');
  });

  it.each([[['--restart-command', 'clear']], [['--restart-seed', 'none']], [['--switch-timeout', '3000']]])('counts %j as a configuration flag', (args) => {
    expect(hasConfigurationFlag(parseInit(args))).toBe(true);
  });
});

describe('init summary of the restart options', () => {
  it('names every option the run writes', () => {
    expect(autoRestartSummary({ kind: 'set', maxConsecutiveRestarts: 10, restartCommand: 'jev-handoff', seed: 'none', switchTimeoutMs: 120_000 }))
      .toBe('turn on the automatic restart for interactive Claude Code, at most 10 consecutive restarts, restart command /jev-handoff, seed none, switch timeout 120000 ms');
  });

  it('keeps the short texts for a plain set and a removal', () => {
    expect(autoRestartSummary({ kind: 'set' })).toBe('turn on the automatic restart for interactive Claude Code');
    expect(autoRestartSummary({ kind: 'remove' })).toBe('turn off the automatic restart');
  });
});
