import type { ModHost } from './host.js';
import { SEED_SWITCH_POLL_MS } from './mod-info.js';

export type SessionSwitchWait = { readonly endedId: string | undefined; readonly limitMs: number };

async function hasSwitched($: ModHost, endedId: string | undefined): Promise<boolean> {
  if (endedId === undefined) return false;
  try {
    return (await $.session.id()) !== endedId;
  } catch {
    return false;
  }
}

function delay($: ModHost, ms: number): Promise<void> {
  return new Promise((resolve) => { $.clock.after(ms, resolve); });
}

async function pollForSwitch($: ModHost, wait: SessionSwitchWait): Promise<boolean> {
  for (let waited = 0; waited < wait.limitMs; waited += SEED_SWITCH_POLL_MS) {
    await delay($, SEED_SWITCH_POLL_MS);
    if (await hasSwitched($, wait.endedId)) return true;
  }
  return false;
}

export async function waitForSessionSwitch($: ModHost, wait: SessionSwitchWait): Promise<boolean> {
  try {
    return await pollForSwitch($, wait);
  } catch {
    return false;
  }
}
