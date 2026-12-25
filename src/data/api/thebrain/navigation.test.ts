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
    openBrain: overrides.openBrain ?? vi.fn().mockResolvedValue(undefined),
    activateThought: overrides.activateThought ?? vi.fn().mockResolvedValue(undefined),
  };
}

type Endpoints = ReturnType<typeof makeEndpoints>;

type NavigationQueueEndpoints = Pick<
  TheBrainEndpoints,
  'getAppState' | 'openBrain' | 'activateThought'
>;

function buildQueue(
  endpoints: Endpoints,
  options?: {
    sleep?: (ms: number) => Promise<void>;
    pollIntervalMs?: number;
    tabReadyTimeoutMs?: number;
    activationTimeoutMs?: number;
    stateReadAttempts?: number;
  }
) {
  return new NavigationQueue(endpoints as unknown as NavigationQueueEndpoints, options);
}

// Fast-test options: immediate sleeps and tiny timeouts so poll loops never
// spin on real wall-clock time during tests.
function fastOptions() {
  return {
    sleep: vi.fn().mockResolvedValue(undefined),
    pollIntervalMs: 10,
    tabReadyTimeoutMs: 100,
    activationTimeoutMs: 100,
  };
}

function stateWithTabs(
  currentBrainId: string | null,
  activeThoughtId: string | null,
  tabs: Array<{ brainId: string; isActive?: boolean; activeThoughtId: string | null }>
) {
  return {
    currentBrainId,
    currentBrainName: null,
    activeThoughtId,
    activeThoughtName: null,
    isLoggedIn: true,
    userId: null,
    tabs: tabs.map((t) => ({
      ...t,
      brainName: null,
      activeThoughtName: null,
      id: `tab-${t.brainId}`,
    })),
  };
}

function tab(brainId: string, activeThoughtId: string | null, isActive = true) {
  return { brainId, isActive, activeThoughtId };
}

