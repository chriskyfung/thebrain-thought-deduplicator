import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PairCard } from './PairCard';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useDeleteThought } from '@/features/results/useDeleteThought';
import { makeDuplicatePair } from '@/test/makeDuplicatePair.js';

vi.mock('@/state/scanStore');
vi.mock('@/state/uiStore');
vi.mock('@/features/results/useDeleteThought');

const basePair = makeDuplicatePair({ matchFlags: { same_note: true, same_graph: true } });

beforeEach(() => {
  vi.mocked(useScanStore).mockReturnValue({
    resolvePair: vi.fn(),
    togglePairExpanded: vi.fn(),
    expandedPairIds: [],
  });
  vi.mocked(useUIStore).mockReturnValue({ setMergeModalOpen: vi.fn() });
  vi.mocked(useDeleteThought).mockReturnValue({ deleteThought: vi.fn() });
});

describe('PairCard badges', () => {
  it('renders Exact Match badge for an exact_all pair', () => {
    const pair = { ...basePair, matchFlags: { ...basePair.matchFlags, exact_all: true } };
    render(<PairCard pair={pair} onCompare={vi.fn()} />);
    expect(screen.getByText('Exact Match (All)')).toBeDefined();
    expect(screen.queryByText('Partial data')).toBeNull();
  });

  it('renders both match badge and Partial data badge when partial', () => {
    const pair = {
      ...basePair,
      matchFlags: {
        ...basePair.matchFlags,
        exact_all: false,
        same_label: true,
        same_note: false,
        partial_data: true,
      },
    };
    render(<PairCard pair={pair} onCompare={vi.fn()} />);
    expect(screen.getByText('Same Label')).toBeDefined();
    expect(screen.getByText('Partial data')).toBeDefined();
  });

  it('renders both Identical Name and Partial data badges together', () => {
    const pair = {
      ...basePair,
      matchFlags: {
        ...basePair.matchFlags,
        exact_all: false,
        same_label: false,
        same_note: false,
        same_graph: false,
        partial_data: true,
      },
    };
    render(<PairCard pair={pair} onCompare={vi.fn()} />);
    expect(screen.getByText('Identical Name')).toBeDefined();
    expect(screen.getByText('Partial data')).toBeDefined();
  });
});
