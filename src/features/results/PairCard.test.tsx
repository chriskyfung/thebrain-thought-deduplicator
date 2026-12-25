import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PairCard } from './PairCard';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useDeleteThought } from '@/features/results/useDeleteThought';
import type { DuplicatePair } from '@/domain/comparison/pair.js';

vi.mock('@/state/scanStore');
vi.mock('@/state/uiStore');
vi.mock('@/features/results/useDeleteThought');

const basePair: DuplicatePair = {
  id: 'pair-1',
  name: 'Artificial Intelligence',
  brainAId: 'brain-alpha-001',
  brainBId: 'brain-beta-002',
  status: 'pending',
  matchFlags: {
    identical_name: true,
    same_label: true,
    same_note: true,
    same_graph: true,
    exact_all: false,
    subset_match: false,
    a_subset_of_b: false,
    b_subset_of_a: false,
  },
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
