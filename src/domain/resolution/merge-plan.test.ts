import { describe, it, expect } from 'vitest';
import { buildMergePlan } from './merge-plan.js';

describe('buildMergePlan', () => {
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
      label: 'Label A',
      note: 'Note A',
      parents: [],
      children: [],
      jumps: [],
      siblings: [],
      attachments: [{ id: 'att-a-1', name: 'file.pdf', size: '1.2 MB' }],
    },
    thoughtB: {
      id: 'b',
      name: 'Test',
      label: 'Label B',
      note: 'Note B',
      parents: [],
      children: [],
      jumps: [],
      siblings: [],
      attachments: [],
    },
  };

  it('keeps brain A by default', () => {
    const plan = buildMergePlan(pair as never);
    expect(plan.keepBrain).toBe('A');
    expect(plan.deletedBrain).toBe('B');
    expect(plan.deletedThoughtId).toBe('b');
    expect(plan.consolidatedLabel).toBe('Label A');
  });

  it('keeps brain B when specified', () => {
    const plan = buildMergePlan(pair as never, 'B');
    expect(plan.keepBrain).toBe('B');
    expect(plan.deletedBrain).toBe('A');
    expect(plan.deletedThoughtId).toBe('a');
    expect(plan.consolidatedLabel).toBe('Label B');
  });

  it('consolidates notes', () => {
    const plan = buildMergePlan(pair as never, 'A');
    expect(plan.consolidatedNote).toBe('Note A');
  });

  it('uses source note when target has none', () => {
    const pairNoTargetNote = { ...pair, thoughtA: { ...pair.thoughtA, note: '' } };
    const plan = buildMergePlan(pairNoTargetNote as never, 'A');
    expect(plan.consolidatedNote).toBe('Note B');
  });
});
