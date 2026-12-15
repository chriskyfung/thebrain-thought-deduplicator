import type { worker as demoWorker } from './browser.js';

let started = false;
let workerInstance: typeof demoWorker | null = null;

export async function startDemoWorker(): Promise<void> {
  if (started) return;
  const { worker } = await import('./browser.js');
  workerInstance = worker;
  await worker.start({ onUnhandledFrame: 'bypass' });
  started = true;
}

export async function stopDemoWorker(): Promise<void> {
  if (!started || !workerInstance) return;
  started = false;
  // Best-effort shutdown: the demo worker exiting must never propagate
  // failures back to demo-mode exit (or entry-failure recovery).
  try {
    await workerInstance.stop();
  } catch {
    // Intentionally empty — shutdown failure must not block exit.
  }
}

export function isDemoWorkerRunning(): boolean {
  return started;
}
