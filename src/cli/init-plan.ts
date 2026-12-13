import { realpath } from 'node:fs/promises';
import { relative } from 'node:path';
import { getUserHome } from '../infrastructure/harnesses/common/path-helpers.js';
import { CliArgumentError } from './argument-validator.js';
import type { StatuslineBridgeRequest } from '../core/contracts/adapter.js';
import type { ContextBrakeConfig } from '../core/contracts/configuration.js';
import type { DiagnosticFinding } from '../core/contracts/diagnostics.js';
import type { HarnessId } from '../core/contracts/harness.js';
import { isAutoRestartWanted } from '../core/services/auto-restart-merge.js';
import { applyGitIgnore, isGitIgnoreEnabled } from '../core/services/gitignore-merge.js';
import { planInstallation, type InstallationResult } from '../core/services/installation-service.js';
import { NodeManifestStore } from '../infrastructure/storage/manifest-store.js';
import { readPackageVersion } from '../infrastructure/storage/package-metadata.js';
import { getAllAdapters } from '../infrastructure/harnesses/registry.js';
import { isGitRoot, isInsideGitWorkingTree, trackedOwnedFiles } from '../infrastructure/git/git-context.js';
import { NodeProcessRunner } from '../infrastructure/process/node-process-runner.js';
import { keptHandoffFindings } from './handoff-findings.js';
import { collectProjectSnapshots, collectRestartLogSnapshots } from './snapshot-helper.js';
import { buildHarnessContext, collectHarnessSources } from './detection-collector.js';
import { KEEP_UPDATES, type ConfigUpdates } from './init-config-updates.js';
import { loadInitConfigState } from './init-config-state.js';
import { trackedFilesFindings } from './gitignore-findings.js';
import type { CommandEnv } from './init-flow.js';

export type InitPlanRequest = {
  readonly harness: readonly HarnessId[];
  readonly excludeHarness: readonly HarnessId[];
  readonly statuslineBridge: StatuslineBridgeRequest;
  readonly noAutoRestart: boolean;
  readonly configUpdates?: (config: ContextBrakeConfig | null) => ConfigUpdates;
  readonly overwritePaths?: ReadonlySet<string>;
};

export type InitPlan = { readonly result: InstallationResult; readonly findings: readonly DiagnosticFinding[] };

async function extraFindings(request: InitPlanRequest, env: CommandEnv, result: InstallationResult): Promise<DiagnosticFinding[]> {
  const kept = request.noAutoRestart ? await keptHandoffFindings(env.projectRoot) : [];
  const tracked = await trackedOwnedFiles(env.runner ?? new NodeProcessRunner(), env.projectRoot, result.ignoredPaths);
  return [...result.findings, ...kept, ...trackedFilesFindings(tracked)];
}

async function assertCodexRoot(env: CommandEnv): Promise<void> {
  const home = getUserHome(env.userHome);
  const canonicalHome = await realpath(home).catch(() => home);
  if (relative(canonicalHome, env.projectRoot) === '') {
    throw new CliArgumentError('Installing Codex hooks in your home directory would affect every project. Run context-brake init in the project Git root.');
  }
  const runner = env.runner ?? new NodeProcessRunner();
  if (!await isGitRoot(runner, env.projectRoot)) {
    throw new CliArgumentError('Codex hooks require a Git working tree root. Run context-brake init from the repository root or use --exclude-harness codex-cli.');
  }
}

export async function planInit(env: CommandEnv, request: InitPlanRequest): Promise<InitPlan> {
  const { config, dropped, excluded, selection } = await loadInitConfigState(env.projectRoot, { include: request.harness, exclude: request.excludeHarness });
  const updates = request.configUpdates?.(config) ?? KEEP_UPDATES;
  const manifest = await new NodeManifestStore(env.projectRoot).load();
  const allSnapshots = [...await collectProjectSnapshots(env.projectRoot), ...(request.noAutoRestart ? await collectRestartLogSnapshots(env.projectRoot) : [])];
  const adapters = getAllAdapters();
  const ctx = buildHarnessContext(env, manifest, { statuslineBridge: request.statuslineBridge, autoRestart: isAutoRestartWanted(config?.autoRestart, updates.autoRestart), gitIgnore: isGitIgnoreEnabled(applyGitIgnore({ gitIgnore: config?.gitIgnore }, updates.gitIgnore)) });
  const result = await planInstallation({
    projectRoot: env.projectRoot, config, adapters, context: ctx, sources: await collectHarnessSources(adapters, ctx), selection, excluded,
    allSnapshots, previousManifest: manifest, insideGit: await isInsideGitWorkingTree(env.projectRoot),
    packageVersion: await readPackageVersion(), snapshotUpdate: updates.snapshot, debug: updates.debug, gitIgnore: updates.gitIgnore, autoRestart: updates.autoRestart, dropped,
    overwritePaths: request.overwritePaths,
  });
  if (result.detections.some((d) => d.harness === 'codex-cli' && d.state === 'project')) await assertCodexRoot(env);
  return { result, findings: await extraFindings(request, env, result) };
}
