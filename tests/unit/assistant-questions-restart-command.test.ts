import { describe, expect, it } from 'vitest';
import type { ContextBrakeConfig } from '../../src/core/contracts/configuration.js';
import { renderSummary } from '../../src/cli/assistant/summary.js';
import { runScripted } from '../helpers/assistant-context.js';

const RESTART_ON: Partial<ContextBrakeConfig> = {
  activeHarnesses: ['claude-code'],
  snapshot: { triggerZone: 'RED', command: 'snap', resumeCommand: 'resume' },
  autoRestart: { maxConsecutiveRestarts: 4 },
};
const JEV_STORED: Partial<ContextBrakeConfig> = {
  ...RESTART_ON,
  autoRestart: { maxConsecutiveRestarts: 4, restartCommand: 'jev-handoff', seed: 'none', switchTimeoutMs: 120_000 },
};
const COMMAND_QUESTION = 'Claude Code restart command';

function restartRow(lines: readonly string[]): string | undefined {
  return lines.find((line) => line.includes('Restart '));
}

function answers(command: readonly string[]): string[] {
  return ['', '', '', '', '', '', ...command, '', ''];
}

describe('assistant questions: Claude Code restart command', () => {
  it('asks the command after the limit and keeps clear on Enter, with no seed or timeout question', async () => {
    const { asked, result } = await runScripted(answers(['']), { config: RESTART_ON });
    expect(asked[6]).toContain(`${COMMAND_QUESTION}, without a leading slash (Enter keeps [clear])`);
    expect(asked.some((question) => question.startsWith('Seed prompt'))).toBe(false);
    expect(result?.flags).toEqual(['--harness', 'claude-code']);
  });

  it('suggests seed none and 120000 ms for another command and writes the three flags', async () => {
    const { asked, result } = await runScripted(answers(['jev-handoff', '', '']), { config: RESTART_ON });
    expect(asked[7]).toContain('Seed prompt after the restart, after-switch or none [none]');
    expect(asked[8]).toContain('[120000]');
    expect(result?.flags).toEqual(['--harness', 'claude-code', '--restart-command', 'jev-handoff', '--restart-seed', 'none', '--switch-timeout', '120000']);
    expect(result?.facts.restartCommand).toEqual({ command: 'jev-handoff', seed: 'none', switchTimeoutMs: 120_000 });
  });

  it('keeps a stored command and its options on Enter', async () => {
    const { asked, result } = await runScripted(answers(['', '', '']), { config: JEV_STORED });
    expect(asked[6]).toContain('[jev-handoff]');
    expect(result?.flags).toEqual(['--harness', 'claude-code']);
  });
});

describe('assistant questions: restart command changes and invalid answers', () => {
  it('goes back to the defaults when the command returns to clear', async () => {
    const { result } = await runScripted(answers(['clear']), { config: JEV_STORED });
    expect(result?.flags).toEqual(['--harness', 'claude-code', '--restart-command', 'clear', '--restart-seed', 'after-switch', '--switch-timeout', '3000']);
  });

  it('re-asks an invalid command, seed and timeout with their rules', async () => {
    const { asked, result } = await runScripted(answers(['/jev-handoff', 'jev-handoff', 'later', 'after-switch', '999', '5000']), { config: RESTART_ON });
    expect(asked[7]).toContain('use the bare name jev-handoff');
    expect(asked[9]).toContain('Answer after-switch or none.');
    expect(asked[11]).toContain('The switch timeout must be an integer from 1000 to 600000 (milliseconds).');
    expect(result?.flags).toEqual(['--harness', 'claude-code', '--restart-command', 'jev-handoff', '--switch-timeout', '5000']);
  });

  it('does not ask the command when Claude Code is not selected', async () => {
    const { asked } = await runScripted(['', 'none', 'y', '', ''], { detected: ['codex-cli'], config: null });
    expect(asked.some((question) => question.startsWith(COMMAND_QUESTION))).toBe(false);
  });
});

describe('assistant summary: restart command', () => {
  it('names the Claude Code restart command when it is not clear, and only then', async () => {
    const jev = await runScripted(answers(['jev-handoff', '', '']), { config: RESTART_ON });
    const clear = await runScripted(answers(['']), { config: RESTART_ON });
    if (jev.result === null || clear.result === null) throw new Error('expected a result');
    expect(restartRow(renderSummary(jev.result.facts, ['context-brake init']))).toContain('on, at most 4 consecutive restarts, Claude Code runs /jev-handoff (seed none, waits 120000 ms)');
    expect(restartRow(renderSummary(clear.result.facts, ['context-brake init']))).toMatch(/on, at most 4 consecutive restarts$/);
  });
});
