import { afterEach, describe, expect, it } from 'vitest';
import { seedText } from '../../src/core/services/auto-restart-notices.js';
import { SEED_SWITCH_POLL_MS } from '../../src/infrastructure/harnesses/claude-code/mod/mod-info.js';
import { cleanupScenes, settleClear, signalTurn, startScene, waitForCodes, type Scene } from '../fixtures/claude-mod-scene.js';

const JEV_HANDOFF = 'jev-handoff';
const SHORT_TIMEOUT_MS = 2_000;

afterEach(cleanupScenes);

function guardState(scene: Scene): unknown {
  return scene.state.store.get(`contextbrake:autorestart:${scene.root}`);
}

describe('configured restart command', () => {
  it('runs the configured command instead of clear', async () => {
    const scene = await startScene({ restart: { restartCommand: JEV_HANDOFF } });
    await signalTurn(scene);
    expect(scene.state.clears).toEqual([JEV_HANDOFF]);
  });

  it('still seeds after the switch when only the command changes', async () => {
    const scene = await startScene({ restart: { restartCommand: JEV_HANDOFF } });
    scene.state.switchAtTick = 2;
    await signalTurn(scene, 1);
    await settleClear(scene);
    expect(scene.state.seeds).toEqual([seedText()]);
  });

  it('waits up to the configured switch timeout before the seed', async () => {
    const scene = await startScene({ restart: { switchTimeoutMs: SHORT_TIMEOUT_MS } });
    await signalTurn(scene);
    await settleClear(scene);
    expect(scene.state.ticks).toBe(SHORT_TIMEOUT_MS / SEED_SWITCH_POLL_MS);
    expect(scene.state.seeds).toEqual([seedText()]);
  });
});

describe('seed "none": the restart command seeds the new session itself', () => {
  it('sends no seed and marks the session seeded once the session id changes', async () => {
    const scene = await startScene({ restart: { restartCommand: JEV_HANDOFF, seed: 'none' } });
    scene.state.switchAtTick = 3;
    await signalTurn(scene, 1);
    await settleClear(scene);
    expect(scene.state.ticks).toBe(3);
    expect(scene.state.seeds).toEqual([]);
    expect(guardState(scene)).toEqual({ consecutive: 1, toolCallsSinceSeed: 0 });
  });

  it('rolls back and reports a rejection when the session id does not change in time', async () => {
    const scene = await startScene({ restart: { restartCommand: JEV_HANDOFF, seed: 'none', switchTimeoutMs: SHORT_TIMEOUT_MS } });
    await signalTurn(scene, 1);
    await settleClear(scene);
    expect(scene.state.ticks).toBe(SHORT_TIMEOUT_MS / SEED_SWITCH_POLL_MS);
    expect(scene.state.seeds).toEqual([]);
    expect(await waitForCodes(scene, 2)).toEqual(['RESTARTED', 'ERROR_RESTART_REJECTED']);
    expect(guardState(scene)).toMatchObject({ consecutive: 0 });
  });

  it('reports a rejection when the configured command is refused', async () => {
    const scene = await startScene({ restart: { restartCommand: JEV_HANDOFF, seed: 'none' } });
    await signalTurn(scene);
    await settleClear(scene, 'reject');
    expect(scene.state.seeds).toEqual([]);
    expect(await waitForCodes(scene, 2)).toEqual(['RESTARTED', 'ERROR_RESTART_REJECTED']);
  });
});
