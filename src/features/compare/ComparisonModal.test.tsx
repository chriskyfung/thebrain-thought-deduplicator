import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { ComparisonModal } from './ComparisonModal';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { showNotification } from '@/lib/toast';
import type { DuplicatePair, PairAvailability } from '@/domain/comparison/pair.js';
import { makeDuplicatePair } from '@/test/makeDuplicatePair.js';

const samplePair = makeDuplicatePair();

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
