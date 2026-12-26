import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { ComparisonModal } from './ComparisonModal';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import { showNotification } from '@/lib/toast';
import type { DuplicatePair, MatchFlags, PairAvailability } from '@/domain/comparison/pair.js';
import type { NavigationQueue } from '@/data/api/thebrain/navigation/index.js';

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const samplePair: DuplicatePair = {
  id: 'pair-1',
  name: 'Artificial Intelligence',
  brainAId: 'brain-alpha-001',
  brainBId: 'brain-beta-002',
  status: 'pending',
  matchFlags: {
    identical_name: true,
    same_label: true,
    same_note: false,
    same_graph: false,
    exact_all: false,
    subset_match: false,
    a_subset_of_b: false,
    b_subset_of_a: false,
  } as MatchFlags,
  thoughtA: {
    id: 'th-a-101',
    name: 'Artificial Intelligence',
    label: 'Core Tech',
    note: 'AI notes',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
  thoughtB: {
    id: 'th-b-201',
    name: 'Artificial Intelligence',
    label: 'Core Tech',
    note: 'AI notes',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
};

vi.mock('@/features/scan/ScanControllerContext', () => ({
  useScanController: () => ({
    startDemoMode: vi.fn(),
    isDemoStarting: false,
    isScanning: false,
  }),
}));

vi.mock('@/data/api/thebrain/client.js', () => {
  return {
    createTheBrainClient: vi.fn(() => {
      return {
        deleteThought: vi.fn().mockResolvedValue({ success: true }),
      };
    }),
  };
});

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

describe('ComparisonModal Delete Thought', () => {
  it('deletes thought via API and resolves pair when Delete Left (A) is clicked', async () => {
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(<ComparisonModal open={true} onClose={() => {}} />);

    await act(async () => {
      const deleteBtn = screen.getByRole('button', { name: /Delete Left \(A\)/ });
      expect(deleteBtn).toBeTruthy();
      fireEvent.click(deleteBtn);
    });

    const ui = useUIStore.getState();
    expect(ui.confirmModalOpen).toBe(true);
    expect(ui.confirmTitle).toBe('Confirm Deletion');

    await act(async () => {
      const { onConfirm } = ui;
      expect(onConfirm).toBeInstanceOf(Function);
      await onConfirm!();
    });

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);
    expect(mockDeleteThought).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('deleted_a');

    expect(showNotification).toHaveBeenCalledWith(
      'Thought Deleted',
      'Deleted "Artificial Intelligence" successfully.',
      'success'
    );

    expect(useUIStore.getState().confirmModalOpen).toBe(false);

    unmount();
  });

  it('deletes thought via API and resolves pair when Delete Right (B) is clicked', async () => {
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(<ComparisonModal open={true} onClose={() => {}} />);

    await act(async () => {
      const deleteBtn = screen.getByRole('button', { name: /Delete Right \(B\)/ });
      expect(deleteBtn).toBeTruthy();
      fireEvent.click(deleteBtn);
    });

    const ui = useUIStore.getState();
    expect(ui.confirmModalOpen).toBe(true);

    await act(async () => {
      const { onConfirm } = ui;
      expect(onConfirm).toBeInstanceOf(Function);
      await onConfirm!();
    });

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);
    expect(mockDeleteThought).toHaveBeenCalledWith('brain-beta-002', 'th-b-201');

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('deleted_b');

    expect(showNotification).toHaveBeenCalledWith(
      'Thought Deleted',
      'Deleted "Artificial Intelligence" successfully.',
      'success'
    );

    expect(useUIStore.getState().confirmModalOpen).toBe(false);

    unmount();
  });

  it('does not resolve pair when API deleteThought fails', async () => {
    mockDeleteThought.mockRejectedValue(new Error('API error'));

    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(<ComparisonModal open={true} onClose={() => {}} />);

    await act(async () => {
      const deleteBtn = screen.getByRole('button', { name: /Delete Left \(A\)/ });
      fireEvent.click(deleteBtn);
    });

    const ui = useUIStore.getState();
    await act(async () => {
      await ui.onConfirm!();
    });

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('pending');

    expect(showNotification).toHaveBeenCalledWith(
      'Deletion Failed',
      'API failed to delete the requested thought.',
      'error'
    );

    unmount();
  });
});

