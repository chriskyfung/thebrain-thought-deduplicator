import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';

const mockConfig = {
  baseUrl: 'http://localhost:11522',
  apiKey: '',
  brainA: { id: 'brain-a', label: 'Brain A' },
  brainB: { id: 'brain-b', label: 'Brain B' },
};

const mockScanStore = {
  setScanning: vi.fn(),
  setCancelled: vi.fn(),
  setProgress: vi.fn(),
  setRawPairs: vi.fn(),
};

vi.mock('@/state/scanStore', () => ({
  useScanStore: vi.fn(() => mockScanStore),
}));

vi.mock('@/state/configStore', () => ({
  useConfigStore: {
    getState: vi.fn(() => ({ config: mockConfig }) as never),
  },
}));

// Signal-aware strategy: rejects with AbortError when the scan signal aborts.
vi.mock('@/domain/discovery/registry.js', () => ({
  STRATEGY_REGISTRY: {
    keyword: {
      run: vi.fn((ctx: { signal: AbortSignal }) => {
        return new Promise((_, reject) => {
          if (ctx.signal.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          const onAbort = () => {
            reject(new DOMException('Aborted', 'AbortError'));
          };
          ctx.signal.addEventListener('abort', onAbort, { once: true });
        });
      }),
    },
  } as never,
}));

vi.mock('@/data/api/thebrain/index.js', () => ({
  createTheBrainClient: vi.fn(() => ({
    searchThoughts: vi.fn(),
    fetchThoughtGraph: vi.fn(),
    fetchThoughtNote: vi.fn(),
    getAppState: vi.fn(),
  })),
  createTheBrainClientForMode: vi.fn(() => ({
    searchThoughts: vi.fn(),
    fetchThoughtGraph: vi.fn(),
    fetchThoughtNote: vi.fn(),
    getAppState: vi.fn(),
  })),
}));

vi.mock('./inspectPair.js', () => ({
  inspectPair: vi.fn(),
  computeAvailability: vi.fn(),
}));

vi.mock('@/domain/comparison/index.js', () => ({
  compare: vi.fn(),
}));

vi.mock('@/domain/thought/normalize.js', () => ({
  normalizeGraph: vi.fn(),
}));

vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

import { STRATEGY_REGISTRY } from '@/domain/discovery/registry.js';
import { useConfigStore } from '@/state/configStore';
import { useScanRun } from './useScanRun.js';

const mockUseConfigStore = vi.mocked(useConfigStore.getState);
const mockStrategyRun = vi.mocked(STRATEGY_REGISTRY.keyword.run);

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
  isDemoActive: () => false,
};

const renderUseScanRun = (form: typeof baseForm = baseForm) =>
  renderHook(() => useScanRun(form), { wrapper });

describe('useScanRun abort path', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScanStore.setScanning.mockClear();
    mockScanStore.setCancelled.mockClear();
    mockScanStore.setProgress.mockClear();
    mockScanStore.setRawPairs.mockClear();
    mockUseConfigStore.mockReturnValue({ config: mockConfig } as never);
    mockStrategyRun.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handleCancel aborts the in-flight scan and reports cancelled state', async () => {
    const { result } = renderUseScanRun(baseForm);

    // Start a scan — mutationFn begins asynchronously and strategy.run
    // hangs on the abort signal.
    act(() => {
      result.current.scan();
    });

    // Wait until mutationFn has started and registered the signal.
    await waitFor(() => {
      expect(mockStrategyRun).toHaveBeenCalledTimes(1);
    });

    const ctx = mockStrategyRun.mock.calls[0]![0];
    expect(ctx.signal.aborted).toBe(false);

    // Cancel while the scan is in flight.
    act(() => {
      result.current.handleCancel();
    });

    // handleCancel sets cancelled immediately and aborts the signal.
    expect(mockScanStore.setCancelled).toHaveBeenCalledWith(true);
    expect(ctx.signal.aborted).toBe(true);

    // The mutation rejects with AbortError once the signal aborts,
    // and onError reports the cancelled state.
    await waitFor(() => {
      expect(mockScanStore.setScanning).toHaveBeenCalledWith(false);
      expect(mockScanStore.setProgress).toHaveBeenCalledWith(0, 'Scan cancelled by user.');
    });
  });
});
