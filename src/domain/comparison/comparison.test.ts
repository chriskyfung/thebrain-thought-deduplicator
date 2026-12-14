import { describe, it, expect } from 'vitest';
import { compare } from './comparison.js';
import { normalizeGraph } from '../thought/normalize.js';
import type { ThoughtGraph } from '../thought/thought.js';

describe('compare', () => {
  it('detects exact match', () => {
    const a = {
      name: 'Test Thought',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
        note: 'Note',
      }),
    };
    const b = {
      name: 'Test Thought',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't2', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
        note: 'Note',
      }),
    };
    const { pair, flags } = compare(a, b);
    expect(flags.exact_all).toBe(true);
    expect(flags.identical_name).toBe(true);
    expect(flags.same_label).toBe(true);
    expect(flags.same_note).toBe(true);
    expect(pair.name).toBe('Test Thought');
  });

  it('detects name-only match', () => {
    const a = {
      name: 'Same Name',
      label: 'Label A',
      note: 'Note A',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Same Name' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const b = {
      name: 'Same Name',
      label: 'Label B',
      note: 'Note B',
      graph: normalizeGraph({
        thought: { id: 't2', name: 'Same Name' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const { flags } = compare(a, b);
    expect(flags.identical_name).toBe(true);
    expect(flags.same_label).toBe(false);
    expect(flags.same_note).toBe(false);
    expect(flags.exact_all).toBe(false);
  });

  it('treats names differing only by case as identical', () => {
    const a = {
      name: 'Design System',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Design System' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
        note: 'Note',
      }),
    };
    const b = {
      name: 'design system',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't2', name: 'design system' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
        note: 'Note',
      }),
    };
    const { flags } = compare(a, b);
    expect(flags.identical_name).toBe(true);
    expect(flags.exact_all).toBe(true);
  });

  it('trims whitespace in name comparison', () => {
    const a = {
      name: '  Test Thought  ',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const b = {
      name: 'Test Thought',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't2', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const { flags } = compare(a, b);
    expect(flags.identical_name).toBe(true);
    expect(flags.same_label).toBe(true);
    expect(flags.same_note).toBe(true);
    expect(flags.exact_all).toBe(true);
  });

  it('trims whitespace in label comparison', () => {
    const a = {
      name: 'Test Thought',
      label: '  Label  ',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const b = {
      name: 'Test Thought',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't2', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const { flags } = compare(a, b);
    expect(flags.same_label).toBe(true);
  });

  it('trims whitespace in note comparison', () => {
    const a = {
      name: 'Test Thought',
      label: 'Label',
      note: '  Note  ',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const b = {
      name: 'Test Thought',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't2', name: 'Test Thought' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
      }),
    };
    const { flags } = compare(a, b);
    expect(flags.same_note).toBe(true);
  });

  it('does not treat two unavailable notes as equal', () => {
    const base = {
      name: 'Same Name',
      label: 'Label',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Same Name' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
      }),
    };
    const a = { ...base, note: undefined };
    const b = { ...base, note: undefined };
    const { flags } = compare(a, b, {
      availability: {
        thoughtA: { graph: true, note: false },
        thoughtB: { graph: true, note: false },
      },
    });
    expect(flags.same_note).toBe(false);
    expect(flags.exact_all).toBe(false);
    expect(flags.partial_data).toBe(true);
  });

  it('does not treat an unavailable note as a subset of an available note', () => {
    const base = {
      name: 'Same Name',
      label: 'Label',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Same Name' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
      }),
    };
    const a = { ...base, note: 'Secret note' };
    const b = { ...base, note: 'public note' };
    const { flags } = compare(a, b, {
      availability: {
        thoughtA: { graph: true, note: false },
        thoughtB: { graph: true, note: true },
      },
    });
    expect(flags.a_subset_of_b).toBe(false);
    expect(flags.subset_match).toBe(false);
    expect(flags.partial_data).toBe(true);
  });

  it('still treats two available empty notes as equal (legacy behavior)', () => {
    const base = {
      name: 'Same Name',
      label: 'Label',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Same Name' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
      }),
    };
    const a = { ...base, note: '' };
    const b = { ...base, note: '' };
    const { flags } = compare(a, b, {
      availability: {
        thoughtA: { graph: true, note: true },
        thoughtB: { graph: true, note: true },
      },
    });
    expect(flags.same_note).toBe(true);
    expect(flags.partial_data).toBe(false);
  });

  it('does not treat two unavailable graphs as equal', () => {
    const base = {
      name: 'Same Name',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Same Name' },
        parents: [{ id: 'p1', name: 'Parent' }],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
      }),
    };
    const a = { ...base };
    const b = { ...base };
    const { flags } = compare(a, b, {
      availability: {
        thoughtA: { graph: false, note: true },
        thoughtB: { graph: false, note: true },
      },
    });
    expect(flags.same_graph).toBe(false);
    expect(flags.exact_all).toBe(false);
    expect(flags.partial_data).toBe(true);
  });

  it('defaults to available when availability is omitted (legacy callers unchanged)', () => {
    const base = {
      name: 'Same Name',
      label: 'Label',
      note: 'Note',
      graph: normalizeGraph({
        thought: { id: 't1', name: 'Same Name' },
        parents: [],
        children: [],
        jumps: [],
        siblings: [],
        attachments: [],
        label: 'Label',
      }),
    };
    const { flags } = compare(base, base);
    expect(flags.exact_all).toBe(true);
    expect(flags.partial_data).toBe(false);
  });
});

