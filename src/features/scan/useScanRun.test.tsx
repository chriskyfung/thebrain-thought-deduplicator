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

const mockScanStore = vi.hoisted(() => ({
  setScanning: vi.fn(),
  setCancelled: vi.fn(),
  setProgress: vi.fn(),
  setRawPairs: vi.fn(),
}));

vi.mock('@/state/scanStore', () => ({
  useScanStore: vi.fn(() => mockScanStore),
}));

vi.mock('@/state/configStore', () => ({
  useConfigStore: {
    getState: vi.fn(() => ({ config: mockConfig }) as never),
  },
}));

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof TanstackReactQuery>();
  return {
    ...actual,
    useMutation: vi.fn(),
  };
});

vi.mock('@/data/api/thebrain/index.js', () => ({
  createTheBrainClient: vi.fn(),
}));
vi.mock('@/domain/comparison/index.js', () => ({
  compare: vi.fn(),
}));
vi.mock('@/domain/thought/normalize.js', () => ({
  normalizeGraph: vi.fn(),
}));
vi.mock('./inspectPair.js', () => ({
  inspectPair: vi.fn(),
  computeAvailability: vi.fn(),
}));
vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

import { useMutation } from '@tanstack/react-query';
import { useConfigStore } from '@/state/configStore';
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
  isDemoActive: () => false,
};

const renderUseScanRun = (form: typeof baseForm = baseForm) =>
  renderHook(() => useScanRun(form), { wrapper });

const mockUseMutation = vi.mocked(useMutation);
const mockUseConfigStore = vi.mocked(useConfigStore.getState);

describe('useScanRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScanStore.setScanning.mockClear();
    mockScanStore.setCancelled.mockClear();
    mockScanStore.setProgress.mockClear();
    mockScanStore.setRawPairs.mockClear();
    mockUseConfigStore.mockReturnValue({ config: mockConfig } as never);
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

  it('handles demo-active form values via isDemoActive getter', () => {
    const mutate = vi.fn();
    mockUseMutation.mockReturnValue({ mutate } as never);
    const form = { ...baseForm, isDemoActive: () => true };
    const { result } = renderUseScanRun(form);

    act(() => {
      result.current.scan();
    });

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'keyword', batchSeedChars: 'aeioust' })
    );
  });

  it('exposes scan, handleScan, and handleCancel', () => {
    const { result } = renderUseScanRun(baseForm);
    expect(typeof result.current.scan).toBe('function');
    expect(typeof result.current.handleScan).toBe('function');
    expect(typeof result.current.handleCancel).toBe('function');
  });
});
