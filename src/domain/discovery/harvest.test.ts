import { describe, it, expect } from 'vitest';
import { wrapThoughtItem, asItemList, indexThoughtsByName, alignMapsByNames } from './harvest.js';

describe('wrapThoughtItem', () => {
  it('wraps a plain thought object', () => {
    const result = wrapThoughtItem({ id: 't1', name: 'Test Thought' });
    expect(result).toEqual({ sourceThought: { id: 't1', name: 'Test Thought' } });
  });

  it('extracts sourceThought when present', () => {
    const result = wrapThoughtItem({
      sourceThought: { id: 't1', name: 'Test Thought', cleanedUpName: 'test thought' },
    });
    expect(result).toEqual({
      sourceThought: { id: 't1', name: 'Test Thought', cleanedUpName: 'test thought' },
    });
  });

  it('returns null for invalid input', () => {
    expect(wrapThoughtItem(null)).toBeNull();
    expect(wrapThoughtItem(undefined)).toBeNull();
    expect(wrapThoughtItem('string')).toBeNull();
    expect(wrapThoughtItem({})).toBeNull();
    expect(wrapThoughtItem({ name: 'No ID' })).toBeNull();
    expect(wrapThoughtItem({ id: 'No Name' })).toBeNull();
  });
});

describe('asItemList', () => {
  it('returns arrays as-is', () => {
    expect(asItemList([1, 2, 3])).toEqual([1, 2, 3]);
  });

  it('extracts items from { items }', () => {
    expect(asItemList({ items: [1, 2] })).toEqual([1, 2]);
  });

  it('returns empty array for non-array, non-object', () => {
    expect(asItemList(null)).toEqual([]);
    expect(asItemList(undefined)).toEqual([]);
    expect(asItemList('string')).toEqual([]);
    expect(asItemList({})).toEqual([]);
  });
});

describe('indexThoughtsByName', () => {
  it('indexes thoughts by normalized name', () => {
    const items = [
      { sourceThought: { id: 'a', name: 'Alpha' } },
      { sourceThought: { id: 'b', name: 'beta' } },
      { sourceThought: { id: 'c', name: 'ALPHA' } },
    ];
    const map = indexThoughtsByName(items);
    expect(map.get('alpha')).toEqual({ sourceThought: { id: 'a', name: 'Alpha' } });
    expect(map.get('beta')).toEqual({ sourceThought: { id: 'b', name: 'beta' } });
    expect(map.size).toBe(2); // first occurrence wins
    expect(map.get('nonexistent')).toBeUndefined();
  });

  it('handles empty input', () => {
    expect(indexThoughtsByName([]).size).toBe(0);
  });
});

describe('alignMapsByNames', () => {
  it('aligns two maps by name', () => {
    const mapA = new Map([
      ['alpha', { sourceThought: { id: 'a', name: 'Alpha' } }],
      ['beta', { sourceThought: { id: 'b', name: 'Beta' } }],
    ]);
    const mapB = new Map([
      ['alpha', { sourceThought: { id: 'x', name: 'Alpha' } }],
      ['gamma', { sourceThought: { id: 'y', name: 'Gamma' } }],
    ]);
    const pairs = alignMapsByNames(mapA, mapB);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.itemA.sourceThought.id).toBe('a');
    expect(pairs[0]!.itemB.sourceThought.id).toBe('x');
  });
});