describe('ComparisonModal Merge Preview', () => {
  it('opens MergeModal when Merge Preview is clicked and keeps compare modal open (legacy parity)', async () => {
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(<ComparisonModal open={true} onClose={() => {}} />);

    await act(() => {
      // The outer wrapper <button> has role="presentation" and fixed positioning.
      // Testing Library's getByRole finds all matching buttons; we target the
      // inner one by filtering out the outer overlay button.
      const mergeBtns = screen.getAllByRole('button', { name: /Merge Preview/ }) || [];
      // The inner button is the one without the fixed overlay positioning.
      // Find it by checking class presence: outer has "fixed inset-0 z-50", inner has "rounded-lg bg-indigo-600"
      const innerBtn = mergeBtns.find((btn) => !btn.getAttribute('class')?.includes('fixed'))!;
      expect(innerBtn).toBeTruthy();
      fireEvent.click(innerBtn);
    });

    const ui = useUIStore.getState();
    expect(ui.mergeModalOpen).toBe(true);
    // Legacy parity: comparison stays open; both modals stack
    expect(ui.compareModalOpen).toBe(true);
    // activePairId should remain 'pair-1' (the bug fix: prior stub nulled it)
    expect(ui.activePairId).toBe('pair-1');

    unmount();
  });

  it('closes compare modal when Skip is clicked and resolves pair as skipped', async () => {
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(<ComparisonModal open={true} onClose={() => {}} />);

    await act(() => {
      // Skip button is in the action bar, not the modal footer.
      // There are multiple "Skip" buttons (outer wrapper + inner); filter by class.
      const skipBtns = screen.getAllByRole('button', { name: /Skip/ }) || [];
      // The inner Skip button is the one without the fixed overlay positioning.
      const innerSkipBtn = skipBtns.find((btn) => !btn.getAttribute('class')?.includes('fixed'))!;
      expect(innerSkipBtn).toBeTruthy();
      fireEvent.click(innerSkipBtn);
    });

    const ui = useUIStore.getState();
    expect(ui.compareModalOpen).toBe(false);
    expect(ui.activePairId).toBeNull();

    const skippedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(skippedPair?.status).toBe('skipped');

    const stats = useScanStore.getState().stats;
    expect(stats.resolved).toBe(1);
    unmount();
  });
});