describe('NavigationQueue', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('already-active when foreground already matches target', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        .mockResolvedValue(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought });
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('already-active');
    expect(activateThought).not.toHaveBeenCalled();
    expect(openBrain).not.toHaveBeenCalled();
  });

  // REGRESSION: unreadable /app/state must fail closed — never openBrain on a guess.
  it('fails closed when getAppState throws (never opens a brain)', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockRejectedValue(new Error('state down')),
      openBrain: vi.fn().mockResolvedValue(undefined),
      activateThought: vi.fn().mockResolvedValue(undefined),
    });
    const q = buildQueue(
      { getAppState, openBrain, activateThought },
      { sleep: vi.fn().mockResolvedValue(undefined), stateReadAttempts: 2 }
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('/app/state');
    expect(openBrain).not.toHaveBeenCalled();
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('fails closed when tabs payload is malformed (never opens a brain)', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockResolvedValue({ tabs: 'not-an-array' }),
      openBrain: vi.fn().mockResolvedValue(undefined),
      activateThought: vi.fn().mockResolvedValue(undefined),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought });
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(false);
    expect(openBrain).not.toHaveBeenCalled();
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('already-active works even when tabs is null (foreground check precedes tab inspection)', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockResolvedValue({
        currentBrainId: 'brainA',
        activeThoughtId: 'thoughtA',
        tabs: null,
      }),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought });
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('already-active');
    expect(activateThought).not.toHaveBeenCalled();
    expect(openBrain).not.toHaveBeenCalled();
  });

  // Option B: focused means the thought is already active in its tab — do not
  // call activateThought (that would switch the foreground tab).
  it('focused when existing tab already has the thought active: no activate call', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        .mockResolvedValue(
          stateWithTabs('other', 'other-thought', [tab('brainA', 'thoughtA', false)])
        ),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue(undefined),
        activateThought,
      },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('focused');
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('activates when existing tab has a different thought active', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        // 1 snapshot: existing tab brainA/old-thought
        .mockResolvedValueOnce(
          stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')])
        )
        // 2 _findTab: same existing tab (different thought) -> activate path
        .mockResolvedValueOnce(
          stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')])
        )
        // 3 activation poll: target thought now active
        .mockResolvedValue(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue(undefined),
        activateThought,
      },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('activated');
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenLastCalledWith('brainA', 'thoughtA');
  });

  it('activated branch retries activation once when target thought does not become active', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        // 1 snapshot: existing tab brainA/old-thought
        .mockResolvedValueOnce(
          stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')])
        )
        // 2 _findTab: same existing tab -> activate path
        .mockResolvedValueOnce(
          stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')])
        )
        // 3+ activation polls: still old-thought (never becomes ready) -> retry
        .mockResolvedValue(stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')])),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue(undefined),
        activateThought,
      },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('activated');
    expect(activateThought).toHaveBeenCalledTimes(2); // initial + retry
  });

  it('opens the brain when no tab matches, activates once the tab appears', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        // 1 snapshot: no tabs
        .mockResolvedValueOnce({ tabs: [] })
        // 2 pre-open re-check: still no tabs
        .mockResolvedValueOnce({ tabs: [] })
        // openBrain succeeds (no body)
        .mockResolvedValue(undefined)
        // 3-5 tab-ready polls: still nothing
        .mockResolvedValueOnce({ tabs: [] })
        .mockResolvedValueOnce({ tabs: [] })
        // 6 tab-ready poll: tab exists
        .mockResolvedValueOnce(stateWithTabs('brainA', null, [tab('brainA', null, true)]))
        // 7 activation poll: matched
        .mockResolvedValue(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('opened');
    expect(openBrain).toHaveBeenCalledTimes(1);
    expect(openBrain).toHaveBeenCalledWith('brainA');
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenLastCalledWith('brainA', 'thoughtA');
  });

  it('does not activate when the tab never becomes ready after open', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockResolvedValue({ tabs: [] }),
      openBrain: vi.fn().mockResolvedValue(undefined),
      activateThought: vi.fn().mockResolvedValue(undefined),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('did not become ready');
    expect(openBrain).toHaveBeenCalledTimes(1); // exactly once — no retry-open
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('openBrain failure surfaces as ok:false and never activates', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi.fn().mockResolvedValue({ tabs: [] }),
      openBrain: vi.fn().mockRejectedValue(new Error('brain busy')),
      activateThought: vi.fn().mockResolvedValue(undefined),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('brain busy');
    expect(openBrain).toHaveBeenCalledTimes(1);
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('pre-open re-check catches an externally opened tab and skips openBrain', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        // 1 snapshot: no tabs
        .mockResolvedValueOnce({ tabs: [] })
        // 2 pre-open re-check: tab now exists externally with the thought active
        .mockResolvedValueOnce(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])),
    });
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('focused');
    expect(openBrain).not.toHaveBeenCalled();
    expect(activateThought).not.toHaveBeenCalled();
  });

  // REGRESSION: a failed navigation must not wedge the queue for later clicks.
  it('recovers after activation failure so the next call still executes', async () => {
    const gate = deferred();
    const activateThought = vi
      .fn()
      .mockImplementationOnce(() => gate.promise) // first call rejects
      .mockResolvedValue(undefined); // second call succeeds
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const getAppState = vi
      .fn()
      .mockResolvedValue(stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]));
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());

    const first = q.openAndNavigate('brainA', 'thoughtA');
    gate.reject(new Error('API down'));
    const second = q.openAndNavigate('brainA', 'thoughtB');

    gate.resolve(undefined);
    const [r1, r2] = await Promise.all([first, second]);

    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toBe('API down');
    expect(r2.ok).toBe(true);
    if (r2.ok) expect(r2.action).toBe('activated');
    // first: 1 rejecting activate; second: 1 initial + 1 retry after poll timeout
    expect(activateThought).toHaveBeenCalledTimes(3);
    expect(openBrain).not.toHaveBeenCalled();
  });

  // REGRESSION: queue not wedged when openBrain/tab-ready fails — later clicks still run.
  it('recovers after tab-ready timeout so the next call still executes', async () => {
    const getAppState = vi.fn().mockResolvedValue({ tabs: [] });
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());

    const first = q.openAndNavigate('brainA', 'thoughtA');
    const second = q.openAndNavigate('brainA', 'thoughtB');

    const [r1, r2] = await Promise.all([first, second]);

    expect(r1.ok).toBe(false);
    expect(r2.ok).toBe(false);
    expect(openBrain).toHaveBeenCalledTimes(2); // once per call, no retry-open
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('serializes calls: second call waits for the first', async () => {
    const gate = deferred();
    const activateThought = vi.fn(() => gate.promise);
    const getAppState = vi
      .fn()
      .mockResolvedValue(stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]));
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue(undefined),
        activateThought,
      },
      fastOptions()
    );

    const first = q.openAndNavigate('brainA', 'thoughtA');
    const second = q.openAndNavigate('brainA', 'thoughtB');

    // Flush microtasks so execute1 starts and blocks on gate.
    await new Promise((r) => setTimeout(r, 0));
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenLastCalledWith('brainA', 'thoughtA');

    gate.resolve(undefined);
    await Promise.all([first, second]);
    // Serialization preserved: both calls completed, second ran after first.
    expect(activateThought.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('an unexpected throw does not wedge the queue', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValue(stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]));
    const activateThought = vi.fn(() => {
      throw new Error('boom');
    });
    const q = buildQueue({
      getAppState,
      openBrain: vi.fn().mockResolvedValue(undefined),
      activateThought,
    });

    const r1 = await q.openAndNavigate('brainA', 'thoughtA');
    const r2 = await q.openAndNavigate('brainA', 'thoughtB');

    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toBe('boom');
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error).toBe('boom');
    expect(activateThought).toHaveBeenCalledTimes(2);
  });

  it('brainId matching is case- and whitespace-insensitive', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        .mockResolvedValue(stateWithTabs('brainA', 'thoughtA', [tab('  BrainA ', 'thoughtA')])),
    });
    const q = buildQueue({
      getAppState,
      openBrain: vi.fn().mockResolvedValue(undefined),
      activateThought,
    });
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('already-active');
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('foreground restore: activation switches foreground, then restore puts user back', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        // 1 snapshot: foreground brainA/seed-thought
        .mockResolvedValueOnce(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        )
        // 2 _findTab brainB: existing tab with a DIFFERENT thought -> activate path
        .mockResolvedValueOnce(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        )
        // 3 activation poll: target thought now active in brainB tab
        .mockResolvedValueOnce(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')]))
        // 4 restore poll: foreground back to brainA/seed-thought
        .mockResolvedValue(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        ),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue(undefined),
        activateThought,
      },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.action).toBe('activated');
      expect(result.foregroundRestored).toBe(true);
    }
    expect(activateThought).toHaveBeenCalledWith('brainB', 'thoughtB');
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(1);
  });

  it('foreground restore is skipped when snapshot has no active thought', async () => {
    const { getAppState, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        // 1 snapshot: foreground brainA, no active thought
        .mockResolvedValueOnce(stateWithTabs('brainA', null, [tab('brainA', null)]))
        // 2 _findTab brainB: existing tab with a different thought -> activate path
        .mockResolvedValueOnce(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        )
        // 3 activation poll: target thought now active
        .mockResolvedValue(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')])),
    });
    const q = buildQueue(
      {
        getAppState,
        openBrain: vi.fn().mockResolvedValue(undefined),
        activateThought,
      },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.action).toBe('activated');
      expect(result.foregroundRestored).toBeUndefined();
    }
    // activation call for the target only; no restore call since snapshot thought was null
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenCalledWith('brainB', 'thoughtB');
  });

  it('coalesces concurrent identical clicks into one execution', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValue(stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]));
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());

    const [r1, r2] = await Promise.all([
      q.openAndNavigate('brainA', 'thoughtA'),
      q.openAndNavigate('brainA', 'thoughtA'),
    ]);

    // Both callers observe the same result (shared promise).
    expect(r1).toBe(r2);
    expect(r1.ok).toBe(true);
    expect(openBrain).not.toHaveBeenCalled();
    // One execution: initial activation + one retry after the poll timeout.
    expect(activateThought).toHaveBeenCalledTimes(2);
  });

  it('re-executes after a previous identical navigation settles', async () => {
    const getAppState = vi
      .fn()
      .mockResolvedValue(stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]));
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );

    await q.openAndNavigate('brainA', 'thoughtA');
    // Let the in-flight entry settle and be removed from the map.
    await new Promise((r) => setTimeout(r, 0));
    await q.openAndNavigate('brainA', 'thoughtA');

    // Two executions × (initial activation + retry).
    expect(activateThought).toHaveBeenCalledTimes(4);
  });

  it('does not coalesce different brain/thought targets', async () => {
    // No foreground snapshot so foreground-restore adds no extra activate calls.
    const getAppState = vi
      .fn()
      .mockResolvedValue(
        stateWithTabs(null, null, [tab('brainA', 'old-thought'), tab('brainB', 'old-thought-b')])
      );
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );

    const [r1, r2] = await Promise.all([
      q.openAndNavigate('brainA', 'thoughtA'),
      q.openAndNavigate('brainB', 'thoughtB'),
    ]);

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    // Two separate executions × (initial activation + retry).
    expect(activateThought).toHaveBeenCalledTimes(4);
  });

  describe('probeAppState', () => {
    it('reports available when /app/state reads successfully', async () => {
      const { getAppState } = makeEndpoints({
        getAppState: vi
          .fn()
          .mockResolvedValue(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])),
      });
      const q = buildQueue({ getAppState, openBrain: vi.fn(), activateThought: vi.fn() });
      expect(await q.probeAppState()).toEqual({ available: true });
    });

    it('reports available when tabs is null (payload is still readable)', async () => {
      const { getAppState } = makeEndpoints({
        getAppState: vi.fn().mockResolvedValue({
          currentBrainId: 'brainA',
          activeThoughtId: 'thoughtA',
          tabs: null,
        }),
      });
      const q = buildQueue({ getAppState, openBrain: vi.fn(), activateThought: vi.fn() });
      expect(await q.probeAppState()).toEqual({ available: true });
    });

    it('reports unavailable when getAppState throws', async () => {
      const { getAppState } = makeEndpoints({
        getAppState: vi.fn().mockRejectedValue(new Error('state down')),
      });
      const q = buildQueue({ getAppState, openBrain: vi.fn(), activateThought: vi.fn() });
      const res = await q.probeAppState();
      expect(res.available).toBe(false);
      if (!res.available) expect(res.error).toContain('state down');
    });

    it('reports unavailable when tabs payload is malformed', async () => {
      const { getAppState } = makeEndpoints({
        getAppState: vi.fn().mockResolvedValue({ tabs: 'not-an-array' }),
      });
      const q = buildQueue({ getAppState, openBrain: vi.fn(), activateThought: vi.fn() });
      expect((await q.probeAppState()).available).toBe(false);
    });
  });
});
