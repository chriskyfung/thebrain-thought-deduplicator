import type { TheBrainEndpoints } from './endpoints.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NavigationQueue } from './navigation.js';

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeEndpoints(
  overrides: {
    getAppState?: ReturnType<typeof vi.fn>;
    openBrain?: ReturnType<typeof vi.fn>;
    activateThought?: ReturnType<typeof vi.fn>;
  } = {}
) {
  return {
    getAppState: overrides.getAppState ?? vi.fn().mockResolvedValue({}),
    openBrain: overrides.openBrain ?? vi.fn().mockResolvedValue({ success: true }),
    activateThought: overrides.activateThought ?? vi.fn().mockResolvedValue({ success: true }),
  };
}

type Endpoints = ReturnType<typeof makeEndpoints>;

type NavigationQueueEndpoints = Pick<
  TheBrainEndpoints,
  'getAppState' | 'openBrain' | 'activateThought'
>;

function buildQueue(
  endpoints: Endpoints,
  options?: { sleep?: (ms: number) => Promise<void>; verifyDelayMs?: number; retryDelayMs?: number }
) {
  return new NavigationQueue(endpoints as unknown as NavigationQueueEndpoints, options);
}

describe('NavigationQueue', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('runs already-active when app state matches', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockResolvedValue({
        currentBrainId: 'brainA',
        activeThoughtId: 'thoughtA',
        tabs: [{ brainId: 'brainA', activeThoughtId: 'thoughtA' }],
      }),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought });
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'already-active' });
    expect(activateThought).not.toHaveBeenCalled();
    expect(openBrain).not.toHaveBeenCalled();
  });

  it('focuses when existing tab already has the thought active', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        .mockResolvedValueOnce({
          currentBrainId: 'other',
          activeThoughtId: 'other-thought',
          tabs: [{ brainId: 'brainA', activeThoughtId: 'thoughtA' }],
        })
        .mockResolvedValue({
          currentBrainId: 'brainA',
          activeThoughtId: 'thoughtA',
        }),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue({}),
        activateThought,
      },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'focused' });
    expect(activateThought).toHaveBeenCalledTimes(1);
  });

  it('activates when existing tab has a different thought active', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        .mockResolvedValueOnce({
          currentBrainId: 'brainA',
          activeThoughtId: 'old-thought',
          tabs: [{ brainId: 'brainA', activeThoughtId: 'old-thought' }],
        })
        .mockResolvedValue({
          currentBrainId: 'brainA',
          activeThoughtId: 'thoughtA',
        }),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue({}),
        activateThought,
      },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'activated' });
    expect(activateThought).toHaveBeenCalledTimes(1);
  });

  it('opens the brain when no tab matches', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockResolvedValueOnce({ tabs: [] }).mockResolvedValue({
        currentBrainId: 'brainA',
        activeThoughtId: 'thoughtA',
        tabs: [],
      }),
    });
    const q = buildQueue(
      { getAppState, openBrain, activateThought },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'opened' });
    expect(openBrain).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenCalledTimes(1);
  });

  it('falls back to open-brain when app state throws', async () => {
    const q = buildQueue(
      {
        getAppState: vi.fn().mockRejectedValue(new Error('state down')),
        openBrain: vi.fn().mockResolvedValue({ success: true }),
        activateThought: vi.fn().mockResolvedValue({ success: true }),
      },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'opened' });
  });

  // REGRESSION TEST: a failed navigation must not wedge the queue for later clicks.
  // The first call's activateThought rejects; the second call must still run and succeed.
  it('recovers after activation failure so the next call still executes', async () => {
    const gate = deferred();
    const activateThought = vi
      .fn()
      .mockImplementationOnce(() => gate.promise) // first call rejects
      .mockResolvedValue({ success: true }); // second call succeeds
    const openBrain = vi.fn().mockResolvedValue({ success: true });
    const getAppState = vi.fn().mockResolvedValue({ tabs: [] });
    const q = buildQueue(
      { getAppState, openBrain, activateThought },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );

    const first = q.openAndNavigate('brainA', 'thoughtA');
    gate.reject(new Error('API down'));
    const second = q.openAndNavigate('brainA', 'thoughtB');

    gate.resolve(undefined);
    const [r1, r2] = await Promise.all([first, second]);

    expect(r1).toEqual({ ok: false, error: 'API down' });
    expect(r2).toEqual({ ok: true, action: 'opened' });
    expect(activateThought).toHaveBeenCalledTimes(3); // first initial + second initial + second verify retry
    expect(openBrain).toHaveBeenCalledTimes(2); // first + second initial (verify retries activate only)
  });

  it('recovers after openBrain failure so the next call still executes', async () => {
    const gate = deferred();
    const openBrain = vi
      .fn()
      .mockImplementationOnce(() => gate.promise) // first call rejects
      .mockResolvedValue({ success: true }); // second call succeeds
    const activateThought = vi.fn().mockResolvedValue({ success: true });
    const getAppState = vi.fn().mockResolvedValue({ tabs: [] });
    const q = buildQueue(
      { getAppState, openBrain, activateThought },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );

    const first = q.openAndNavigate('brainA', 'thoughtA');
    gate.reject(new Error('brain busy'));
    const second = q.openAndNavigate('brainA', 'thoughtB');

    gate.resolve(undefined);
    const [r1, r2] = await Promise.all([first, second]);

    expect(r1).toEqual({ ok: false, error: 'brain busy' });
    expect(r2).toEqual({ ok: true, action: 'opened' });
  });

  it('serializes calls: second call waits for the first', async () => {
    const gate = deferred();
    const activateThought = vi.fn(() => gate.promise);
    const q = buildQueue(
      {
        getAppState: vi.fn().mockResolvedValue({ tabs: [] }),
        openBrain: vi.fn().mockResolvedValue({}),
        activateThought,
      },
      { sleep: vi.fn().mockResolvedValue(undefined) }
    );

    const first = q.openAndNavigate('brainA', 'thoughtA');
    const second = q.openAndNavigate('brainA', 'thoughtB');

    // Flush microtasks via a macrotask so execute1 starts and blocks on gate.
    await new Promise((r) => setTimeout(r, 0));
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenLastCalledWith('brainA', 'thoughtA');

    gate.resolve(undefined);
    await Promise.all([first, second]);
    // Serialization preserved: both calls completed, second ran after first.
    expect(activateThought.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('an unexpected throw does not wedge the queue', async () => {
    const activateThought = vi.fn(() => {
      throw new Error('boom');
    });
    const q = buildQueue({
      getAppState: vi.fn().mockResolvedValue({ tabs: [] }),
      openBrain: vi.fn().mockResolvedValue({}),
      activateThought,
    });

    const r1 = await q.openAndNavigate('brainA', 'thoughtA');
    const r2 = await q.openAndNavigate('brainA', 'thoughtB');

    expect(r1).toEqual({ ok: false, error: 'boom' });
    expect(r2).toEqual({ ok: false, error: 'boom' });
    // Both calls executed — the queue was not wedged by the first throw.
    expect(activateThought).toHaveBeenCalledTimes(2);
  });

  // Activation verification tests (legacy _verifyActivationState parity)

  it('already-active branch does not verify activation state', async () => {
    const getAppState = vi.fn().mockResolvedValue({
      currentBrainId: 'brainA',
      activeThoughtId: 'thoughtA',
      tabs: [{ brainId: 'brainA', activeThoughtId: 'thoughtA' }],
    });
    const activateThought = vi.fn().mockResolvedValue({ success: true });
    const sleep = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue({}), activateThought },
      { sleep }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'already-active' });
    expect(activateThought).not.toHaveBeenCalled();
    expect(getAppState).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('focused branch verifies activation state and matches on first check', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValueOnce({
        currentBrainId: 'other',
        activeThoughtId: 'other-thought',
        tabs: [{ brainId: 'brainA', activeThoughtId: 'thoughtA' }],
      })
      .mockResolvedValue({
        currentBrainId: 'brainA',
        activeThoughtId: 'thoughtA',
      });
    const activateThought = vi.fn().mockResolvedValue({ success: true });
    const sleep = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue({}), activateThought },
      { sleep, verifyDelayMs: 250, retryDelayMs: 200 }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'focused' });
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(getAppState).toHaveBeenCalledTimes(2); // initial + verify
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it('activated branch verifies, mismatches, and retries activation once', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValueOnce({
        currentBrainId: 'brainA',
        activeThoughtId: 'old-thought',
        tabs: [{ brainId: 'brainA', activeThoughtId: 'old-thought' }],
      })
      .mockResolvedValue({
        currentBrainId: 'other',
        activeThoughtId: 'other-thought',
      });
    const activateThought = vi.fn().mockResolvedValue({ success: true });
    const sleep = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue({}), activateThought },
      { sleep, verifyDelayMs: 250, retryDelayMs: 200 }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'activated' });
    expect(activateThought).toHaveBeenCalledTimes(2); // initial + retry
    expect(getAppState).toHaveBeenCalledTimes(2); // initial + verify
    expect(sleep).toHaveBeenCalledTimes(2); // verify delay + retry delay
    expect(sleep).toHaveBeenCalledWith(250);
    expect(sleep).toHaveBeenCalledWith(200);
  });

  it('activated branch skips retry when verify getAppState throws', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValueOnce({
        currentBrainId: 'brainA',
        activeThoughtId: 'old-thought',
        tabs: [{ brainId: 'brainA', activeThoughtId: 'old-thought' }],
      })
      .mockRejectedValue(new Error('state down'));
    const activateThought = vi.fn().mockResolvedValue({ success: true });
    const sleep = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue({}), activateThought },
      { sleep }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'activated' });
    expect(activateThought).toHaveBeenCalledTimes(1); // no retry
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('opened branch verifies activation state after open + activate', async () => {
    const getAppState = vi.fn().mockResolvedValueOnce({ tabs: [] }).mockResolvedValue({
      currentBrainId: 'brainA',
      activeThoughtId: 'thoughtA',
    });
    const openBrain = vi.fn().mockResolvedValue({ success: true });
    const activateThought = vi.fn().mockResolvedValue({ success: true });
    const sleep = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, { sleep });
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: true, action: 'opened' });
    expect(openBrain).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(getAppState).toHaveBeenCalledTimes(2); // initial + verify
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('verify retry failure surfaces as { ok: false }', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValueOnce({
        currentBrainId: 'brainA',
        activeThoughtId: 'old-thought',
        tabs: [{ brainId: 'brainA', activeThoughtId: 'old-thought' }],
      })
      .mockResolvedValue({
        currentBrainId: 'other',
        activeThoughtId: 'other-thought',
      });
    const activateThought = vi
      .fn()
      .mockResolvedValueOnce({ success: true }) // initial
      .mockRejectedValue(new Error('retry boom')); // retry
    const sleep = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue({}), activateThought },
      { sleep }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result).toEqual({ ok: false, error: 'retry boom' });
    expect(activateThought).toHaveBeenCalledTimes(2);
  });
});
