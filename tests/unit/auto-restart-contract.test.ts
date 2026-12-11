import { describe, expect, it } from 'vitest';
import { restartLogSchema } from '../../src/core/contracts/restart-log.js';
import { configurationSchema, DEFAULT_CONFIG } from '../../src/core/contracts/configuration.js';

const VALID_LOG = { v: 2, harness: 'claude-code', componentVersion: '1.0.0', harnessVersion: '2.1.289', records: [{ at: '2026-10-04T21:00:00.000Z', code: 'RESTARTED' }] };

function parseWith(autoRestart: unknown) {
  return configurationSchema.safeParse({ ...DEFAULT_CONFIG, autoRestart });
}

describe('autoRestart configuration block (FR-07, DEC-09, TC-08)', () => {
  it('accepts the block and defaults the limit to 2', () => {
    const result = parseWith({});
    expect(result.success).toBe(true);
    expect(result.data?.autoRestart?.maxConsecutiveRestarts).toBe(2);
  });

  it('accepts the documented range 1 to 10', () => {
    expect(parseWith({ maxConsecutiveRestarts: 1 }).success).toBe(true);
    expect(parseWith({ maxConsecutiveRestarts: 10 }).success).toBe(true);
  });

  it.each([0, 11, 1.5])('rejects the limit %s', (value) => {
    expect(parseWith({ maxConsecutiveRestarts: value }).success).toBe(false);
  });

  it('rejects unknown keys inside the block', () => {
    expect(parseWith({ maxConsecutiveRestarts: 2, enabled: true }).success).toBe(false);
  });
});

describe('autoRestart restart command options', () => {
  it('accepts a restart command, the seed modes, and a switch timeout', () => {
    const result = parseWith({ restartCommand: 'jev-handoff', seed: 'none', switchTimeoutMs: 120_000 });
    expect(result.success).toBe(true);
    expect(result.data?.autoRestart).toEqual({ maxConsecutiveRestarts: 2, restartCommand: 'jev-handoff', seed: 'none', switchTimeoutMs: 120_000 });
    expect(parseWith({ restartCommand: 'plugin:restart', seed: 'after-switch' }).success).toBe(true);
  });

  it('leaves the options out when they are not set', () => {
    expect(parseWith({}).data?.autoRestart).toEqual({ maxConsecutiveRestarts: 2 });
  });

  it.each(['/jev-handoff', 'Jev', '', 'two words'])('rejects the restart command %j', (value) => {
    expect(parseWith({ restartCommand: value }).success).toBe(false);
  });

  it('rejects an unknown seed mode', () => {
    expect(parseWith({ seed: 'before-switch' }).success).toBe(false);
  });

  it.each([999, 600_001, 1500.5])('rejects the switch timeout %s', (value) => {
    expect(parseWith({ switchTimeoutMs: value }).success).toBe(false);
  });

  it('accepts the switch timeout limits 1000 and 600000', () => {
    expect(parseWith({ switchTimeoutMs: 1_000 }).success).toBe(true);
    expect(parseWith({ switchTimeoutMs: 600_000 }).success).toBe(true);
  });
});

describe('compatibility (NFR-03, TC-24)', () => {
  it('keeps configurations without the block valid', () => {
    const result = configurationSchema.safeParse(DEFAULT_CONFIG);
    expect(result.success).toBe(true);
    expect(result.data?.autoRestart).toBeUndefined();
  });
});

describe('mod log shape (DEC-10)', () => {
  it('accepts a log of coded records', () => {
    expect(restartLogSchema.safeParse(VALID_LOG).success).toBe(true);
  });

  it('rejects unknown codes and any free-text field', () => {
    expect(restartLogSchema.safeParse({ ...VALID_LOG, records: [{ at: 'x', code: 'UNKNOWN' }] }).success).toBe(false);
    expect(restartLogSchema.safeParse({ ...VALID_LOG, records: [{ at: 'x', code: 'RESTARTED', text: 'leak' }] }).success).toBe(false);
  });
});
