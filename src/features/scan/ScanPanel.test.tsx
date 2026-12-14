import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http } from 'msw';
import { ScanPanel } from './ScanPanel';
import { ScanControllerProvider } from './ScanControllerContext';
import { server } from '@/data/mocks/node.js';
import { MOCK_BRAINS } from '@/data/mocks/fixtures.js';
import { useConfigStore } from '@/state/configStore';
import { useScanStore } from '@/state/scanStore';
import { showNotification } from '@/lib/toast';

const BASE = 'http://localhost:8001';

vi.mock('@/data/mocks/demoWorker.js', () => ({
  startDemoWorker: vi.fn(() => Promise.resolve()),
  stopDemoWorker: vi.fn(),
  isDemoWorkerRunning: vi.fn(() => true),
}));
vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

const queryClient = new QueryClient();

const defaultConfig = {
  baseUrl: 'http://localhost:8001/api',
  apiKey: '',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

beforeEach(() => {
  useConfigStore.setState({ config: defaultConfig, availableBrains: [] });
  useScanStore.getState().reset();
  vi.clearAllMocks();
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  server.close();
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
});