describe('ComparisonModal Open & Activate Thought', () => {
  const mockOpenAndNavigate = vi.fn();
  const mockProbeAppState = vi.fn().mockResolvedValue({ available: true });

  beforeEach(() => {
    mockOpenAndNavigate.mockReset();
    mockProbeAppState.mockResolvedValue({ available: true });
  });

  it('calls navQueue.openAndNavigate with correct brainId/thoughtId for side A', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      expect(sideABtn).toBeTruthy();
      fireEvent.click(sideABtn);
    });

    expect(mockOpenAndNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenAndNavigate).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');

    expect(showNotification).toHaveBeenCalledWith(
      'Thought Activated',
      'Navigated to Artificial Intelligence in Brain A.',
      'success'
    );

    unmount();
  });

  it('calls navQueue.openAndNavigate with correct brainId/thoughtId for side B', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideBBtn = btns.find((btn) => btn.getAttribute('class')?.includes('teal-600/20'))!;
      expect(sideBBtn).toBeTruthy();
      fireEvent.click(sideBBtn);
    });

    expect(mockOpenAndNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenAndNavigate).toHaveBeenCalledWith('brain-beta-002', 'th-b-201');

    unmount();
  });

  it('navigates with pair brain ids even when live config brains differ', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'activated' }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    // samplePair carries scan-time brain ids; config is deliberately different.
    useConfigStore.setState({
      config: {
        baseUrl: '/api/v2',
        apiKey: '',
        brainA: { id: 'brain-config-a', label: 'Config A' },
        brainB: { id: 'brain-config-b', label: 'Config B' },
      },
    });
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      expect(sideABtn).toBeTruthy();
      fireEvent.click(sideABtn);
    });

    // Pair (scan-time) brain ids win over live config.
    expect(mockOpenAndNavigate).toHaveBeenCalledTimes(1);
    expect(mockOpenAndNavigate).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');

    unmount();
  });

  it('shows already-active toast when action is already-active', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({
        ok: true,
        action: 'already-active',
      }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      fireEvent.click(sideABtn);
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Already Active',
      'Artificial Intelligence is already focused in Brain A.',
      'info'
    );

    unmount();
  });

  it('shows focused toast when action is focused', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'focused' }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      fireEvent.click(sideABtn);
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Thought Focused',
      'Artificial Intelligence is already active in Brain A; switch to that tab to view it.',
      'info'
    );

    unmount();
  });

  it('shows opened toast when action is opened', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({ ok: true, action: 'opened' }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      fireEvent.click(sideABtn);
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Brain Opened',
      'Artificial Intelligence opened in Brain A and activated.',
      'success'
    );

    unmount();
  });

  it('shows error toast when navQueue.openAndNavigate returns { ok: false }', async () => {
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate.mockResolvedValue({
        ok: false,
        error: 'Navigation failed',
      }),
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    // Flush the async /app/state probe so Open & Activate buttons are enabled.
    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      fireEvent.click(sideABtn);
    });

    expect(showNotification).toHaveBeenCalledWith(
      'Navigation Error',
      'Could not activate thought: Navigation failed',
      'error'
    );

    unmount();
  });

  it('disables both Open & Activate buttons and shows banner when /app/state is unreachable', async () => {
    mockProbeAppState.mockResolvedValue({ available: false });
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate,
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    await act(async () => {});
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

    unmount();
  });

  it('disables both Open & Activate buttons while probe is pending', async () => {
    let release!: () => void;
    const probe = new Promise<{ available: boolean }>((res) => {
      release = () => res({ available: true });
    });
    mockProbeAppState.mockImplementation(() => probe);
    const mockNavQueue = {
      openAndNavigate: mockOpenAndNavigate,
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    await act(async () => {});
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

    unmount();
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
    const mockNavQueue = {
      openAndNavigate,
      probeAppState: mockProbeAppState,
    } as unknown as NavigationQueue;
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    const { unmount } = render(
      <ComparisonModal open={true} onClose={() => {}} navQueue={mockNavQueue} />
    );

    await act(async () => {});
    await act(async () => {
      const btns = screen.getAllByRole('button', { name: /Open & Activate/ });
      const sideABtn = btns.find((btn) => btn.getAttribute('class')?.includes('indigo-600/20'))!;
      fireEvent.click(sideABtn);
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

    unmount();
  });
});

describe('ComparisonModal Partial Data Indicators', () => {
  const partialPairAOnly: DuplicatePair = {
    ...samplePair,
    matchFlags: {
      ...samplePair.matchFlags,
      partial_data: true,
    },
    availability: {
      thoughtA: { graph: false, note: false },
      thoughtB: { graph: true, note: true },
    } as PairAvailability,
  };

  const partialPairBOnly: DuplicatePair = {
    ...samplePair,
    matchFlags: {
      ...samplePair.matchFlags,
      partial_data: true,
    },
    availability: {
      thoughtA: { graph: true, note: true },
      thoughtB: { graph: false, note: false },
    } as PairAvailability,
  };

  const completePair: DuplicatePair = {
    ...samplePair,
    matchFlags: {
      ...samplePair.matchFlags,
      partial_data: false,
    },
  };

  beforeEach(() => {
    useScanStore.getState().reset();
    useUIStore.setState({ compareModalOpen: true, activePairId: 'pair-1' });
    vi.clearAllMocks();
  });

  it('renders Partial data badge in header when partial_data is true', async () => {
    useScanStore.setState({ rawPairs: [partialPairAOnly], filteredPairs: [partialPairAOnly] });
    render(<ComparisonModal open={true} onClose={() => {}} />);

    expect(screen.getByText('Partial data')).toBeDefined();
  });

  it('shows Note unavailable indicator for thought A when availability.note is false', async () => {
    useScanStore.setState({ rawPairs: [partialPairAOnly], filteredPairs: [partialPairAOnly] });
    render(<ComparisonModal open={true} onClose={() => {}} />);

    expect(screen.getByText('Note unavailable (fetch failed)')).toBeDefined();
  });

  it('shows Graph unavailable indicator for thought A when availability.graph is false', async () => {
    useScanStore.setState({ rawPairs: [partialPairAOnly], filteredPairs: [partialPairAOnly] });
    render(<ComparisonModal open={true} onClose={() => {}} />);

    expect(screen.getByText('Graph unavailable (fetch failed)')).toBeDefined();
  });

  it('shows Note unavailable indicator for thought B when availability.note is false (and A is clean)', async () => {
    useScanStore.setState({ rawPairs: [partialPairBOnly], filteredPairs: [partialPairBOnly] });
    render(<ComparisonModal open={true} onClose={() => {}} />);

    const noteUnavailable = screen.getAllByText('Note unavailable (fetch failed)');
    expect(noteUnavailable).toHaveLength(1);
    // Verify it's rendered in thought B's panel, not A's
    const bPanel = screen.getByText('Brain B').closest('[class*="rounded-xl"]') as HTMLElement;
    expect(within(bPanel).getByText('Note unavailable (fetch failed)')).toBeDefined();
    const aPanel = screen.getByText('Brain A').closest('[class*="rounded-xl"]') as HTMLElement;
    expect(within(aPanel).queryByText('Note unavailable (fetch failed)')).toBeNull();
  });

  it('shows Graph unavailable indicator for thought B when availability.graph is false (and A is clean)', async () => {
    useScanStore.setState({ rawPairs: [partialPairBOnly], filteredPairs: [partialPairBOnly] });
    render(<ComparisonModal open={true} onClose={() => {}} />);

    const graphUnavailable = screen.getAllByText('Graph unavailable (fetch failed)');
    expect(graphUnavailable).toHaveLength(1);
    // Verify it's rendered in thought B's panel, not A's
    const bPanel = screen.getByText('Brain B').closest('[class*="rounded-xl"]') as HTMLElement;
    expect(within(bPanel).getByText('Graph unavailable (fetch failed)')).toBeDefined();
    const aPanel = screen.getByText('Brain A').closest('[class*="rounded-xl"]') as HTMLElement;
    expect(within(aPanel).queryByText('Graph unavailable (fetch failed)')).toBeNull();
  });

  it('does not show any unavailable indicators for a complete pair', async () => {
    useScanStore.setState({ rawPairs: [completePair], filteredPairs: [completePair] });
    render(<ComparisonModal open={true} onClose={() => {}} />);

    expect(screen.queryByText('Partial data')).toBeNull();
    expect(screen.queryByText('Note unavailable (fetch failed)')).toBeNull();
    expect(screen.queryByText('Graph unavailable (fetch failed)')).toBeNull();
  });
});

export {};
