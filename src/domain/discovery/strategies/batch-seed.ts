import type { DiscoveryStrategy } from '../discovery.js';
import { asItemList, wrapThoughtItem } from '../harvest.js';

export const batchSeedStrategy: DiscoveryStrategy = {
  mode: 'batch',
  run: async ({ brainAId, brainBId, searchThoughts, batchSeedChars, batchMaxResults, signal }) => {
    signal.throwIfAborted();

    const seedChars = batchSeedChars ?? 'aeioust';
    const maxResults = batchMaxResults ?? 100;

    const harvested = new Map<
      string,
      { sourceThought: { id: string; name: string; cleanedUpName?: string } }
    >();
    for (const c of seedChars) {
      signal.throwIfAborted();
      const res = await searchThoughts(brainAId, c, maxResults);
      asItemList(res).forEach((item) => {
        const wrapped = wrapThoughtItem(item);
        if (wrapped && wrapped.sourceThought.id) {
          harvested.set(wrapped.sourceThought.id, wrapped);
        }
      });
    }

    const seedsA = Array.from(harvested.values());
    signal.throwIfAborted();

    if (seedsA.length === 0) {
      return { pairs: [], countA: 0, countB: 0 };
    }

    const candidatePairs: Array<{
      itemA: { sourceThought: { id: string; name: string; cleanedUpName?: string } };
      itemB: { sourceThought: { id: string; name: string; cleanedUpName?: string } };
    }> = [];

    for (let i = 0; i < seedsA.length; i++) {
      signal.throwIfAborted();
      const itemA = seedsA[i];
      if (!itemA) continue;
      const name = itemA.sourceThought.cleanedUpName || itemA.sourceThought.name;

      const resB = await searchThoughts(brainBId, name, maxResults);
      signal.throwIfAborted();

      const targetKey = ((itemA.sourceThought.cleanedUpName ?? itemA.sourceThought.name) || '')
        .trim()
        .toLowerCase();
      const matchItem = asItemList(resB).find((item) => {
        const wrapped = wrapThoughtItem(item);
        return (
          wrapped &&
          wrapped.sourceThought &&
          ((wrapped.sourceThought.cleanedUpName ?? wrapped.sourceThought.name) || '')
            .trim()
            .toLowerCase() === targetKey
        );
      });

      if (matchItem)
        candidatePairs.push({
          itemA,
          itemB: matchItem as {
            sourceThought: { id: string; name: string; cleanedUpName?: string };
          },
        });
    }

    return {
      pairs: candidatePairs,
      countA: seedsA.length,
      countB: candidatePairs.length,
    };
  },
};
