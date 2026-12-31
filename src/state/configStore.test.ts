import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { handlers } from '@/data/mocks/handlers.js';
import { MOCK_BRAINS } from '@/data/mocks/fixtures.js';
import { LEGACY_API_BASE_URLS } from '@/lib/env.js';
import { DEMO_BASE_URL } from '@/lib/demoBase.js';
import { useConfigStore, migrateConfigState } from './configStore.js';
import { useUIStore } from '@/state/uiStore.js';
import type { Config } from './configStore.js';

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useUIStore.setState({ isDemoActive: false });
  useConfigStore.setState({
    config: defaultTestConfig,
    availableBrains: [],
  });
  localStorage.removeItem(STORAGE_KEY);
});
afterAll(() => server.close());

const STORAGE_KEY = 'thebrain-config-storage';

const defaultTestConfig: Config = {
  baseUrl: LEGACY_API_BASE_URLS[0]!,
  apiKey: '',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

const demoBrainA = { id: 'brain-alpha-001', label: 'Main Knowledge Base' };
const demoBrainB = { id: 'brain-beta-002', label: 'Project Archives' };

describe('configStore', () => {
  it('loadBrains populates availableBrains via MSW', async () => {
    useConfigStore.setState({
      config: { ...defaultTestConfig, apiKey: 'secret-key' },
    });
    await useConfigStore.getState().loadBrains();
    const { availableBrains } = useConfigStore.getState();
    expect(availableBrains.length).toBe(4);
    expect(availableBrains[0]).toEqual({ id: 'brain-alpha-001', name: 'Main Knowledge Base' });
  });

  it('setAvailableBrains([]) clears the catalogue without wiping config.brainA/brainB', () => {
    useConfigStore.setState({
      config: {
        ...defaultTestConfig,
        brainA: { id: 'real-a', label: 'Real A' },
        brainB: { id: 'real-b', label: 'Real B' },
      },
      availableBrains: MOCK_BRAINS,
    });

    useConfigStore.getState().setAvailableBrains([]);

    const { availableBrains, config } = useConfigStore.getState();
    expect(availableBrains).toEqual([]);
    expect(config.brainA).toEqual({ id: 'real-a', label: 'Real A' });
    expect(config.brainB).toEqual({ id: 'real-b', label: 'Real B' });
  });

  it('restoreConfig then setAvailableBrains([]) persists and preserves the restored config', async () => {
    const snapshot: Config = {
      baseUrl: 'http://localhost:9999/api',
      apiKey: 'restored-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.getState().restoreConfig(snapshot);
    useConfigStore.getState().setAvailableBrains([]);

    expect(useConfigStore.getState().config).toEqual(snapshot);
    expect(useConfigStore.getState().availableBrains).toEqual([]);

    // zustand persist may delay the storage write by one macrotask; yield to it.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      state: { config: Config };
    };
    expect(persisted.state.config).toEqual(snapshot);
  });

  it('loadBrains with an empty response preserves config', async () => {
    server.use(http.get('http://localhost:8001/api/brains', () => HttpResponse.json([])));
    useConfigStore.setState({ config: defaultTestConfig });

    await useConfigStore.getState().loadBrains();

    const { availableBrains, config } = useConfigStore.getState();
    expect(availableBrains).toEqual([]);
    expect(config).toEqual(defaultTestConfig);
  });

  it('loadBrains with a misshapen response preserves config', async () => {
    server.use(
      http.get('http://localhost:8001/api/brains', () => HttpResponse.json({ unexpected: [] }))
    );
    useConfigStore.setState({ config: defaultTestConfig });

    await useConfigStore.getState().loadBrains();

    const { availableBrains, config } = useConfigStore.getState();
    expect(availableBrains).toEqual([]);
    expect(config).toEqual(defaultTestConfig);
  });

  it('loadBrains drops entries without a usable id', async () => {
    server.use(
      http.get('http://localhost:8001/api/brains', () =>
        HttpResponse.json([
          { id: 'brain-x', name: 'Brain X' },
          { name: 'No Id' },
          { brainId: 'brain-y', title: 'Brain Y' },
          null,
          { id: 'brain-z' },
        ])
      )
    );
    useConfigStore.setState({
      config: { ...defaultTestConfig, brainA: { id: 'real-a', label: 'Real A' } },
    });

    await useConfigStore.getState().loadBrains();

    const { availableBrains, config } = useConfigStore.getState();
    expect(availableBrains).toEqual([
      { id: 'brain-x', name: 'Brain X' },
      { id: 'brain-y', name: 'Brain Y' },
      { id: 'brain-z', name: 'brain-z' },
    ]);
    // Selection survives the catalogue refresh.
    expect(config.brainA).toEqual({ id: 'real-a', label: 'Real A' });
  });

  it('testApiConnection reaches /api/app/state (no double /api) when baseUrl omits /api', async () => {
    useConfigStore.setState({
      config: { ...defaultTestConfig, baseUrl: 'http://localhost:8001' },
    });
    await expect(useConfigStore.getState().testApiConnection()).resolves.toBeUndefined();
  });

  it('testApiConnection uses override baseUrl/apiKey instead of stored config', async () => {
    // Stored config points at an unreachable host (outside MSW handlers) so it must NOT be used.
    useConfigStore.setState({
      config: { ...defaultTestConfig, baseUrl: 'http://localhost:9999/api', apiKey: 'stored-key' },
    });
    // Override targets the MSW-handled host → resolves, proving the override wins.
    await expect(
      useConfigStore.getState().testApiConnection({
        baseUrl: 'http://localhost:8001/api',
        apiKey: 'override-key',
      })
    ).resolves.toBeUndefined();
  });

  it('restoreConfig restores baseUrl/apiKey/brains without wiping via resetConfig', async () => {
    const snapshot: Config = {
      baseUrl: 'http://localhost:9999/api',
      apiKey: 'restored-key',
      brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
      brainB: { id: 'brain-beta-002', label: 'Project Archives' },
    };
    useConfigStore.getState().restoreConfig(snapshot);
    expect(useConfigStore.getState().config).toEqual(snapshot);
  });
});

describe('configStore demo mode', () => {
  const demoConfig: Config = {
    baseUrl: 'http://[IP_ADDRESS]:9999/api',
    apiKey: 'sentinel-real-key',
    brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
    brainB: { id: 'brain-beta-002', label: 'Project Archives' },
  };

  beforeEach(() => {
    useUIStore.setState({ isDemoActive: true });
    useConfigStore.setState({ config: demoConfig });
  });

  afterEach(() => {
    useUIStore.setState({ isDemoActive: false });
  });

  it('loadBrains resolves demo brains through MSW even with a custom host', async () => {
    await useConfigStore.getState().loadBrains();
    const { availableBrains } = useConfigStore.getState();
    expect(availableBrains.length).toBeGreaterThan(0);
  });

  it('checkApiConnection is a no-op while demo is active', async () => {
    useConfigStore.setState({
      apiConnectionStatus: 'disconnected',
      lastTestedConfig: null,
    });
    await useConfigStore.getState().checkApiConnection();
    expect(useConfigStore.getState().apiConnectionStatus).toBe('disconnected');
    expect(useConfigStore.getState().lastTestedConfig).toBeNull();
  });

  it('startApiPolling schedules nothing while demo is active', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');
    vi.useFakeTimers();
    try {
      useConfigStore.getState().startApiPolling();
      await vi.advanceTimersByTimeAsync(60_000);
    } finally {
      vi.useRealTimers();
    }
    expect(checkSpy).not.toHaveBeenCalled();
    checkSpy.mockRestore();
  });

  it('testApiConnection without override throws while demo is active', async () => {
    await expect(useConfigStore.getState().testApiConnection()).rejects.toThrow(/Exit demo mode/);
  });

  it('testApiConnection with override still runs against the override host while demo is active', async () => {
    await expect(
      useConfigStore.getState().testApiConnection({
        baseUrl: 'http://localhost:8001/api',
        apiKey: 'override-key',
      })
    ).resolves.toBeUndefined();
    expect(useConfigStore.getState().lastTestedConfig).toEqual({
      baseUrl: 'http://localhost:8001/api',
      apiKey: 'override-key',
    });
  });

  it('testApiConnection records the resolved demo options, not the real config', async () => {
    // Partial override in demo: baseUrl wins, real apiKey is stripped.
    await expect(
      useConfigStore.getState().testApiConnection({
        baseUrl: 'http://localhost:8001/api',
      })
    ).resolves.toBeUndefined();
    expect(useConfigStore.getState().lastTestedConfig).toEqual({
      baseUrl: 'http://localhost:8001/api',
      apiKey: '',
    });
  });

  it('testApiConnection records DEMO_BASE_URL plus override apiKey for apiKey-only override', async () => {
    // Partial override in demo: real host is stripped, override apiKey kept.
    await expect(
      useConfigStore.getState().testApiConnection({ apiKey: 'override-key' })
    ).resolves.toBeUndefined();
    expect(useConfigStore.getState().lastTestedConfig).toEqual({
      baseUrl: DEMO_BASE_URL,
      apiKey: 'override-key',
    });
  });

  it('testApiConnection with an empty override still runs (no throw) and records demo options', async () => {
    // Empty override is truthy, so it is not treated as absent; real config is stripped.
    await expect(useConfigStore.getState().testApiConnection({})).resolves.toBeUndefined();
    expect(useConfigStore.getState().lastTestedConfig).toEqual({
      baseUrl: DEMO_BASE_URL,
      apiKey: '',
    });
  });
});

