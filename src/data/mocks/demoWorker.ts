import { worker } from './browser.js';

let started = false;

export async function startDemoWorker(): Promise<void> {
  if (started) return;
  await worker.start({ onUnhandledFrame: 'bypass' });
  started = true;
}

export function stopDemoWorker(): void {
  if (!started) return;
  worker.stop();
  started = false;
}

export function isDemoWorkerRunning(): boolean {
  return started;
}
