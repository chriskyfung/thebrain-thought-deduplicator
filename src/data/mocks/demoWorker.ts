import type { worker as demoWorker } from './browser.js';

let workerInstance: typeof demoWorker | null = null;
let started = false;
let starting: Promise<void> | null = null;
let stopping: Promise<void> | null = null;
let seq = 0;
let lastStartSeq = 0;
let lastStopSeq = 0;

async function performStop(): Promise<void> {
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

export async function startDemoWorker(): Promise<void> {
  const mySeq = ++seq;
  lastStartSeq = mySeq;

  while (!started) {
    if (stopping) {
      await stopping;
      continue;
    }
    if (!starting) {
      const attemptSeq = lastStartSeq;
      starting = (async () => {
        try {
          const { worker } = await import('./browser.js');
          workerInstance = worker;
          if (lastStopSeq > attemptSeq) return;
          await worker.start({ onUnhandledFrame: 'bypass' });
          started = true;
          if (lastStopSeq > attemptSeq) {
            await performStop();
          }
        } finally {
          starting = null;
        }
      })();
    }
    await starting;
    if (lastStopSeq > mySeq) return;
  }
}

export async function stopDemoWorker(): Promise<void> {
  const mySeq = ++seq;
  lastStopSeq = mySeq;

  if (starting) {
    try {
      await starting;
    } catch {
      // Start failure belongs to startDemoWorker callers, not stopDemoWorker.
    }
  }
  if (stopping) {
    await stopping;
  }
  if (!started || !workerInstance) return;
  stopping = performStop().finally(() => {
    stopping = null;
  });
  await stopping;
}

export function isDemoWorkerRunning(): boolean {
  return started;
}
