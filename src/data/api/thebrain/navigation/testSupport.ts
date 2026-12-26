import type { TheBrainEndpoints } from '../endpoints.js';
import { vi } from 'vitest';
import { NavigationQueue } from './queue.js';

export function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function makeEndpoints(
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

export type Endpoints = ReturnType<typeof makeEndpoints>;

export type NavigationQueueEndpoints = Pick<
  TheBrainEndpoints,
  'getAppState' | 'openBrain' | 'activateThought'
>;

export function buildQueue(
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
export function fastOptions() {
  return {
    sleep: vi.fn().mockResolvedValue(undefined),
    pollIntervalMs: 10,
    tabReadyTimeoutMs: 100,
    activationTimeoutMs: 100,
  };
}

export function stateWithTabs(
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

export function tab(brainId: string, activeThoughtId: string | null, isActive = true) {
  return { brainId, isActive, activeThoughtId };
}

/**
 * Build stateful mocks where getAppState returns `before` until activateThought
 * is called, then returns `after`. Mirrors the real server: activation only
 * takes effect after the activateThought POST.
 */
export function makeActivationMocks(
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
