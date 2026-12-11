import { DEFAULT_RESTART_COMMAND, DEFAULT_RESTART_SEED_MODE, DEFAULT_SWITCH_TIMEOUT_MS, MAX_SWITCH_TIMEOUT_MS, MIN_SWITCH_TIMEOUT_MS, RESTART_SEED_MODES, type AutoRestartConfig, type RestartSeedMode } from '../../core/contracts/auto-restart.js';
import { skillNameProblem } from '../../core/contracts/skill-name.js';
import { askValidated } from './ask.js';
import type { PromptPort } from './prompt-port.js';
import type { RestartCommandFact, Validation } from './types.js';
import type { PromptSpec } from './ui-prompt.js';

export type RestartCommandChoice = { readonly fact: RestartCommandFact; readonly flags: readonly string[] };

const COMMAND_SEED_MODE: RestartSeedMode = 'none';
const COMMAND_SWITCH_TIMEOUT_MS = 120_000;
const SEED_HINTS: Readonly<Record<RestartSeedMode, string>> = {
  'after-switch': 'ContextBrake sends its resume prompt to the new session',
  none: 'the command seeds the new session itself, as /jev-handoff does',
};
const TIMEOUT_RULE = `The switch timeout must be an integer from ${MIN_SWITCH_TIMEOUT_MS} to ${MAX_SWITCH_TIMEOUT_MS} (milliseconds).`;

function commandSpec(current: string): PromptSpec {
  return {
    line: `Claude Code restart command, without a leading slash (Enter keeps [${current}]): `,
    ui: { kind: 'text', message: 'Slash command that opens the new session in Claude Code, without a leading slash (clear, or another plugin\'s command such as jev-handoff)', placeholder: `Enter keeps ${current}` },
  };
}

function validateCommand(current: string): (answer: string) => Validation<string> {
  return (answer) => {
    if (answer === '') return { value: current };
    const problem = skillNameProblem(answer);
    return problem === null ? { value: answer } : { error: `The restart command needs a bare command name: ${problem}.` };
  };
}

function seedSpec(current: RestartSeedMode): PromptSpec {
  return {
    line: `Seed prompt after the restart, ${RESTART_SEED_MODES.join(' or ')} [${current}]: `,
    ui: { kind: 'select', message: 'Who sends the first prompt of the new session', options: RESTART_SEED_MODES.map((value) => ({ value, label: value, hint: SEED_HINTS[value] })), initial: current },
  };
}

function validateSeed(current: RestartSeedMode): (answer: string) => Validation<RestartSeedMode> {
  return (answer) => {
    if (answer === '') return { value: current };
    const mode = RESTART_SEED_MODES.find((candidate) => candidate === answer);
    return mode === undefined ? { error: `Answer ${RESTART_SEED_MODES.join(' or ')}.` } : { value: mode };
  };
}

function timeoutSpec(current: number): PromptSpec {
  return {
    line: `Switch timeout in milliseconds, ${MIN_SWITCH_TIMEOUT_MS}-${MAX_SWITCH_TIMEOUT_MS} [${current}]: `,
    ui: { kind: 'text', message: `How long ContextBrake waits for the new session, in milliseconds (${MIN_SWITCH_TIMEOUT_MS}-${MAX_SWITCH_TIMEOUT_MS})`, placeholder: `Enter keeps ${current}` },
  };
}

function validateTimeout(current: number): (answer: string) => Validation<number> {
  return (answer) => {
    if (answer === '') return { value: current };
    const value = /^\d+$/.test(answer) ? Number(answer) : Number.NaN;
    return value >= MIN_SWITCH_TIMEOUT_MS && value <= MAX_SWITCH_TIMEOUT_MS ? { value } : { error: TIMEOUT_RULE };
  };
}

function storedFact(stored: AutoRestartConfig | undefined): RestartCommandFact {
  return {
    command: stored?.restartCommand ?? DEFAULT_RESTART_COMMAND,
    seed: stored?.seed ?? DEFAULT_RESTART_SEED_MODE,
    switchTimeoutMs: stored?.switchTimeoutMs ?? DEFAULT_SWITCH_TIMEOUT_MS,
  };
}

function changedFlags(before: RestartCommandFact, after: RestartCommandFact): string[] {
  return [
    after.command === before.command ? [] : ['--restart-command', after.command],
    after.seed === before.seed ? [] : ['--restart-seed', after.seed],
    after.switchTimeoutMs === before.switchTimeoutMs ? [] : ['--switch-timeout', String(after.switchTimeoutMs)],
  ].flat();
}

async function askCommandDetails(stored: AutoRestartConfig | undefined, command: string, prompts: PromptPort): Promise<RestartCommandFact | null> {
  const seed = await askValidated(prompts, seedSpec(stored?.seed ?? COMMAND_SEED_MODE), validateSeed(stored?.seed ?? COMMAND_SEED_MODE));
  if (seed === null) return null;
  const timeout = await askValidated(prompts, timeoutSpec(stored?.switchTimeoutMs ?? COMMAND_SWITCH_TIMEOUT_MS), validateTimeout(stored?.switchTimeoutMs ?? COMMAND_SWITCH_TIMEOUT_MS));
  if (timeout === null) return null;
  return { command, seed: seed.value, switchTimeoutMs: timeout.value };
}

export async function askRestartCommand(stored: AutoRestartConfig | undefined, prompts: PromptPort): Promise<RestartCommandChoice | null> {
  const before = storedFact(stored);
  const command = await askValidated(prompts, commandSpec(before.command), validateCommand(before.command));
  if (command === null) return null;
  const defaults = { command: command.value, seed: DEFAULT_RESTART_SEED_MODE, switchTimeoutMs: DEFAULT_SWITCH_TIMEOUT_MS };
  const fact = command.value === DEFAULT_RESTART_COMMAND ? defaults : await askCommandDetails(stored, command.value, prompts);
  if (fact === null) return null;
  return { fact, flags: changedFlags(before, fact) };
}
