import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockStart = vi.fn();
const mockStop = vi.fn(() => Promise.resolve());

vi.mock('./browser.js', () => ({
  worker: { start: mockStart, stop: mockStop },
}));

beforeEach(() => {
  mockStart.mockClear();
  mockStop.mockClear();
  vi.resetModules();
});

async function importModule() {
  return await import('./demoWorker.js');
}

describe('startDemoWorker', () => {
  it('calls worker.start once with bypass for unhandled requests', async () => {
    const { startDemoWorker } = await importModule();
    await startDemoWorker();
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledWith({ onUnhandledFrame: 'bypass' });
  });

  it('is idempotent: does not call worker.start again if already started', async () => {
    const { startDemoWorker } = await importModule();
    await startDemoWorker();
    await startDemoWorker();
    await startDemoWorker();
    expect(mockStart).toHaveBeenCalledTimes(1);
  });
});

describe('stopDemoWorker', () => {
  it('calls worker.stop after start', async () => {
    const { startDemoWorker, stopDemoWorker } = await importModule();
    await startDemoWorker();
    await stopDemoWorker();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('does nothing if not started', async () => {
    const { stopDemoWorker } = await importModule();
    await stopDemoWorker();
    expect(mockStop).not.toHaveBeenCalled();
  });

  it('allows start again after stop', async () => {
    const { startDemoWorker, stopDemoWorker } = await importModule();
    await startDemoWorker();
    await stopDemoWorker();
    await startDemoWorker();
    expect(mockStart).toHaveBeenCalledTimes(2);
  });
});

describe('isDemoWorkerRunning', () => {
  it('returns false before start', async () => {
    const { isDemoWorkerRunning } = await importModule();
    expect(isDemoWorkerRunning()).toBe(false);
  });

  it('returns true after start', async () => {
    const { startDemoWorker, isDemoWorkerRunning } = await importModule();
    await startDemoWorker();
    expect(isDemoWorkerRunning()).toBe(true);
  });

  it('returns false after stop', async () => {
    const { startDemoWorker, stopDemoWorker, isDemoWorkerRunning } = await importModule();
    await startDemoWorker();
    await stopDemoWorker();
    expect(isDemoWorkerRunning()).toBe(false);
  });

  it('waits for worker.stop before resolving', async () => {
    mockStop.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 200)));

    const { startDemoWorker, stopDemoWorker } = await importModule();
    await startDemoWorker();
    const stopPromise = stopDemoWorker();
    // stopDemoWorker awaits worker.stop(): it must not settle before worker.stop() settles.
    let settled = false;
    stopPromise.then(() => {
      settled = true;
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(settled).toBe(false);
    await expect(stopPromise).resolves.toBeUndefined();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('resolves immediately when worker.stop rejects', async () => {
    mockStop.mockRejectedValueOnce(new Error('boom'));

    const { startDemoWorker, stopDemoWorker } = await importModule();
    await startDemoWorker();
    await expect(stopDemoWorker()).resolves.toBeUndefined();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });
});
