import { describe, expect, it } from 'vitest';
import { runScripted } from '../helpers/assistant-context.js';

const BOTH = { detected: ['claude-code', 'codex-cli'] } as const;
const THREE = ['claude-code', 'codex-cli', 'opencode'] as const;

describe('assistant questions: order, defaults, and facts (prd-16 FR-02, FR-03, TC-06)', () => {
  it('asks every applicable question in order and builds the flags (FR-02, TC-06)', async () => {
    const { result, asked } = await runScripted(['', 'sdd-snapshot', '', 'sdd-orchestrate-flow', 'y', '3', '', '', ''], BOTH);
    const titles = asked.map((question) => question.split(/[\n:?[(]/)[0]);
    expect(titles).toEqual(['Harnesses to configure', 'Snapshot skill name ', 'Snapshot trigger YELLOW, RED or a percentage 1-100 ', 'Resume skill name ', 'Restart behavior of the selected harnesses', 'Consecutive-restart limit 1-10 ', 'Claude Code restart command, without a leading slash ', 'Install the Claude Code status line bridge', 'Print context usage to the agent ']);
    expect(result?.flags).toEqual(['--harness', 'claude-code', '--harness', 'codex-cli', '--snapshot-command', 'sdd-snapshot', '--resume-command', 'sdd-orchestrate-flow', '--auto-restart', '--max-restarts', '3']);
  });
  it('lists detected harnesses with support level and the restart mode of each selected one (FR-03, TC-06)', async () => {
    const { asked } = await runScripted(['', '', 'n', '', ''], BOTH);
    expect(asked[0]).toContain('claude-code (detected, full support)');
    expect(asked[0]).toContain('[x]');
    expect(asked[2]).toMatch(/claude-code: automatic/);
    expect(asked[2]).toMatch(/codex-cli: semi-automatic/);
  });
  it('states the handoff carrier when restart is offered without a snapshot command (FR-03, TC-06)', async () => {
    const { asked } = await runScripted(['', 'none', 'n', 'n'], { detected: ['claude-code'] });
    expect(asked[2]).toContain('markdown handoff');
    const withCommand = await runScripted(['', 's', '', '', 'n', 'n', 'n']);
    expect(withCommand.asked[4]).toContain('snapshot command');
  });
});

describe('assistant questions: invocation forms of the selected harnesses (prd-19 FR-06, TC-07)', () => {
  it('records the form each selected harness will receive (prd-19 FR-06, TC-07)', async () => {
    const { result } = await runScripted(['', 'sdd-snapshot', '', 'sdd-orchestrate-flow', 'y', '3', '', '', ''], BOTH);
    expect(result?.facts.invocations).toEqual([
      { harness: 'claude-code', command: '/sdd-snapshot', resumeCommand: '/sdd-orchestrate-flow' },
      { harness: 'codex-cli', command: '$sdd-snapshot', resumeCommand: '$sdd-orchestrate-flow' },
    ]);
  });
  it('records no form without a snapshot skill (prd-19 FR-06)', async () => {
    const { result } = await runScripted(['', 'none', 'n', 'n', 'n', 'n'], { detected: ['claude-code'] });
    expect(result?.facts.invocations).toEqual([]);
  });
});

describe('assistant questions: applicability and exclusion (prd-16 FR-02, FR-05, TC-06)', () => {
  it('skips the restart and bridge questions when no selected harness applies (FR-02, TC-06)', async () => {
    const { result, asked } = await runScripted(['', '', ''], { detected: ['opencode'] });
    expect(asked).toHaveLength(3);
    expect(asked.some((question) => question.includes('Restart sessions'))).toBe(false);
    expect(result?.flags).toEqual(['--harness', 'opencode']);
  });
  it.each([
    { answer: '1', selected: ['claude-code'], excluded: ['codex-cli', 'opencode'] },
    { answer: '8', selected: ['antigravity-cli'], excluded: THREE },
    { answer: 'none', selected: [], excluded: THREE },
  ])('turns the deselected detected harnesses into --exclude-harness for answer $answer (FR-05, TC-06)', async ({ answer, selected, excluded }) => {
    const { result } = await runScripted([answer, '', '', '', '', ''], { detected: THREE });
    expect(result?.flags).toEqual([...selected.flatMap((id) => ['--harness', id]), ...excluded.flatMap((id) => ['--exclude-harness', id])]);
    expect(result?.facts.excluded).toEqual(excluded);
  });
});

describe('assistant questions: context source (DEC-09, TC-15)', () => {
  it('skips the bridge question and names the mod when the install will use the mod', async () => {
    const { result, asked } = await runScripted(['', 'sdd-snapshot', '', 'sdd-orchestrate-flow', 'y', '3', '', ''], { ...BOTH, contextSource: 'mod' });
    expect(asked.some((question) => question.includes('status line bridge'))).toBe(false);
    expect(result?.flags.filter((flag) => flag.includes('statusline-bridge'))).toEqual([]);
    expect(result?.facts).toMatchObject({ contextSource: 'mod', statuslineBridge: null });
  });
  it('names no source when Claude Code is not selected', async () => {
    const { result } = await runScripted(['', '', ''], { detected: ['opencode'], contextSource: 'mod' });
    expect(result?.facts.contextSource).toBeNull();
  });
});
