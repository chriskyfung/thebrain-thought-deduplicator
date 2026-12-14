import type { DiscoveryStrategy } from '../discovery.js';
import { alignMapsByNames, asItemList, indexThoughtsByName } from '../harvest.js';

export const keywordStrategy: DiscoveryStrategy = {
  mode: 'keyword',
  run: async ({
    brainAId,
    brainBId,
    searchThoughts,
    keywordQuery,
    keywordMaxResults,
    allowEmptyQuery = false,
    signal,
  }) => {
    signal.throwIfAborted();

    const query = keywordQuery ?? '';
    const maxResults = keywordMaxResults ?? 100;

    if (!query && !allowEmptyQuery) {
      throw new Error('Keyword Search requires a non-empty Target Keyword.');
    }

    const [resA, resB] = await Promise.all([
      searchThoughts(brainAId, query, maxResults),
      searchThoughts(brainBId, query, maxResults),
    ]);

    signal.throwIfAborted();

    const listA = asItemList(resA);
    const listB = asItemList(resB);

    return {
      pairs: alignMapsByNames(indexThoughtsByName(listA), indexThoughtsByName(listB)),
      countA: listA.length,
      countB: listB.length,
    };
  },
};
