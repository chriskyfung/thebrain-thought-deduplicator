import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ComparisonModal } from './ComparisonModal';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import { showNotification } from '@/lib/toast';
import type { NavigationQueue } from '@/data/api/thebrain/navigation/index.js';
import { deferred } from '@/test/deferred.js';
import { makeDuplicatePair } from '@/test/makeDuplicatePair.js';

const samplePair = makeDuplicatePair();

vi.mock('@/features/scan/ScanControllerContext', () => ({
  useScanController: () => ({
    startDemoMode: vi.fn(),
    isDemoStarting: false,
    isScanning: false,
  }),
}));

vi.mock('@/lib/toast', () => ({
  showNotification: vi.fn(),
}));

const mockDeleteThought = vi.fn().mockResolvedValue({ success: true });

vi.mock('@/data/api/thebrain/client.js', () => ({
  createTheBrainClient: vi.fn(() => ({
    deleteThought: mockDeleteThought,
  })),
}));

beforeEach(() => {
  useScanStore.getState().reset();
  useUIStore.setState({ compareModalOpen: false, mergeModalOpen: false, activePairId: null });
  vi.clearAllMocks();
  mockDeleteThought.mockResolvedValue({ success: true });
});

afterEach(() => {
  useScanStore.getState().reset();
  useUIStore.setState({ compareModalOpen: false, mergeModalOpen: false, activePairId: null });
});

function renderComparisonModal(
  overrides: {
    openAndNavigate?: ReturnType<typeof vi.fn>;
    probeAppState?: ReturnType<typeof vi.fn>;
    navQueue?: NavigationQueue;
  } = {}
) {
  const { openAndNavigate, probeAppState, navQueue } = overrides;
  const mockNavQueue =
    navQueue ??
    ({
      openAndNavigate:
        openAndNavigate ?? vi.fn().mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: probeAppState ?? vi.fn().mockResolvedValue({ available: true }),
    } as unknown as NavigationQueue);

  useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
  useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
  const { unmount } = render(
    <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
  );

  // Flush the async /app/state probe so Open & Activate buttons are enabled.
  const flushProbe = async () => {
    await act(async () => {});
    await act(async () => {});
  };

  // Look up a side's Open & Activate button by its accent class token.
  const openButton = (color: 'indigo' | 'teal') => {
    const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
    const token = color === 'indigo' ? 'indigo-600/20' : 'teal-600/20';
    const btn = btns.find((b) => b.getAttribute('class')?.includes(token));
    expect(btn).toBeTruthy();
    return btn!;
  };

  return { unmount, flushProbe, openButton, mockNavQueue };
}

describe('ComparisonModal Open & Activate Thought', () => {
  const mockOpenAndNavigate = vi.fn();
  const mockProbeAppState = vi.fn().mockResolvedValue({ available: true });

  beforeEach(() => {
    mockOpenAndNavigate.mockReset();
    mockProbeAppState.mockResolvedValue({ available: true });
  });

  it('calls navQueue.openAndNavigate with correct brainId/thoughtId for side A', async () => {
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    expect(mockOpenAndNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenAndNavigate).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');

    expect(showNotification).toHaveBeenCalledWith(
      'Thought Activated',
      'Navigated to Artificial Intelligence in Brain A.',
      'success'
    );
  });

  it('calls navQueue.openAndNavigate with correct brainId/thoughtId for side B', async () => {
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('teal'));
    });

    expect(mockOpenAndNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenAndNavigate).toHaveBeenCalledWith('brain-beta-002', 'th-b-201');
  });

  it('navigates with pair brain ids even when live config brains differ', async () => {
    // samplePair carries scan-time brain ids; config is deliberately different.
    useConfigStore.setState({
      config: {
        baseUrl: '/api/v2',
        apiKey: '',
        brainA: { id: 'brain-config-a', label: 'Config A' },
        brainB: { id: 'brain-config-b', label: 'Config B' },
      },
    });
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    // Pair (scan-time) brain ids win over live config.
    expect(mockOpenAndNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenAndNavigate).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');
  });

  it('shows already-active toast when action is already-active', async () => {
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({
        ok: true,
        action: 'already-active',
      }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Already Active',
      'Artificial Intelligence is already focused in Brain A.',
      'info'
    );
  });

  it('shows focused toast when action is focused', async () => {
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'focused' }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Thought Focused',
      'Artificial Intelligence is already active in Brain A; switch to that tab to view it.',
      'info'
    );
  });

  it('shows opened toast when action is opened', async () => {
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'opened' }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Brain Opened',
      'Artificial Intelligence opened in Brain A and activated.',
      'success'
    );
  });

  it('shows error toast when navQueue.openAndNavigate returns { ok: false }', async () => {
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({
        ok: false,
        error: 'Navigation failed',
      }),
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Navigation Error',
      'Could not activate thought: Navigation failed',
      'error'
    );
  });

  it('disables both Open & Activate buttons and shows banner when /app/state is unreachable', async () => {
    mockProbeAppState.mockResolvedValue({ available: false });
    const { flushProbe } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate,
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      expect(btns).toHaveLength(2);
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(true);
      expect(screen.getByText(/Open & Activate unavailable/)).toBeDefined();
    });

    // Retry when the endpoint recovers re-enables the buttons.
    act(() => {
      mockProbeAppState.mockResolvedValue({ available: true });
    });
    const retryBtn = screen.getByRole('button', { name: /Retry/ });
    await act(async () => {
      fireEvent.click(retryBtn);
    });
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(false);
      expect(screen.queryByText(/Open & Activate unavailable/)).toBeNull();
      expect(mockOpenAndNavigate).not.toHaveBeenCalled();
    });
  });

  it('disables both Open & Activate buttons while probe is pending', async () => {
    let release!: () => void;
    const probe = new Promise<{ available: boolean }>((res) => {
      release = () => res({ available: true });
    });
    mockProbeAppState.mockImplementation(() => probe);
    const { flushProbe } = renderComparisonModal({
      openAndNavigate: mockOpenAndNavigate,
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(true);
    });

    release!();
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(false);
    });
  });

  it('disables both Open & Activate buttons when no navQueue is provided', async () => {
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(<ComparisonModal open={true} onClose={() => {}} />);

    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(true);
    });

    unmount();
  });

  it('disables both Open & Activate buttons while a navigation is pending', async () => {
    const gate = deferred();
    const openAndNavigate = vi.fn().mockImplementation(() => gate.promise);
    const { flushProbe, openButton } = renderComparisonModal({
      openAndNavigate,
      probeAppState: mockProbeAppState,
    });

    await flushProbe();
    await act(async () => {
      fireEvent.click(openButton('indigo'));
    });

    // While navigation is in flight, both buttons are disabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(true);
    });

    gate.resolve({ ok: true, action: 'activated' });
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      for (const btn of btns) expect((btn as HTMLButtonElement).disabled).toBe(false);
    });
  });
});
