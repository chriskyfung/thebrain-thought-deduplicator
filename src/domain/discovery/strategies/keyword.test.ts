import { describe, it, expect, vi, beforeEach } from 'vitest';
import { keywordStrategy } from './keyword.js';

const searchThoughts = vi.fn((brainId: string, query: string, maxResults: number) => {
  void brainId;
  void query;
  void maxResults;
  return Promise.resolve([{ id: 't1', name: 'Alpha' }]);
});

const ctx = {
  brainAId: 'brain-a',
  brainBId: 'brain-b',
  searchThoughts: async (brainId: string, query: string, maxResults: number) => {
    return searchThoughts(brainId, query, maxResults);
  },
  fetchThoughtGraph: async () => null,
  fetchThoughtNote: async () => '',
  getAppState: async () => null,
  signal: new AbortController().signal,
};

describe('keywordStrategy', () => {
  beforeEach(() => {
    searchThoughts.mockClear();
  });

  it('throws on an empty query when allowEmptyQuery is omitted', async () => {
    await expect(keywordStrategy.run({ ...ctx, keywordQuery: '' })).rejects.toThrow(
      'Keyword Search requires a non-empty Target Keyword.'
    );
  });

  it('throws on an empty query when allowEmptyQuery is false', async () => {
    await expect(
      keywordStrategy.run({ ...ctx, keywordQuery: '', allowEmptyQuery: false })
    ).rejects.toThrow('Keyword Search requires a non-empty Target Keyword.');
  });

  it('returns aligned pairs when allowEmptyQuery is true and query is empty', async () => {
    const result = await keywordStrategy.run({ ...ctx, keywordQuery: '', allowEmptyQuery: true });
    expect(searchThoughts).toHaveBeenCalledWith('brain-a', '', 100);
    expect(searchThoughts).toHaveBeenCalledWith('brain-b', '', 100);
    expect(result.countA).toBe(1);
    expect(result.countB).toBe(1);
    expect(result.pairs.length).toBe(1);
  });

  it('filters by a non-empty query', async () => {
    await keywordStrategy.run({ ...ctx, keywordQuery: 'Alpha', allowEmptyQuery: false });
    expect(searchThoughts).toHaveBeenCalledWith('brain-a', 'Alpha', 100);
  });
});