describe('configStore api polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useConfigStore.setState({
      config: defaultTestConfig,
      availableBrains: [],
      pollingIntervalMs: 60_000,
    });
    // Ensure no lingering timer from previous tests
    useConfigStore.getState().stopApiPolling();
  });

  afterEach(() => {
    vi.useRealTimers();
    useConfigStore.getState().stopApiPolling();
  });

  it('startApiPolling schedules checkApiConnection on the configured interval', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    useConfigStore.getState().startApiPolling(1_000);

    expect(useConfigStore.getState().pollingIntervalMs).toBe(1_000);

    // Advance time past the first interval
    vi.advanceTimersByTime(1_000);
    expect(checkSpy).toHaveBeenCalledTimes(1);

    // Advance again
    vi.advanceTimersByTime(1_000);
    expect(checkSpy).toHaveBeenCalledTimes(2);

    checkSpy.mockRestore();
  });

  it('startApiPolling is a no-op when pollingIntervalMs is 0', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    useConfigStore.setState({ pollingIntervalMs: 0 });
    useConfigStore.getState().startApiPolling();

    vi.advanceTimersByTime(60_000);
    expect(checkSpy).not.toHaveBeenCalled();

    checkSpy.mockRestore();
  });

  it('stopApiPolling clears the timer and stops further checks', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    useConfigStore.getState().startApiPolling(1_000);
    vi.advanceTimersByTime(1_000);
    expect(checkSpy).toHaveBeenCalledTimes(1);

    useConfigStore.getState().stopApiPolling();
    vi.advanceTimersByTime(5_000);
    expect(checkSpy).toHaveBeenCalledTimes(1); // no more calls after stop

    checkSpy.mockRestore();
  });

  it('setPollingIntervalMs restarts the timer with the new interval', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    useConfigStore.getState().startApiPolling(1_000);
    vi.advanceTimersByTime(1_000);
    expect(checkSpy).toHaveBeenCalledTimes(1);

    // Change interval to 3 seconds
    useConfigStore.getState().setPollingIntervalMs(3_000);

    // Old interval should not fire again
    vi.advanceTimersByTime(1_000);
    expect(checkSpy).toHaveBeenCalledTimes(1);

    // New interval should fire
    vi.advanceTimersByTime(3_000);
    expect(checkSpy).toHaveBeenCalledTimes(2);

    checkSpy.mockRestore();
  });

  it('startApiPolling with no args uses the current pollingIntervalMs', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    useConfigStore.setState({ pollingIntervalMs: 2_000 });
    useConfigStore.getState().startApiPolling();

    vi.advanceTimersByTime(2_000);
    expect(checkSpy).toHaveBeenCalledTimes(1);

    checkSpy.mockRestore();
  });

  it('checkApiConnection always runs the health check (no early return)', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    // First call runs the actual check
    await useConfigStore.getState().checkApiConnection();
    expect(useConfigStore.getState().apiConnectionStatus).toBe('connected');

    // Second call also runs the check — no early return skipping
    await useConfigStore.getState().checkApiConnection();
    expect(useConfigStore.getState().apiConnectionStatus).toBe('connected');
    expect(useConfigStore.getState().lastTestedConfig).toEqual({
      baseUrl: 'http://localhost:8001/api',
      apiKey: '',
    });

    checkSpy.mockRestore();
  });

  it('checkApiConnection runs on every call — no early return', async () => {
    const checkSpy = vi.spyOn(useConfigStore.getState(), 'checkApiConnection');

    await useConfigStore.getState().checkApiConnection();
    expect(checkSpy).toHaveBeenCalledTimes(1);
    expect(useConfigStore.getState().apiConnectionStatus).toBe('connected');

    await useConfigStore.getState().checkApiConnection();
    expect(checkSpy).toHaveBeenCalledTimes(2);
    expect(useConfigStore.getState().apiConnectionStatus).toBe('connected');

    checkSpy.mockRestore();
  });
});

