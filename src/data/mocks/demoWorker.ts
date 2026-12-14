import { worker } from './browser.js';

let started = false;

export async function startDemoWorker(): Promise<void> {
  if (started) return;
  await worker.start({ onUnhandledFrame: 'bypass' });
  started = true;
}

export async function stopDemoWorker(): Promise<void> {
  if (!started) return;
  started = false;
  // Best-effort shutdown: the demo worker exiting must never propagate
  // failures back to demo-mode exit (or entry-failure recovery).
  try {
    await worker.stop();
  } catch {
    // Intentionally empty — shutdown failure must not block exit.
  }
}

export function isDemoWorkerRunning(): boolean {
  return started;
}
