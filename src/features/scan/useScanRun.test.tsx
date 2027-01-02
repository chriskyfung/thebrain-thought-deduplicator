import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as TanstackReactQuery from '@tanstack/react-query';

const mockConfig = vi.hoisted(() => ({
  baseUrl: 'http://localhost:11522',
  apiKey: '',
  brainA: { id: 'brain-a', label: 'Brain A' },
  brainB: { id: 'brain-b', label: 'Brain B' },
}));

type ScanConfig = {
  baseUrl: string;
  apiKey: string;
  brainA: { id: string; label: string };
  brainB: { id: string; label: string };
};

// Custom (non-default) host so any demo leak to the real server is visible.
const demoConfig: ScanConfig = {
  baseUrl: 'http://[IP_ADDRESS]:9999/api',
  apiKey: 'sentinel-real-key',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

type UiStoreState = {
  isDemoActive: boolean;
  setIsDemoActive: (v: boolean) => void;
};

const mockScanStore = vi.hoisted(() => ({
  setScanning: vi.fn(),
  setCancelled: vi.fn(),
  setProgress: vi.fn(),
  setRawPairs: vi.fn(),
}));

// Mutable state shared by store mocks so tests can flip demo/config.
let currentUiState: UiStoreState = {
  isDemoActive: false,
  setIsDemoActive: vi.fn(),
};
let currentConfig: ScanConfig = mockConfig;

vi.mock('@/state/scanStore', () => ({
  useScanStore: vi.fn(() => mockScanStore),
}));

vi.mock('@/state/configStore', () => {
  const hook = vi.fn((selector?: (state: { config: ScanConfig }) => unknown) => {
    if (typeof selector === 'function') return selector({ config: currentConfig });
    return { config: currentConfig };
  }) as unknown as {
    (selector?: (state: { config: ScanConfig }) => unknown): unknown;
    getState: () => { config: ScanConfig };
  };
  hook.getState = vi.fn(() => ({ config: currentConfig }));
  return { useConfigStore: hook };
});

vi.mock('@/state/uiStore', () => {
  const hook = vi.fn((selector?: (state: UiStoreState) => unknown) => {
    if (typeof selector === 'function') return selector(currentUiState);
    return currentUiState;
  }) as unknown as {
    (selector?: (state: UiStoreState) => unknown): unknown;
    getState: () => UiStoreState;
  };
  hook.getState = vi.fn(() => currentUiState);
  return { useUIStore: hook };
});

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof TanstackReactQuery>();
  return {
    ...actual,
    useMutation: vi.fn(),
  };
});

vi.mock('@/data/api/thebrain/index.js', () => ({
  createTheBrainClientForMode: vi.fn(() => ({
    searchThoughts: vi.fn().mockResolvedValue([]),
    fetchThoughtGraph: vi.fn().mockResolvedValue(null),
    fetchThoughtNote: vi.fn().mockResolvedValue(''),
    getAppState: vi.fn().mockResolvedValue(null),
  })),
}));
vi.mock('@/domain/discovery/registry.js', () => ({
  STRATEGY_REGISTRY: {
    keyword: {
      run: vi.fn().mockResolvedValue({ pairs: [], countA: 0, countB: 0, degradedFetches: 0 }),
    },
  } as never,
}));
vi.mock('@/domain/comparison/index.js', () => ({
  compare: vi
    .fn()
    .mockReturnValue({ pair: { name: 'x', label: '', note: '', graph: {} }, flags: {} }),
}));
vi.mock('@/domain/thought/normalize.js', () => ({
  normalizeGraph: vi.fn().mockImplementation((g: unknown) => g),
}));
vi.mock('./inspectPair.js', () => ({
  inspectPair: vi
    .fn()
    .mockResolvedValue({ graphA: null, graphB: null, noteA: '', noteB: '', failures: [] }),
  computeAvailability: vi.fn().mockReturnValue({}),
}));
vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

import { useMutation } from '@tanstack/react-query';
import { STRATEGY_REGISTRY } from '@/domain/discovery/registry.js';
import { useConfigStore } from '@/state/configStore';
import { useUIStore } from '@/state/uiStore';
import { createTheBrainClientForMode } from '@/data/api/thebrain/index.js';
import { useScanRun } from './useScanRun.js';

const queryClient = new QueryClient();

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const baseForm = {
  mode: 'keyword' as const,
  query: 'test-query',
  maxResults: 50,
  bfsDepth: 2,
  sweepCharset: 'abc',
  sweepDelay: 10,
  sweepMaxResults: 20,
  batchCharset: 'aeioust',
};

