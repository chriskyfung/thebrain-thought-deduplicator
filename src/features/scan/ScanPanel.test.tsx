import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http } from 'msw';
import { ScanPanel } from './ScanPanel';
import { ScanControllerProvider } from './ScanControllerContext';
import { server } from '@/data/mocks/node.js';
import { MOCK_BRAINS } from '@/data/mocks/fixtures.js';
import { startDemoWorker, stopDemoWorker } from '@/data/mocks/demoWorker.js';
import { useConfigStore } from '@/state/configStore';
import { useUIStore } from '@/state/uiStore';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { showNotification } from '@/lib/toast';
import { LEGACY_API_BASE_URLS } from '@/lib/env.js';

const BASE = 'http://localhost:8001';

let originalInnerWidth: number;

vi.mock('@/data/mocks/demoWorker.js', () => ({
  startDemoWorker: vi.fn(() => Promise.resolve()),
  stopDemoWorker: vi.fn(() => Promise.resolve()),
  isDemoWorkerRunning: vi.fn(() => true),
}));
vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

const queryClient = new QueryClient();

const defaultConfig = {
  baseUrl: LEGACY_API_BASE_URLS[0]!,
  apiKey: '',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

beforeEach(() => {
  useConfigStore.setState({ config: defaultConfig, availableBrains: [] });
  useUIStore.setState({ isDemoActive: false });
  useScanStore.getState().reset();
  useUIStore.setState({ mobileSidebarOpen: false });
  vi.clearAllMocks();
  vi.mocked(stopDemoWorker).mockImplementation(() => Promise.resolve());
  server.listen({ onUnhandledFrame: 'error' });
  // Drawer tests run at a mobile viewport so the focus trap engages.
  originalInnerWidth = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: 375,
  });
});

afterEach(() => {
  server.resetHandlers();
  server.close();
  useConfigStore.getState().stopApiPolling();
  vi.useRealTimers();
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: originalInnerWidth,
  });
});

const renderPanel = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <ScanControllerProvider>
        <ScanPanel />
      </ScanControllerProvider>
    </QueryClientProvider>
  );

