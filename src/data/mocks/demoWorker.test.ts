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

describe('lifecycle serialization', () => {
  it('deduplicates concurrent startDemoWorker calls to one worker.start', async () => {
    let resolveStart!: () => void;
    mockStart.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve;
        })
    );

    const { startDemoWorker, isDemoWorkerRunning } = await importModule();
    const p1 = startDemoWorker();
    const p2 = startDemoWorker();

    await vi.waitFor(() => {
      expect(mockStart).toHaveBeenCalledTimes(1);
    });
    expect(isDemoWorkerRunning()).toBe(false);

    resolveStart();
    await Promise.all([p1, p2]);
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(isDemoWorkerRunning()).toBe(true);
  });

  it('stops worker and leaves isDemoWorkerRunning false when stopDemoWorker races an in-flight start', async () => {
    let resolveStart!: () => void;
    mockStart.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveStart = resolve;
        })
    );

    const { startDemoWorker, stopDemoWorker, isDemoWorkerRunning } = await importModule();
    const startPromise = startDemoWorker();

    await vi.waitFor(() => {
      expect(mockStart).toHaveBeenCalledTimes(1);
    });

    const stopPromise = stopDemoWorker();
    resolveStart();

    await Promise.all([startPromise, stopPromise]);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(isDemoWorkerRunning()).toBe(false);
  });

  it('propagates start rejection to startDemoWorker, resolves stopDemoWorker, and allows retry', async () => {
    let rejectStart!: (err: Error) => void;
    mockStart.mockImplementationOnce(
      () =>
        new Promise<void>((_, reject) => {
          rejectStart = reject;
        })
    );

    const { startDemoWorker, stopDemoWorker, isDemoWorkerRunning } = await importModule();
    const startPromise = startDemoWorker();

    await vi.waitFor(() => {
      expect(mockStart).toHaveBeenCalledTimes(1);
    });

    const stopPromise = stopDemoWorker();
    rejectStart(new Error('sw failed'));

    await expect(startPromise).rejects.toThrow('sw failed');
    await expect(stopPromise).resolves.toBeUndefined();
    expect(mockStop).not.toHaveBeenCalled();
    expect(isDemoWorkerRunning()).toBe(false);

    mockStart.mockResolvedValueOnce(undefined);
    await expect(startDemoWorker()).resolves.toBeUndefined();
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(isDemoWorkerRunning()).toBe(true);
  });

  it('waits for an in-flight stop before starting again', async () => {
    let resolveStop!: () => void;
    mockStop.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveStop = resolve;
        })
    );

    const { startDemoWorker, stopDemoWorker, isDemoWorkerRunning } = await importModule();
    await startDemoWorker();

    const stopPromise = stopDemoWorker();
    const restartPromise = startDemoWorker();

    // Restart must not invoke worker.start until worker.stop finishes.
    await new Promise((r) => setTimeout(r, 20));
    expect(mockStart).toHaveBeenCalledTimes(1);

    resolveStop();
    await Promise.all([stopPromise, restartPromise]);
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(isDemoWorkerRunning()).toBe(true);
  });
});
