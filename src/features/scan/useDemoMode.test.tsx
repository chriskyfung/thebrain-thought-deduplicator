import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const mockConfig = vi.hoisted(() => ({
  baseUrl: 'http://localhost:11522',
  apiKey: '',
  brainA: { id: 'brain-a', label: 'Brain A' },
  brainB: { id: 'brain-b', label: 'Brain B' },
}));

vi.mock('@/data/mocks/demoWorker.js', () => ({
  startDemoWorker: vi.fn(() => Promise.resolve()),
  stopDemoWorker: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));
vi.mock('./demoSnapshot.js', () => ({
  savePreDemoSnapshot: vi.fn(),
  restorePreDemoSnapshot: vi.fn(() => null),
  clearPreDemoSnapshot: vi.fn(),
}));

vi.mock('@/state/configStore', () => ({
  useConfigStore: {
    getState: vi.fn(() => ({ config: mockConfig, availableBrains: [] }) as never),
  },
}));

const mockScanStore = vi.hoisted(() => ({
  reset: vi.fn(),
}));

vi.mock('@/state/scanStore', () => ({
  useScanStore: vi.fn(() => mockScanStore),
}));

import { startDemoWorker, stopDemoWorker } from '@/data/mocks/demoWorker.js';
import { DEMO_BASE_URL } from '@/data/mocks/demoBase.js';
import { showNotification } from '@/lib/toast';
import {
  savePreDemoSnapshot,
  restorePreDemoSnapshot,
  clearPreDemoSnapshot,
} from './demoSnapshot.js';
import { useConfigStore } from '@/state/configStore';
import { useDemoMode } from './useDemoMode.js';

const mockUseConfigStore = vi.mocked(useConfigStore.getState);
const mockStartDemoWorker = vi.mocked(startDemoWorker);
const mockStopDemoWorker = vi.mocked(stopDemoWorker);
const mockShowNotification = vi.mocked(showNotification);
const mockSavePreDemoSnapshot = vi.mocked(savePreDemoSnapshot);
const mockRestorePreDemoSnapshot = vi.mocked(restorePreDemoSnapshot);
const mockClearPreDemoSnapshot = vi.mocked(clearPreDemoSnapshot);

const baseParams = {
  isDemoActive: false,
  setIsDemoActive: vi.fn(),
  scan: vi.fn(),
  setBrain: vi.fn(),
  setAvailableBrains: vi.fn(),
  loadBrains: vi.fn(() => Promise.resolve()),
  restoreConfig: vi.fn(),
  startApiPolling: vi.fn(),
  stopApiPolling: vi.fn(),
};

const renderUseDemoMode = (params: typeof baseParams = baseParams) =>
  renderHook(() => useDemoMode(params));

describe('useDemoMode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScanStore.reset.mockClear();
    mockUseConfigStore.mockReturnValue({ config: mockConfig, availableBrains: [] } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('startDemoMode pauses polling, snapshots config, starts worker, loads demo brains, scans, and activates', async () => {
    const params = { ...baseParams };
    const { result } = renderUseDemoMode(params);

    await act(async () => {
      await result.current.startDemoMode();
    });

    expect(params.stopApiPolling).toHaveBeenCalled();
    expect(mockSavePreDemoSnapshot).toHaveBeenCalledWith(mockConfig);
    expect(mockStartDemoWorker).toHaveBeenCalled();
    expect(params.loadBrains).toHaveBeenCalledWith({
      baseUrl: DEMO_BASE_URL,
      apiKey: '',
    });
    expect(params.scan).toHaveBeenCalledWith({ allowEmptyQuery: true });
    expect(params.setIsDemoActive).toHaveBeenCalledWith(true);
    expect(mockShowNotification).toHaveBeenCalledWith(
      'Demo Mode',
      'Demo dataset loaded.',
      'success'
    );
    expect(params.setBrain).toHaveBeenCalledWith('A', {
      id: 'brain-alpha-001',
      name: 'Main Knowledge Base',
    });
    expect(params.setBrain).toHaveBeenCalledWith('B', {
      id: 'brain-beta-002',
      name: 'Project Archives',
    });
  });

  it('startDemoMode restores config and resumes polling on failure', async () => {
    vi.mocked(mockStartDemoWorker).mockRejectedValueOnce(new Error('boom'));
    const params = { ...baseParams };
    const { result } = renderUseDemoMode(params);

    await act(async () => {
      await result.current.startDemoMode();
    });

    expect(mockStopDemoWorker).toHaveBeenCalled();
    expect(mockClearPreDemoSnapshot).toHaveBeenCalled();
    expect(params.restoreConfig).toHaveBeenCalledWith(mockConfig);
    expect(params.setIsDemoActive).toHaveBeenCalledWith(false);
    expect(params.startApiPolling).toHaveBeenCalled();
    expect(mockShowNotification).toHaveBeenCalledWith(
      'Demo Mode',
      expect.stringContaining('Failed to start demo mode'),
      'error'
    );
  });

  it('exitDemoMode stops worker, restores config, resets scan, and resumes polling', async () => {
    const params = { ...baseParams };
    const { result } = renderUseDemoMode(params);

    // Start demo mode first so configSnapshot.current is populated.
    await act(async () => {
      await result.current.startDemoMode();
    });

    await act(async () => {
      await result.current.exitDemoMode();
    });

    expect(mockStopDemoWorker).toHaveBeenCalled();
    expect(mockClearPreDemoSnapshot).toHaveBeenCalled();
    expect(params.restoreConfig).toHaveBeenCalledWith(mockConfig);
    expect(params.setAvailableBrains).toHaveBeenCalledWith([]);
    expect(mockScanStore.reset).toHaveBeenCalled();
    expect(params.setIsDemoActive).toHaveBeenCalledWith(false);
    expect(params.startApiPolling).toHaveBeenCalled();
    expect(mockShowNotification).toHaveBeenCalledWith('Demo Mode', 'Demo mode disabled.', 'info');
  });

  it('exitDemoMode does not block on hanging worker shutdown', async () => {
    vi.mocked(mockStopDemoWorker).mockImplementationOnce(() => new Promise(() => {}));
    const params = { ...baseParams };
    const { result } = renderUseDemoMode(params);

    vi.useFakeTimers();
    const promise = result.current.exitDemoMode();
    await vi.advanceTimersByTimeAsync(3000);
    await promise;
    vi.useRealTimers();

    expect(params.setIsDemoActive).toHaveBeenCalledWith(false);
    expect(params.startApiPolling).toHaveBeenCalled();
  });

  it('toggleDemoMode calls startDemoMode when not active', async () => {
    const params = { ...baseParams, isDemoActive: false };
    const { result } = renderUseDemoMode(params);

    await act(async () => {
      await result.current.toggleDemoMode();
    });

    expect(params.scan).toHaveBeenCalled();
  });

  it('toggleDemoMode calls exitDemoMode when active', async () => {
    const params = { ...baseParams, isDemoActive: true };
    const { result } = renderUseDemoMode(params);

    await act(async () => {
      await result.current.toggleDemoMode();
    });

    expect(mockStopDemoWorker).toHaveBeenCalled();
    expect(params.setIsDemoActive).toHaveBeenCalledWith(false);
  });

  it('mount effect restores pre-demo snapshot and clears it', () => {
    const restored = {
      baseUrl: 'http://localhost:9999',
      apiKey: 'key',
      brainA: { id: 'brain-x', label: 'Brain X' },
      brainB: { id: 'brain-y', label: 'Brain Y' },
    };
    mockRestorePreDemoSnapshot.mockReturnValue(restored);
    const params = { ...baseParams };
    renderUseDemoMode(params);

    expect(params.restoreConfig).toHaveBeenCalledWith({
      ...mockConfig,
      brainA: restored.brainA,
      brainB: restored.brainB,
    });
    expect(mockClearPreDemoSnapshot).toHaveBeenCalled();
  });
});