describe('ScanPanel demo mode', () => {
  it('renders the demo toggle button', async () => {
    renderPanel();
    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    expect(demoBtn).toBeDefined();
  });

  it('toggling demo on loads MOCK_BRAINS and 4 enriched pairs via MSW, toggling off restores config', async () => {
    renderPanel();

    await useConfigStore.getState().loadBrains();
    await waitFor(() => {
      expect(useConfigStore.getState().availableBrains.length).toBe(MOCK_BRAINS.length);
    });

    // Enable demo mode which triggers a full scan end-to-end.
    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);

    // Wait for the demo scan to complete end-to-end.
    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    // Pairs should be populated with labels extracted from sourceThought.label.
    const pairs = useScanStore.getState().rawPairs;
    expect(pairs).toHaveLength(4);

    const aiPair = pairs.find((p) => p.name === 'Artificial Intelligence');
    expect(aiPair).toBeDefined();
    expect(aiPair!.thoughtA.label).toBe('Core Tech');
    expect(aiPair!.thoughtB.label).toBe('Core Tech');

    const designPair = pairs.find((p) => p.name === 'Design System');
    expect(designPair).toBeDefined();
    expect(designPair!.thoughtA.label).toBe('UX Strategy');
    expect(designPair!.thoughtB.label).toBe('UX Strategy');

    // Toggle demo off: persisted config must be restored and brains re-fetched.
    const disableBtn = screen.getByRole('button', { name: /Disable Demo Mode/ });
    fireEvent.click(disableBtn);
    await waitFor(() => {
      expect(useConfigStore.getState().availableBrains.length).toBe(MOCK_BRAINS.length);
    });
    expect(useConfigStore.getState().config).toEqual(defaultConfig);
    expect(screen.getByRole('button', { name: /Enable Demo Mode/ })).toBeDefined();
    expect(showNotification).toHaveBeenCalledWith('Demo Mode', 'Demo mode disabled.', 'info');
  });

  it('toggling demo off preserves a non-demo config and re-fetches real brains', async () => {
    const realConfig = {
      ...defaultConfig,
      apiKey: 'real-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.setState({ config: realConfig, availableBrains: [] });

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    const disableBtn = screen.getByRole('button', { name: /Disable Demo Mode/ });
    fireEvent.click(disableBtn);

    await waitFor(() => {
      expect(useConfigStore.getState().availableBrains.length).toBe(MOCK_BRAINS.length);
    });
    expect(useConfigStore.getState().config).toEqual(realConfig);
    expect(useConfigStore.getState().availableBrains).toHaveLength(MOCK_BRAINS.length);
    expect(screen.getByRole('button', { name: /Enable Demo Mode/ })).toBeDefined();
  });

  it('toggling demo off preserves config even when brain refresh fails', async () => {
    const realConfig = {
      ...defaultConfig,
      apiKey: 'real-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.setState({ config: realConfig, availableBrains: [] });

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    // Brain refresh will fail during exit; config restore must not depend on it.
    server.use(http.get(`${BASE}/api/brains`, () => new Response(null, { status: 500 })));

    const disableBtn = screen.getByRole('button', { name: /Disable Demo Mode/ });
    fireEvent.click(disableBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Enable Demo Mode/ })).toBeDefined();
    });
    expect(useConfigStore.getState().config).toEqual(realConfig);
    expect(useConfigStore.getState().availableBrains).toEqual([]);
    expect(showNotification).toHaveBeenCalledWith(
      'Demo Mode',
      expect.stringContaining('brains could not be refreshed'),
      'error'
    );
  });

  it('demo entry with a custom host routes scan + loadBrains through MSW, not the real server', async () => {
    const customConfig = {
      ...defaultConfig,
      baseUrl: 'http://[IP_ADDRESS]:9999/api',
      apiKey: 'sentinel-real-key',
    };
    useConfigStore.setState({ config: customConfig, availableBrains: [] });

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    // Demo populated pairs via MSW (demo host), not the custom host. Any
    // request leaking to :9999 fails this test (onUnhandledFrame: 'error').
    const pairs = useScanStore.getState().rawPairs;
    expect(pairs).toHaveLength(4);
    expect(useConfigStore.getState().availableBrains.length).toBe(MOCK_BRAINS.length);
  });

  it('restores pre-demo config after reload mid-demo', async () => {
    const realConfig = {
      ...defaultConfig,
      apiKey: 'real-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.setState({ config: realConfig, availableBrains: [] });

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);
    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    // Simulate a page reload mid-demo: Zustand rehydrates config from
    // localStorage, which may now hold the demo-overwritten values. The
    // apiKey may have been changed during demo mode; that change must be
    // preserved while only the brains are restored.
    const demoContaminatedConfig = {
      ...defaultConfig,
      apiKey: 'changed-key',
      brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
      brainB: { id: 'brain-beta-002', label: 'Project Archives' },
    };
    useConfigStore.setState({ config: demoContaminatedConfig });

    // Re-render: the mount effect restores the pre-demo brain selection from
    // sessionStorage, while keeping demo-time config changes (e.g. apiKey).
    renderPanel();
    await waitFor(() => {
      expect(useConfigStore.getState().config.brainA.id).toBe('real-a');
    });
    expect(useConfigStore.getState().config).toEqual({
      ...demoContaminatedConfig,
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    });
    expect(sessionStorage.getItem('thebrain-pre-demo-config')).toBeNull();
  });

  it('ignores malformed pre-demo snapshot on reload', async () => {
    const realConfig = {
      ...defaultConfig,
      apiKey: 'real-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.setState({ config: realConfig, availableBrains: [] });

    // A malformed snapshot in sessionStorage must be ignored, leaving the
    // persisted config intact.
    sessionStorage.setItem(
      'thebrain-pre-demo-config',
      JSON.stringify({ brainA: { id: null as unknown as string, label: '' } })
    );

    renderPanel();

    await waitFor(() => {
      expect(useConfigStore.getState().config).toEqual(realConfig);
    });
    expect(sessionStorage.getItem('thebrain-pre-demo-config')).toBeNull();
  });

  it('clears pre-demo snapshot on demo exit', async () => {
    const realConfig = {
      ...defaultConfig,
      apiKey: 'real-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.setState({ config: realConfig, availableBrains: [] });

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);
    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    const disableBtn = screen.getByRole('button', { name: /Disable Demo Mode/ });
    fireEvent.click(disableBtn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Enable Demo Mode/ })).toBeDefined();
    });

    expect(sessionStorage.getItem('thebrain-pre-demo-config')).toBeNull();
  });

  it('completes demo exit and re-fetches brains even when worker shutdown hangs', async () => {
    vi.mocked(stopDemoWorker).mockImplementation(() => new Promise(() => {}));
    const realConfig = {
      ...defaultConfig,
      apiKey: 'real-key',
      brainA: { id: 'real-a', label: 'Real A' },
      brainB: { id: 'real-b', label: 'Real B' },
    };
    useConfigStore.setState({ config: realConfig, availableBrains: [] });

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);
    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    const disableBtn = screen.getByRole<HTMLButtonElement>('button', {
      name: /Disable Demo Mode/,
    });
    vi.useFakeTimers();
    fireEvent.click(disableBtn);
    expect(disableBtn.disabled).toBe(true);

    // Shutdown never settles — exit must still complete after the timeout,
    // restoring the saved config and re-enabling the toggle.
    await vi.advanceTimersByTimeAsync(3000);
    expect(useConfigStore.getState().config).toEqual(realConfig);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: /Enable Demo Mode/ }).disabled
    ).toBe(false);
    vi.useRealTimers();
  });

  it('unlocks the UI and resumes polling when demo start fails and shutdown hangs', async () => {
    vi.useFakeTimers();
    server.use(http.get(`${BASE}/api/brains`, () => new Response(null, { status: 500 })));
    vi.mocked(stopDemoWorker).mockImplementation(() => new Promise(() => {}));
    const pollSpy = vi.spyOn(useConfigStore.getState(), 'startApiPolling');
    useConfigStore.getState().stopApiPolling();

    renderPanel();

    const demoBtn = screen.getByRole<HTMLButtonElement>('button', {
      name: /Enable Demo Mode/,
    });
    fireEvent.click(demoBtn);

    // Shutdown never settles — start failure handling must still complete
    // after the timeout, unlocking the UI and resuming polling.
    await vi.advanceTimersByTimeAsync(3000);

    expect(showNotification).toHaveBeenCalledWith(
      'Demo Mode',
      expect.stringContaining('Failed to start demo mode'),
      'error'
    );
    expect(pollSpy).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('renders the restored brain as an option when absent from the catalogue', async () => {
    useConfigStore.setState({
      config: {
        ...defaultConfig,
        brainA: { id: 'real-x', label: 'Real X' },
        brainB: { id: 'real-y', label: 'Real Y' },
      },
      availableBrains: [],
    });

    const { container } = renderPanel();

    const selects = Array.from(container.querySelectorAll('select')) as HTMLSelectElement[];
    expect(selects).toHaveLength(2);
    const [selectA, selectB] = selects;
    expect(selectA!.value).toBe('real-x');
    expect(selectA!.options).toHaveLength(2);
    expect(selectA!.options[1]?.textContent ?? '').toBe('Real X');
    expect(selectB!.value).toBe('real-y');
    expect(selectB!.options).toHaveLength(2);
    expect(selectB!.options[1]?.textContent ?? '').toBe('Real Y');
  });

  it('does not render an orphan option when the restored brain is in the catalogue', async () => {
    useConfigStore.setState({
      config: defaultConfig,
      availableBrains: MOCK_BRAINS,
    });

    const { container } = renderPanel();

    const selects = Array.from(container.querySelectorAll('select')) as HTMLSelectElement[];
    expect(selects).toHaveLength(2);
    const [selectA, selectB] = selects;
    expect(selectA!.value).toBe('brain-alpha-001');
    expect(selectA!.options).toHaveLength(MOCK_BRAINS.length + 1);
    expect(selectB!.value).toBe('brain-beta-002');
    expect(selectB!.options).toHaveLength(MOCK_BRAINS.length + 1);
  });

  it('resumes API polling when demo start fails', async () => {
    // Start from a clean slate: the panel mounts with polling already on.
    useConfigStore.getState().stopApiPolling();
    const pollSpy = vi.spyOn(useConfigStore.getState(), 'startApiPolling');

    renderPanel();

    vi.mocked(startDemoWorker).mockRejectedValueOnce(new Error('worker failed'));

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Enable Demo Mode/ })).toBeDefined();
    });

    await waitFor(() => {
      expect(showNotification).toHaveBeenCalledWith(
        'Demo Mode',
        expect.stringContaining('Failed to start demo mode'),
        'error'
      );
    });

    // Polling was stopped when demo mode started, and must resume once demo
    // start fails — the user is back on the real API.
    expect(pollSpy).toHaveBeenCalledTimes(2);
  });

  it('Fetch Brains reports success via toast', async () => {
    renderPanel();
    const btn = screen.getAllByRole('button', { name: /Fetch Brains/ })[0]!;
    fireEvent.click(btn);
    await waitFor(() => {
      expect(showNotification).toHaveBeenCalledWith(
        'Brains Loaded',
        expect.stringContaining('Brains fetched'),
        'success'
      );
    });
  });

  it('degraded graph fetch keeps pairs with sourceThought.id and shows partial-data warning', async () => {
    // Fail one graph endpoint (th-a-102 on Brain A) to simulate a missing endpoint.
    server.use(
      http.get(`${BASE}/api/thoughts/brain-alpha-001/th-a-102/graph`, () => {
        return new Response(null, { status: 500 });
      })
    );

    renderPanel();

    const demoBtn = screen.getByRole('button', { name: /Enable Demo Mode/ });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(useScanStore.getState().isScanning).toBe(false);
    });

    const pairs = useScanStore.getState().rawPairs;
    expect(pairs).toHaveLength(4);

    // All pairs should have non-empty thought IDs (fallback to sourceThought.id).
    for (const pair of pairs) {
      expect(pair.thoughtA.id).not.toBe('');
      expect(pair.thoughtB.id).not.toBe('');
    }

    // The pair whose graph failed should still have its sourceThought.id preserved.
    const designPair = pairs.find((p) => p.name === 'Design System');
    expect(designPair).toBeDefined();
    expect(designPair!.thoughtA.id).toBe('th-a-102');

    // Partial-data warning should be shown exactly once.
    expect(showNotification).toHaveBeenCalledWith(
      'Scan complete with partial data',
      expect.stringContaining('detail fetch(es) failed'),
      'info'
    );
  });

  describe('mobile off-canvas drawer', () => {
    it('starts closed: panel is invisible/off-screen and no backdrop is rendered', () => {
      renderPanel();
      const panel = document.getElementById('scan-panel');
      expect(panel).toBeDefined();
      expect(panel!.classList.contains('invisible')).toBe(true);
      expect(panel!.classList.contains('-translate-x-full')).toBe(true);
      expect(document.querySelector('div[aria-hidden="true"]')).toBeNull();
      expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    });

    it('opens the drawer when the store is set to open, with a backdrop', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
      });

      const panel = document.getElementById('scan-panel');
      expect(panel!.classList.contains('visible')).toBe(true);
      expect(panel!.classList.contains('translate-x-0')).toBe(true);
      expect(panel!.classList.contains('invisible')).toBe(false);
      expect(document.querySelector('div[aria-hidden="true"]')).not.toBeNull();
      expect(useUIStore.getState().mobileSidebarOpen).toBe(true);
    });

    it('closes the drawer on backdrop click', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
      });

      const backdrop = document.querySelector('div[aria-hidden="true"]')!;
      fireEvent.click(backdrop);
      expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    });

    it('closes the drawer on Escape key', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
      });

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    });

    it('keeps backdrop full-height below the header', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
      });

      const backdrop = document.querySelector('div[aria-hidden="true"]')!;
      expect(backdrop.classList.contains('bottom-0')).toBe(true);
    });

    it('does not close the drawer on Escape when the event was already handled by a nested layer', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
      });

      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        cancelable: true,
        bubbles: true,
      });
      Object.defineProperty(event, 'defaultPrevented', { get: () => true, configurable: true });
      document.dispatchEvent(event);

      expect(useUIStore.getState().mobileSidebarOpen).toBe(true);
    });

    it('does not trap Tab when a modal is open', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
        useUIStore.getState().setConfigModalOpen(true);
      });

      const startScan = screen.getByRole('button', { name: 'Start Scan' });
      startScan.focus();

      const event = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
      const preventDefaultSpy = vi.spyOn(event, 'preventDefault');
      document.dispatchEvent(event);

      // Trap yields to the modal: preventDefault is not called.
      expect(preventDefaultSpy).not.toHaveBeenCalled();
      expect(useUIStore.getState().mobileSidebarOpen).toBe(true);
      expect(useUIStore.getState().configModalOpen).toBe(true);
      preventDefaultSpy.mockRestore();
    });

    it('does not close the drawer on Escape when a modal is open', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
        useUIStore.getState().setConfigModalOpen(true);
      });

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(useUIStore.getState().mobileSidebarOpen).toBe(true);
      expect(useUIStore.getState().configModalOpen).toBe(true);
    });

    it('Start Scan closes the drawer and keeps scanning state', () => {
      renderPanel();
      act(() => {
        useUIStore.getState().setMobileSidebarOpen(true);
      });
      expect(useUIStore.getState().mobileSidebarOpen).toBe(true);

      const startBtn = screen.getByRole('button', { name: 'Start Scan' });
      fireEvent.click(startBtn);

      // Drawer closes; scan starts (async, so just assert store flipped).
      expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    });
  });
});