describe('same_graph — real-data parity with legacy (by-name, not by-object)', () => {
  function graphWith(relations: {
    parents?: { id: string; name: string; cleanedUpName?: string }[];
    children?: { id: string; name: string; cleanedUpName?: string }[];
    jumps?: { id: string; name: string; cleanedUpName?: string }[];
    siblings?: { id: string; name: string; cleanedUpName?: string }[];
    attachments?: { id: string; name: string; size?: string }[];
  }): ThoughtGraph {
    return normalizeGraph({
      thought: { id: 't1', name: 'Root' },
      parents: relations.parents ?? [],
      children: relations.children ?? [],
      jumps: relations.jumps ?? [],
      siblings: relations.siblings ?? [],
      attachments: relations.attachments ?? [],
    });
  }

  function pairWith(graphA: ThoughtGraph, graphB: ThoughtGraph) {
    return compare(
      { name: 'Artificial Intelligence', label: 'Core Tech', note: '# AI Notes', graph: graphA },
      { name: 'Artificial Intelligence', label: 'Core Tech', note: '# AI Notes', graph: graphB }
    );
  }

  it('treats different per-brain ids on identical names as same_graph', () => {
    const { flags } = pairWith(
      graphWith({ parents: [{ id: 'p-a-1', name: 'Computer Science' }] }),
      graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science' }] })
    );
    expect(flags.same_graph).toBe(true);
    expect(flags.exact_all).toBe(true);
  });

  it('ignores relation array order', () => {
    const { flags } = pairWith(
      graphWith({
        parents: [
          { id: 'p-a-1', name: 'LLMs' },
          { id: 'p-a-2', name: 'Ethics in Tech' },
        ],
      }),
      graphWith({
        parents: [
          { id: 'p-b-1', name: 'Ethics in Tech' },
          { id: 'p-b-2', name: 'LLMs' },
        ],
      })
    );
    expect(flags.same_graph).toBe(true);
  });

  it('preserves API insertion order in thought summaries (display order)', () => {
    const { pair, flags } = pairWith(
      graphWith({
        parents: [
          { id: 'p-a-1', name: 'LLMs' },
          { id: 'p-a-2', name: 'Ethics in Tech' },
        ],
      }),
      graphWith({
        parents: [
          { id: 'p-b-1', name: 'Ethics in Tech' },
          { id: 'p-b-2', name: 'LLMs' },
        ],
      })
    );
    // Comparison ignores order (sorted projection) ...
    expect(flags.same_graph).toBe(true);
    // ... but the UI summary preserves API insertion order (unsorted projection).
    expect(pair.thoughtA.parents).toEqual(['LLMs', 'Ethics in Tech']);
    expect(pair.thoughtB.parents).toEqual(['Ethics in Tech', 'LLMs']);
  });

  it('prefers cleanedUpName and falls back to name across brains', () => {
    const { flags } = pairWith(
      graphWith({ parents: [{ id: 'p-a-1', name: 'CS', cleanedUpName: 'Computer Science' }] }),
      graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science' }] })
    );
    expect(flags.same_graph).toBe(true);
  });

  it('trims whitespace in relation names', () => {
    const { flags } = pairWith(
      graphWith({ parents: [{ id: 'p-a-1', name: '  Computer Science  ' }] }),
      graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science' }] })
    );
    expect(flags.same_graph).toBe(true);
  });

  it('matches attachments by name only, ignoring id and size', () => {
    const { flags } = pairWith(
      graphWith({ attachments: [{ id: 'att-a-1', name: 'ai_roadmap_2026.pdf', size: '2.4 MB' }] }),
      graphWith({ attachments: [{ id: 'att-b-1', name: 'ai_roadmap_2026.pdf', size: '88 KB' }] })
    );
    expect(flags.same_graph).toBe(true);
    expect(flags.exact_all).toBe(true);
  });

  it('treats different attachment names as different graphs', () => {
    const { flags } = pairWith(
      graphWith({ attachments: [{ id: 'att-a-1', name: 'a.pdf' }] }),
      graphWith({ attachments: [{ id: 'att-b-1', name: 'b.pdf' }] })
    );
    expect(flags.same_graph).toBe(false);
    expect(flags.exact_all).toBe(false);
  });

  it('fails same_graph when one parent name differs (negative control)', () => {
    const { flags } = pairWith(
      graphWith({ parents: [{ id: 'p-a-1', name: 'Computer Science' }] }),
      graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science 2' }] })
    );
    expect(flags.same_graph).toBe(false);
    expect(flags.exact_all).toBe(false);
  });

  it('fails same_graph when one side has an extra relation (negative control)', () => {
    const { flags } = pairWith(
      graphWith({ parents: [{ id: 'p-a-1', name: 'Computer Science' }] }),
      graphWith({ parents: [] })
    );
    expect(flags.same_graph).toBe(false);
  });

  it('treats duplicate relation names as a multiset, not a set', () => {
    const { flags } = pairWith(
      graphWith({
        parents: [
          { id: 'p-a-1', name: 'X' },
          { id: 'p-a-2', name: 'X' },
        ],
      }),
      graphWith({ parents: [{ id: 'p-b-1', name: 'X' }] })
    );
    expect(flags.same_graph).toBe(false);
  });

  describe('subset_match', () => {
    it('uses cleanedUpName preference so differently-spelled names still subset', () => {
      const { flags } = pairWith(
        graphWith({ parents: [{ id: 'p-a-1', name: 'CS', cleanedUpName: 'Computer Science' }] }),
        graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science' }] })
      );
      expect(flags.subset_match).toBe(true);
      expect(flags.a_subset_of_b || flags.b_subset_of_a).toBe(true);
    });

    it('equal graphs subset in both directions', () => {
      const { flags } = pairWith(
        graphWith({ parents: [{ id: 'p-a-1', name: 'Computer Science' }] }),
        graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science' }] })
      );
      expect(flags.a_subset_of_b).toBe(true);
      expect(flags.b_subset_of_a).toBe(true);
    });

    it('B ⊆ A strict (B has fewer parents than A)', () => {
      const { flags } = pairWith(
        graphWith({
          parents: [
            { id: 'p-a-1', name: 'Computer Science' },
            { id: 'p-a-2', name: 'Machine Learning' },
          ],
        }),
        graphWith({ parents: [{ id: 'p-b-1', name: 'Computer Science' }] })
      );
      expect(flags.a_subset_of_b).toBe(false);
      expect(flags.b_subset_of_a).toBe(true);
      expect(flags.subset_match).toBe(true);
    });

    it('A ⊆ B strict (A has fewer parents than B)', () => {
      const { flags } = pairWith(
        graphWith({ parents: [{ id: 'p-a-1', name: 'Computer Science' }] }),
        graphWith({
          parents: [
            { id: 'p-b-1', name: 'Computer Science' },
            { id: 'p-b-2', name: 'Machine Learning' },
          ],
        })
      );
      expect(flags.a_subset_of_b).toBe(true);
      expect(flags.b_subset_of_a).toBe(false);
      expect(flags.subset_match).toBe(true);
    });

    it('unavailable graph on A blocks B ⊆ A subset', () => {
      const a = {
        name: 'Artificial Intelligence',
        label: 'Core Tech',
        note: '# AI Notes',
        graph: graphWith({ parents: [{ id: 'p-a-1', name: 'CS' }] }),
      };
      const b = {
        name: 'Artificial Intelligence',
        label: 'Core Tech',
        note: '# AI Notes',
        graph: graphWith({ parents: [{ id: 'p-b-1', name: 'CS' }] }),
      };
      const { flags: partialFlags } = compare(a, b, {
        availability: {
          thoughtA: { graph: false, note: true },
          thoughtB: { graph: true, note: true },
        },
      });
      expect(partialFlags.a_subset_of_b).toBe(false);
      expect(partialFlags.b_subset_of_a).toBe(false);
      expect(partialFlags.partial_data).toBe(true);
    });
  });
});