const renderUseScanRun = (form: typeof baseForm = baseForm) =>
  renderHook(() => useScanRun(form), { wrapper });

const mockUseMutation = vi.mocked(useMutation);
const mockUseConfigStore = vi.mocked(useConfigStore.getState);
const mockUseUIStore = vi.mocked(useUIStore.getState);
const mockStrategyRun = vi.mocked(STRATEGY_REGISTRY.keyword.run);
const mockCreateTheBrainClientForMode = vi.mocked(createTheBrainClientForMode);

describe('useScanRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScanStore.setScanning.mockClear();
    mockScanStore.setCancelled.mockClear();
    mockScanStore.setProgress.mockClear();
    mockScanStore.setRawPairs.mockClear();
    currentUiState = { isDemoActive: false, setIsDemoActive: vi.fn() };
    currentConfig = mockConfig;
    mockUseConfigStore.mockReturnValue({ config: currentConfig } as never);
    mockUseUIStore.mockReturnValue(currentUiState as never);
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('scan() calls mutate with form values and allowEmptyQuery=false by default', () => {
    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const { result } = renderUseScanRun(baseForm);

    act(() => {
      result.current.scan();
    });

    expect(mutate).toHaveBeenCalledWith({
      allowEmptyQuery: false,
      mode: 'keyword',
      query: 'test-query',
      maxResults: 50,
      bfsDepth: 2,
      sweepCharset: 'abc',
      sweepDelay: 10,
      sweepMaxResults: 20,
      batchSeedChars: 'aeioust',
    });
  });

  it('scan() passes allowEmptyQuery=true override through', () => {
    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const { result } = renderUseScanRun(baseForm);

    act(() => {
      result.current.scan({ allowEmptyQuery: true });
    });

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ allowEmptyQuery: true, mode: 'keyword' })
    );
  });

  it('handleScan() calls scan() with no overrides', () => {
    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const { result } = renderUseScanRun(baseForm);

    act(() => {
      result.current.handleScan();
    });

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ allowEmptyQuery: false, mode: 'keyword' })
    );
  });

  it('handleCancel() sets cancelled', () => {
    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const { result } = renderUseScanRun(baseForm);

    act(() => {
      result.current.scan();
    });

    act(() => {
      result.current.handleCancel();
    });

    expect(mockScanStore.setCancelled).toHaveBeenCalledWith(true);
  });

  it('routes scan client through DEMO_BASE_URL when demo is active (same-tick flag)', async () => {
    // Demo flag + custom host set before scan, in the same tick as the call.
    currentUiState = { isDemoActive: true, setIsDemoActive: vi.fn() };
    currentConfig = demoConfig;
    mockUseUIStore.mockReturnValue(currentUiState as never);
    mockUseConfigStore.mockReturnValue({ config: currentConfig } as never);

    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const { result } = renderUseScanRun(baseForm);

    act(() => {
      result.current.scan();
    });

    // Capture mutationFn and execute it (real useMutation would do this).
    const mutationFn = mockUseMutation.mock.calls[0]?.[0]?.mutationFn as
      ((vars: unknown) => Promise<unknown>) | undefined;
    expect(typeof mutationFn).toBe('function');
    await act(async () => {
      await mutationFn!({});
    });

    expect(mockCreateTheBrainClientForMode).toHaveBeenCalledWith({
      config: demoConfig,
      isDemoActive: true,
    });
    expect(mockStrategyRun).toHaveBeenCalled();
  });

  it('routes scan client through real config when demo is inactive', async () => {
    currentUiState = { isDemoActive: false, setIsDemoActive: vi.fn() };
    currentConfig = demoConfig;
    mockUseUIStore.mockReturnValue(currentUiState as never);
    mockUseConfigStore.mockReturnValue({ config: currentConfig } as never);

    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const { result } = renderUseScanRun(baseForm);

    act(() => {
      result.current.scan();
    });

    const mutationFn = mockUseMutation.mock.calls[0]?.[0]?.mutationFn as
      ((vars: unknown) => Promise<unknown>) | undefined;
    expect(typeof mutationFn).toBe('function');
    await act(async () => {
      await mutationFn!({});
    });

    expect(mockCreateTheBrainClientForMode).toHaveBeenCalledWith({
      config: demoConfig,
      isDemoActive: false,
    });
  });

  it('exposes scan, handleScan, and handleCancel', () => {
    const { result } = renderUseScanRun(baseForm);
    expect(typeof result.current.scan).toBe('function');
    expect(typeof result.current.handleScan).toBe('function');
    expect(typeof result.current.handleCancel).toBe('function');
  });
});
