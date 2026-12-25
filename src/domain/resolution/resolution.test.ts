import { describe, it, expect } from 'vitest';
import { applyResolution } from './resolution.js';

describe('applyResolution', () => {
  const pair = {
    id: 'pair-1',
    name: 'Test',
    brainAId: 'brain-a',
    brainBId: 'brain-b',
    status: 'pending' as const,
    matchFlags: {
      identical_name: true,
      same_label: false,
      same_note: false,
      same_graph: false,
      exact_all: false,
      subset_match: false,
      a_subset_of_b: false,
      b_subset_of_a: false,
    },
    thoughtA: {
      id: 'a',
      name: 'Test',
      label: '',
      note: '',
      parents: [],
      children: [],
      jumps: [],
      siblings: [],
      attachments: [],
    },
    thoughtB: {
      id: 'b',
      name: 'Test',
      label: '',
      note: '',
      parents: [],
      children: [],
      jumps: [],
      siblings: [],
      attachments: [],
    },
  };

  it('skip sets status to skipped', () => {
    const result = applyResolution(pair, 'skip');
    expect(result.status).toBe('skipped');
  });

  it('delete_a sets status to deleted_a', () => {
    const result = applyResolution(pair, 'delete_a');
    expect(result.status).toBe('deleted_a');
  });

  it('delete_b sets status to deleted_b', () => {
    const result = applyResolution(pair, 'delete_b');
    expect(result.status).toBe('deleted_b');
  });

  it('merge sets status to merged', () => {
    const result = applyResolution(pair, 'merge');
    expect(result.status).toBe('merged');
  });

  it('does not mutate original pair', () => {
    applyResolution(pair, 'skip');
    expect(pair.status).toBe('pending');
  });
});
