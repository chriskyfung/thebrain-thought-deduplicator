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

/**
 * Build stateful mocks where getAppState returns `before` until activateThought
 * is called, then returns `after`. Mirrors the real server: activation only
 * takes effect after the activateThought POST.
 */
function makeActivationMocks(
  before: ReturnType<typeof stateWithTabs>,
  after: ReturnType<typeof stateWithTabs>
) {
  let activated = false;
  const getAppState = vi
    .fn()
    .mockImplementation(() => (activated ? Promise.resolve(after) : Promise.resolve(before)));
  const activateThought = vi.fn().mockImplementation(() => {
    activated = true;
    return Promise.resolve(undefined);
  });
  return { getAppState, activateThought, activated: () => activated };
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
    const before = stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]);
    const after = stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')]);
    const { getAppState, activateThought } = makeActivationMocks(before, after);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('activated');
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenLastCalledWith('brainA', 'thoughtA');
    // Same brain — foreground already on target brain — no restore needed.
    expect(result.ok && result.foregroundRestored).toBeUndefined();
  });

  it('activated branch retries activation once when target thought does not become active', async () => {
    // getAppState never switches to thoughtA — activation never verifies → ok:false.
    const before = stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]);
    const getAppState = vi.fn().mockResolvedValue(before);
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('not activated');
    expect(activateThought).toHaveBeenCalledTimes(2); // initial + retry
  });

  it('retries activation and succeeds on the retry', async () => {
    // After activateThought #1, getAppState still returns old-thought → retry.
    // After activateThought #2, getAppState returns thoughtA → verified.
    let activateCount = 0;
    const before = stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]);
    const after = stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')]);
    const getAppState = vi
      .fn()
      .mockImplementation(() => Promise.resolve(activateCount >= 2 ? after : before));
    const activateThought = vi.fn().mockImplementation(() => {
      activateCount++;
      return Promise.resolve(undefined);
    });
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('activated');
    expect(activateThought).toHaveBeenCalledTimes(2); // initial + retry
  });

  it('opens the brain when no tab matches, activates once the tab appears', async () => {
    let tabAppeared = false;
    let activated = false;
    const noTabs = { tabs: [] };
    const withTab = stateWithTabs('brainA', null, [tab('brainA', null, true)]);
    const withThought = stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')]);
    const getAppState = vi.fn().mockImplementation(() => {
      if (!tabAppeared) return Promise.resolve(noTabs);
      if (!activated) return Promise.resolve(withTab);
      return Promise.resolve(withThought);
    });
    const openBrain = vi.fn().mockImplementation(() => {
      tabAppeared = true;
      return Promise.resolve(undefined);
    });
    const activateThought = vi.fn().mockImplementation(() => {
      activated = true;
      return Promise.resolve(undefined);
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

  it('activation failure (never verified) surfaces as ok:false', async () => {
    // activateThought is called but getAppState never switches to thoughtA.
    const before = stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]);
    const getAppState = vi.fn().mockResolvedValue(before);
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('not activated');
    expect(activateThought).toHaveBeenCalledTimes(2); // initial + retry
    expect(openBrain).not.toHaveBeenCalled();
  });

  it('pre-open re-check catches an externally opened tab and skips openBrain', async () => {
    const { getAppState, openBrain, activateThought } = makeEndpoints({
      getAppState: vi
        .fn()
        .mockResolvedValueOnce({ tabs: [] }) // snapshot: no tabs
        .mockResolvedValueOnce(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])), // pre-open re-check: tab exists externally with thought active
    });
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainA', 'thoughtA');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.action).toBe('focused');
    expect(openBrain).not.toHaveBeenCalled();
    expect(activateThought).not.toHaveBeenCalled();
  });

  it('pre-open externally opened tab with different thought: skips openBrain, retries activation, reports not activated, no restore (foreground not on target)', async () => {
    // Snapshot: foreground brainA/seed-thought, no tabs.
    // Pre-open re-check: a brainB tab exists externally with old-thought-b (≠ target thoughtB).
    // Activation never verifies thoughtB → error; foreground not on target so restore is skipped.
    let phase = 0;
    const snapshot = stateWithTabs('brainA', 'seed-thought', []);
    const preOpen = stateWithTabs('brainA', 'seed-thought', [tab('brainB', 'old-thought-b')]);
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1) return Promise.resolve(snapshot); // snapshot read
      if (phase === 2) return Promise.resolve(snapshot); // _findTab → no brainB tab → null
      if (phase === 3) return Promise.resolve(preOpen); // preOpen re-check → tabJustOpened (diff thought)
      // activation polls (_findTab inside _activateAndVerify): still brainA/old-thought-b
      return Promise.resolve(preOpen);
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('not activated');
    // Tab already existed externally → openBrain must NOT be called.
    expect(openBrain).not.toHaveBeenCalled();
    // Activation attempted: initial + retry, both fail verification.
    expect(activateThought).toHaveBeenCalledTimes(2);
    expect(activateThought).toHaveBeenLastCalledWith('brainB', 'thoughtB');
    // Foreground not on target brain → _restoreForeground skips (no yank).
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(0);
  });

  it('opened tab activation failure: opens once, restores foreground, reports not activated', async () => {
    // Snapshot: foreground brainA/seed-thought, no tabs.
    // No tab initially → openBrain once → tab appears (brainB/thoughtB) → tab-ready.
    // Activation never verifies thoughtB → error; foreground on target so restore attempted.
    let phase = 0;
    const snapshot = stateWithTabs('brainA', 'seed-thought', []);
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1) return Promise.resolve(snapshot); // snapshot read
      if (phase === 2) return Promise.resolve(stateWithTabs('brainA', 'seed-thought', [])); // _findTab → null
      if (phase === 3) return Promise.resolve({ tabs: [] }); // preOpen → no tab yet
      if (phase === 4)
        return Promise.resolve(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')])); // tab-ready → tab exists
      // activation polls + restore check: foreground on target brainB, old thought
      return Promise.resolve(
        stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
      );
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('not activated');
    // Open exactly once — no retry-open.
    expect(openBrain).toHaveBeenCalledTimes(1);
    expect(openBrain).toHaveBeenCalledWith('brainB');
    // Activation: initial + retry, both fail verification; then restore activation.
    expect(activateThought).toHaveBeenCalledTimes(3);
    const activationCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainB' && t === 'thoughtB'
    );
    expect(activationCalls.length).toBe(2);
    // Foreground on target → best-effort restore attempted back to seed-thought.
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(1);
  });

  it('tab-ready timeout after open: no activate, no restore, reports not ready', async () => {
    // Snapshot: foreground brainA/seed-thought, no tabs.
    // No tab ever appears → openBrain once → tab-ready poll times out → error.
    // Code returns before _restoreForeground: no restore attempted.
    let phase = 0;
    const snapshot = stateWithTabs('brainA', 'seed-thought', []);
    const empty = { tabs: [] };
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1) return Promise.resolve(snapshot); // snapshot
      if (phase === 2) return Promise.resolve(snapshot); // _findTab → null
      if (phase === 3) return Promise.resolve(empty); // preOpen → no tab
      // tab-ready poll: tab never appears → timeout
      return Promise.resolve(empty);
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('did not become ready');
    expect(openBrain).toHaveBeenCalledTimes(1);
    expect(activateThought).not.toHaveBeenCalled();
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(0);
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
    expect(r2.ok).toBe(false); // second also fails: old-thought never verifies
    if (!r2.ok) expect(r2.error).toContain('not activated');
    expect(activateThought).toHaveBeenCalledTimes(3); // 1 rejecting + 2 for second call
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
    // Phases: snapshot=brainA/seed-thought, existingTab=brainB/old-thought-b,
    // activation poll=brainB/thoughtB, restore check=brainB/thoughtB (still on target),
    // restore poll=brainA/seed-thought (after restore activate).
    let phase = 0;
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1)
        return Promise.resolve(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        ); // snapshot
      if (phase === 2)
        return Promise.resolve(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        ); // existingTab
      if (phase === 3)
        return Promise.resolve(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')])); // activation poll
      if (phase === 4)
        return Promise.resolve(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')])); // restore check (still on target)
      return Promise.resolve(
        stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
      ); // restore poll success
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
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

  it('foreground restore is skipped when snapshot and target are same brain', async () => {
    // snapshot: brainA/seed-thought, target: brainA/thoughtA — same brain, no restore needed
    let phase = 0;
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1)
        return Promise.resolve(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        ); // snapshot
      if (phase === 2)
        return Promise.resolve(
          stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')])
        ); // existingTab
      return Promise.resolve(stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')])); // activation poll (default)
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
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
    if (result.ok) {
      expect(result.action).toBe('activated');
      expect(result.foregroundRestored).toBeUndefined();
    }
    // Only the target activation call; no restore call (same brain).
    expect(activateThought).toHaveBeenCalledTimes(1);
    expect(activateThought).toHaveBeenCalledWith('brainA', 'thoughtA');
  });

  it('foreground restore is skipped when snapshot has no active thought', async () => {
    // snapshot: foreground brainA, no active thought
    let phase = 0;
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1) return Promise.resolve(stateWithTabs('brainA', null, [tab('brainA', null)])); // snapshot
      if (phase === 2)
        return Promise.resolve(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        ); // existingTab
      return Promise.resolve(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')])); // activation poll (default)
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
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
    const before = stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]);
    const after = stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')]);
    const { getAppState, activateThought } = makeActivationMocks(before, after);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());

    const [r1, r2] = await Promise.all([
      q.openAndNavigate('brainA', 'thoughtA'),
      q.openAndNavigate('brainA', 'thoughtA'),
    ]);

    // Both callers observe the same result (shared promise).
    expect(r1).toBe(r2);
    expect(r1.ok).toBe(true);
    expect(openBrain).not.toHaveBeenCalled();
    // One execution: initial activation only (verified on first poll).
    expect(activateThought).toHaveBeenCalledTimes(1);
  });

  it('re-executes after a previous identical navigation settles', async () => {
    const before = stateWithTabs('brainA', 'old-thought', [tab('brainA', 'old-thought')]);
    const after = stateWithTabs('brainA', 'thoughtA', [tab('brainA', 'thoughtA')]);
    const { getAppState, activateThought } = makeActivationMocks(before, after);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());

    await q.openAndNavigate('brainA', 'thoughtA');
    // Let the in-flight entry settle and be removed from the map.
    await new Promise((r) => setTimeout(r, 0));
    await q.openAndNavigate('brainA', 'thoughtA');

    // First call activates; second call short-circuits at already-active
    // (foreground is already on brainA/thoughtA) — no second activate call.
    expect(activateThought).toHaveBeenCalledTimes(1);
  });

  it('does not coalesce different brain/thought targets', async () => {
    // No foreground snapshot so foreground-restore adds no extra activate calls.
    const getAppState = vi
      .fn()
      .mockResolvedValue(
        stateWithTabs(null, null, [tab('brainA', 'old-thought'), tab('brainB', 'old-thought-b')])
      );
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const openBrain = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue({ getAppState, openBrain, activateThought }, fastOptions());

    const [r1, r2] = await Promise.all([
      q.openAndNavigate('brainA', 'thoughtA'),
      q.openAndNavigate('brainB', 'thoughtB'),
    ]);

    expect(r1.ok).toBe(false); // old-thought never verifies → ok:false
    expect(r2.ok).toBe(false);
    // Two separate executions × 2 activations each (initial + retry, both fail verification).
    expect(activateThought).toHaveBeenCalledTimes(4);
  });

  it('activation failure still restores foreground (best-effort)', async () => {
    // snapshot: brainA/seed-thought; target: brainB (activation never verifies).
    let phase = 0;
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1)
        return Promise.resolve(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        ); // snapshot
      if (phase === 2)
        return Promise.resolve(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        ); // existingTab
      // activation polls + restore check: still on target brainB, old-thought-b
      return Promise.resolve(
        stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
      );
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(false);
    // Restore activation was attempted (switch back to seed-thought).
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(1);
  });

  it('activation throw after foreground switch still attempts best-effort restore', async () => {
    // snapshot: brainA/seed-thought; target: brainB (activateThought throws,
    // simulating a 400/404/network error after the foreground switched).
    let phase = 0;
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1)
        return Promise.resolve(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        ); // snapshot
      if (phase === 2)
        return Promise.resolve(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        ); // existingTab
      if (phase === 3)
        return Promise.resolve(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        ); // restore check: foreground on target
      return Promise.resolve(
        stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
      ); // restore poll success
    });
    const activateThought = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('activate failed');
      }) // initial activation throws
      .mockResolvedValue(undefined); // restore succeeds
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe('activate failed');
    // Restore was attempted: activateThought called on snapshot brain/thought.
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(1);
  });

  it('restore attempted but fails → foregroundRestored: false', async () => {
    // Activation verifies, but restore poll never sees foreground back on seed-thought.
    let phase = 0;
    const getAppState = vi.fn().mockImplementation(() => {
      phase++;
      if (phase === 1)
        return Promise.resolve(
          stateWithTabs('brainA', 'seed-thought', [tab('brainA', 'seed-thought')])
        ); // snapshot
      if (phase === 2)
        return Promise.resolve(
          stateWithTabs('brainB', 'old-thought-b', [tab('brainB', 'old-thought-b')])
        ); // existingTab
      // activation poll: thoughtB verified
      if (phase === 3)
        return Promise.resolve(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')]));
      // restore check + restore polls: still on brainB (restore fails)
      return Promise.resolve(stateWithTabs('brainB', 'thoughtB', [tab('brainB', 'thoughtB')]));
    });
    const activateThought = vi.fn().mockResolvedValue(undefined);
    const q = buildQueue(
      { getAppState, openBrain: vi.fn().mockResolvedValue(undefined), activateThought },
      fastOptions()
    );
    const result = await q.openAndNavigate('brainB', 'thoughtB');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.action).toBe('activated');
      expect(result.foregroundRestored).toBe(false);
    }
    const restoreCalls = activateThought.mock.calls.filter(
      ([b, t]) => b === 'brainA' && t === 'seed-thought'
    );
    expect(restoreCalls.length).toBe(1);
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
