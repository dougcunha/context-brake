import { createHash } from 'node:crypto';
import { lstat, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FileSnapshot } from '../../core/contracts/changes.js';
import { assertWithinRepository, computeFileIdentity } from './path-boundary.js';

export async function computeSha256(content: string): Promise<string> {
  return createHash('sha256').update(content).digest('hex');
}

const ABSENT_CODES: ReadonlySet<string> = new Set(['ENOENT', 'ENOTDIR']);

export class ProjectFileUnreadableError extends Error {
  readonly code = 'PROJECT_FILE_UNREADABLE' as const;
  readonly path: string;

  constructor(path: string, cause: unknown) {
    const reason = (cause as NodeJS.ErrnoException | null)?.code ?? (cause instanceof Error ? cause.message : String(cause));
    super(`Cannot read ${path} (${reason}). ContextBrake stopped before it changed any file. Make the file, or the link that leads to it, readable for this user, and run the command again.`);
    this.name = 'ProjectFileUnreadableError';
    this.path = path;
  }
}

function absentOrThrow(path: string, error: unknown): null {
  if (ABSENT_CODES.has((error as NodeJS.ErrnoException | null)?.code ?? '')) return null;
  throw new ProjectFileUnreadableError(path, error);
}

export async function snapshotFile(projectRoot: string, relativePath: string): Promise<FileSnapshot> {
  const canonical = await assertWithinRepository(projectRoot, relativePath);
  const fullPath = resolve(projectRoot, relativePath);
  const linkStat = await lstat(fullPath).catch((error: unknown) => absentOrThrow(relativePath, error));
  if (!linkStat) {
    const identity = computeFileIdentity(canonical);
    return { path: relativePath, realPath: canonical, exists: false, content: null, sha256: null, isSymlink: false, fileIdentity: identity };
  }
  const isSymlink = linkStat.isSymbolicLink();
  const targetStat = await stat(fullPath).catch((error: unknown) => absentOrThrow(relativePath, error));
  if (!targetStat || !targetStat.isFile()) {
    const identity = computeFileIdentity(canonical, targetStat?.dev, targetStat?.ino);
    return { path: relativePath, realPath: canonical, exists: targetStat !== null, content: null, sha256: null, isSymlink, fileIdentity: identity };
  }
  const content = await readFile(canonical, 'utf8').catch((error: unknown) => { throw new ProjectFileUnreadableError(relativePath, error); });
  const sha256 = await computeSha256(content);
  const identity = computeFileIdentity(canonical, targetStat.dev, targetStat.ino);
  return { path: relativePath, realPath: canonical, exists: true, content, sha256, isSymlink, fileIdentity: identity };
}

export async function snapshotFiles(projectRoot: string, relativePaths: readonly string[]): Promise<FileSnapshot[]> {
  const results: FileSnapshot[] = [];
  for (const relativePath of relativePaths) {
    results.push(await snapshotFile(projectRoot, relativePath));
  }
  return results;
}