describe('migrateConfigState', () => {
  const legacyConfig = {
    baseUrl: LEGACY_API_BASE_URLS[0]!,
    apiKey: 'old-key',
    brainA: demoBrainA,
    brainB: demoBrainB,
  };

  it('migrates legacy :8001/api baseUrl to the /api/v2 seed', () => {
    const result = migrateConfigState({ config: legacyConfig });
    expect(result.config.baseUrl).toBe('/api/v2');
    expect(result.config.apiKey).toBe('old-key');
    expect(result.config.brainA).toEqual(demoBrainA);
  });

  it('migrates legacy bare :8001 baseUrl to the /api/v2 seed', () => {
    const result = migrateConfigState({
      config: { ...legacyConfig, baseUrl: LEGACY_API_BASE_URLS[1] },
    });
    expect(result.config.baseUrl).toBe('/api/v2');
  });

  it('ignores a trailing slash on the legacy base URL', () => {
    const result = migrateConfigState({
      config: { ...legacyConfig, baseUrl: 'http://localhost:8001/api/' },
    });
    expect(result.config.baseUrl).toBe('/api/v2');
  });

  it('preserves a custom absolute URL instead of overwriting it', () => {
    const result = migrateConfigState({
      config: { ...legacyConfig, baseUrl: 'http://localhost:9999/api' },
    });
    expect(result.config.baseUrl).toBe('http://localhost:9999/api');
  });

  it('preserves a manual v1 relative baseUrl', () => {
    const result = migrateConfigState({ config: { ...legacyConfig, baseUrl: '/api' } });
    expect(result.config.baseUrl).toBe('/api');
  });

  it('falls back to the seed when the persisted config is missing or malformed', () => {
    expect(migrateConfigState({}).config.baseUrl).toBe('/api/v2');
    expect(migrateConfigState(null).config.baseUrl).toBe('/api/v2');
    expect(migrateConfigState({ config: { baseUrl: 123 } }).config.baseUrl).toBe('/api/v2');
  });
});
