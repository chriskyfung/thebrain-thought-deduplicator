import type { DuplicatePair, MatchFlags, PairAvailability } from '@/domain/comparison/index.js';

/** Build a well-formed DuplicatePair for tests, mirroring the shape produced
 *  by the scan controller. Overrides merge shallowly so a single field can be
 *  tweaked without rebuilding the whole pair. */
export function makeDuplicatePair(
  overrides: {
    id?: string;
    name?: string;
    brainAId?: string;
    brainBId?: string;
    status?: DuplicatePair['status'];
    matchFlags?: Partial<MatchFlags>;
    availability?: PairAvailability;
    thoughtA?: Partial<DuplicatePair['thoughtA']>;
    thoughtB?: Partial<DuplicatePair['thoughtB']>;
  } = {}
): DuplicatePair {
  const matchFlags: MatchFlags = {
    identical_name: true,
    same_label: true,
    same_note: false,
    same_graph: false,
    exact_all: false,
    subset_match: false,
    a_subset_of_b: false,
    b_subset_of_a: false,
    ...overrides.matchFlags,
  };

  return {
    id: overrides.id ?? 'pair-1',
    name: overrides.name ?? 'Artificial Intelligence',
    brainAId: overrides.brainAId ?? 'brain-alpha-001',
    brainBId: overrides.brainBId ?? 'brain-beta-002',
    status: overrides.status ?? 'pending',
    matchFlags,
    availability: overrides.availability,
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
      ...overrides.thoughtA,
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
      ...overrides.thoughtB,
    },
  };
}
