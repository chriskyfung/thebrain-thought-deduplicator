import { describe, it, expect } from 'vitest';
import { normalizeGraph, extractThoughtNames, normalizeAttachmentList } from './normalize.js';

describe('normalizeGraph', () => {
  it('normalizes a complete graph', () => {
    const graph = normalizeGraph({
      activeThought: { id: 't1', name: 'Root', cleanedUpName: 'root' },
      parents: [{ id: 'p1', name: 'Parent' }],
      children: [{ id: 'c1', name: 'Child' }],
      jumps: [{ id: 'j1', name: 'Jump' }],
      siblings: [{ id: 's1', name: 'Sibling' }],
      attachments: [{ id: 'att1', name: 'file.pdf', size: '1 MB' }],
      label: 'Label',
      note: 'Note',
    });
    expect(graph.thought.id).toBe('t1');
    expect(graph.thought.name).toBe('Root');
    expect(graph.parents).toHaveLength(1);
    expect(graph.children).toHaveLength(1);
    expect(graph.jumps).toHaveLength(1);
    expect(graph.siblings).toHaveLength(1);
    expect(graph.attachments).toHaveLength(1);
    expect(graph.label).toBe('Label');
    expect(graph.note).toBe('Note');
  });

  it('handles null input', () => {
    const graph = normalizeGraph(null);
    expect(graph.thought.id).toBe('');
    expect(graph.parents).toEqual([]);
    expect(graph.children).toEqual([]);
  });

  it('handles undefined input', () => {
    const graph = normalizeGraph(undefined);
    expect(graph.thought.id).toBe('');
  });

  it('normalizes alternative key names', () => {
    const graph = normalizeGraph({
      sourceThought: { id: 't1', name: 'Root' },
      parentThoughts: [{ id: 'p1', name: 'Parent' }],
      childThoughts: [],
      jumpThoughts: [],
      siblingThoughts: [],
      attachments: [],
    });
    expect(graph.thought.id).toBe('t1');
    expect(graph.parents).toHaveLength(1);
  });

  it('extracts label nested under sourceThought', () => {
    const graph = normalizeGraph({
      sourceThought: { id: 't1', name: 'Root', label: 'Core Tech' },
      parents: [],
    });
    expect(graph.label).toBe('Core Tech');
  });

  it('extracts label nested under activeThought', () => {
    const graph = normalizeGraph({
      activeThought: { id: 't1', name: 'Root', label: 'Active Label' },
      parents: [],
    });
    expect(graph.label).toBe('Active Label');
  });

  it('prefers sourceThought label over activeThought label', () => {
    const graph = normalizeGraph({
      activeThought: { id: 't1', name: 'Root', label: 'Active Label' },
      sourceThought: { id: 't1', name: 'Root', label: 'Source Label' },
      parents: [],
    });
    expect(graph.label).toBe('Source Label');
  });

  it('falls back to top-level label when no nested label exists', () => {
    const graph = normalizeGraph({
      activeThought: { id: 't1', name: 'Root' },
      label: 'Top Level',
    });
    expect(graph.label).toBe('Top Level');
  });

  it('returns undefined when no label exists anywhere', () => {
    const graph = normalizeGraph({
      activeThought: { id: 't1', name: 'Root' },
      parents: [],
    });
    expect(graph.label).toBeUndefined();
  });
});

describe('extractThoughtNames', () => {
  it('extracts and sorts names', () => {
    const list = [
      { name: 'Charlie', cleanedUpName: 'charlie' },
      { name: 'Alpha', cleanedUpName: 'alpha' },
      { name: 'Beta' },
    ];
    const names = extractThoughtNames(list);
    expect(names).toEqual(['Beta', 'alpha', 'charlie']);
  });

  it('handles empty list', () => {
    expect(extractThoughtNames([])).toEqual([]);
  });

  it('falls back to name when cleanedUpName is an empty string (legacy parity)', () => {
    const list = [{ name: 'Real Name', cleanedUpName: '' }];
    const names = extractThoughtNames(list);
    expect(names).toEqual(['Real Name']);
  });
});

describe('normalizeAttachmentList', () => {
  it('handles real API payload with null name and dataLength', () => {
    const apiResponse = [
      {
        id: 'att-3',
        name: null,
        dataLength: 116651,
        location: 'att-3.jpeg',
        type: 12,
        isNotes: false,
      },
    ];
    const result = normalizeAttachmentList(apiResponse);
    expect(result[0]!.name).toBe('att-3.jpeg'); // location used as filename
    expect(result[0]!.size).toBe('113.9 KB'); // formatBytes(116651)
    expect(result[0]!.id).toBe('att-3');
  });

  it('prefers name over location', () => {
    const apiResponse = [
      {
        id: 'att-1',
        name: 'custom_name.pdf',
        dataLength: 2508800,
        location: 'fallback.pdf',
      },
    ];
    const result = normalizeAttachmentList(apiResponse);
    expect(result[0]!.name).toBe('custom_name.pdf'); // name wins
    expect(result[0]!.size).toBe('2.4 MB'); // formatBytes(2508800)
  });

  it('maintains mock fixture compatibility (pre-formatted size)', () => {
    const mockFixture = [
      {
        id: 'att-1',
        name: 'ai_roadmap_2026.pdf',
        size: '2.4 MB', // Already formatted in mocks
      },
    ];
    const result = normalizeAttachmentList(mockFixture);
    expect(result[0]!.size).toBe('2.4 MB'); // uses existing size
  });

  it('handles missing size and dataLength gracefully', () => {
    const result = normalizeAttachmentList([{ id: 'att-1', name: 'test.pdf' }]);
    expect(result[0]!.size).toBeUndefined();
    expect(result[0]!.name).toBe('test.pdf');
  });

  it('falls back to Unknown when both name and location are missing', () => {
    const result = normalizeAttachmentList([{ id: 'att-1', dataLength: 100 }]);
    expect(result[0]!.name).toBe('Unknown');
    expect(result[0]!.size).toBe('100 B');
  });

  it('handles non-array input', () => {
    expect(normalizeAttachmentList(null)).toEqual([]);
    expect(normalizeAttachmentList(undefined)).toEqual([]);
    expect(normalizeAttachmentList('not an array')).toEqual([]);
  });

  it('filters out invalid attachment objects', () => {
    const input = [
      { id: 'valid', name: 'file.pdf', dataLength: 100 },
      null,
      'string',
      { id: 'valid2', name: 'file2.pdf', dataLength: 200 },
    ];
    const result = normalizeAttachmentList(input);
    expect(result).toHaveLength(2);
    expect(result[0]!.name).toBe('file.pdf');
    expect(result[1]!.name).toBe('file2.pdf');
  });
});
