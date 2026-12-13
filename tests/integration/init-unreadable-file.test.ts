import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from '../../src/cli/main.js';
import { cliErrorSchema } from '../../src/core/contracts/diagnostics.js';
import { fakeOverheadMeasurer } from '../helpers/fake-overhead-measurer.js';
import { makeGitProject, removeProject } from '../helpers/gitignore-world.js';

const blocked = vi.hoisted(() => ({ on: false }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>();
  function deny(path: unknown): boolean { return blocked.on && String(path).replaceAll('\\', '/').endsWith('.claude/settings.local.json'); }
  function failure(): Error { return Object.assign(new Error('UNKNOWN: unknown error, lstat'), { code: 'UNKNOWN' }); }
  return {
    ...original,
    lstat: vi.fn((path: string, ...rest: []) => (deny(path) ? Promise.reject(failure()) : original.lstat(path, ...rest))),
  };
});

const ENV = { overheadMeasurer: fakeOverheadMeasurer, terminal: { stdinIsTty: false, stdoutIsTty: false } };

async function treeHashes(root: string): Promise<Record<string, string>> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile() && !relative(root, join(e.parentPath, e.name)).startsWith('.git' + (process.platform === 'win32' ? '\\' : '/')));
  const pairs = await Promise.all(files.map(async (e) => {
    const full = join(e.parentPath, e.name);
    return [relative(root, full).replaceAll('\\', '/'), createHash('sha256').update(await readFile(full)).digest('hex')] as const;
  }));
  return Object.fromEntries(pairs.sort(([a], [b]) => a.localeCompare(b)));
}

describe('init stops before any write when a project file cannot be read', () => {
  let root = '';
  beforeEach(async () => { root = await makeGitProject(); blocked.on = false; });
  afterEach(async () => { blocked.on = false; vi.restoreAllMocks(); await removeProject(root); });

  it('reports PROJECT_FILE_UNREADABLE and leaves every file byte-identical', async () => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    expect(await main(['init', '--harness', 'claude-code', '--auto-restart', '--yes'], { projectRoot: root, ...ENV })).toBe(0);
    const before = await treeHashes(root);
    expect(Object.keys(before)).toEqual(expect.arrayContaining(['.gitignore', 'context-brake.config.json', '.context-brake/manifest.json']));
    const out: string[] = [];
    vi.mocked(process.stdout.write).mockImplementation((chunk: unknown) => { out.push(String(chunk)); return true; });
    blocked.on = true;
    const code = await main(['init', '--harness', 'claude-code', '--auto-restart', '--restart-command', 'jev-handoff', '--restart-seed', 'none', '--yes', '--json'], { projectRoot: root, ...ENV });
    expect(code).toBe(2);
    const doc = cliErrorSchema.parse(JSON.parse(out.join('')));
    expect(doc.error.code).toBe('PROJECT_FILE_UNREADABLE');
    expect(doc.error.message).toContain('.claude/settings.local.json (UNKNOWN)');
    expect(await treeHashes(root)).toEqual(before);
  });
});
