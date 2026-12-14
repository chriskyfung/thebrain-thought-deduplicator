import type { DiscoveryStrategy } from '../discovery.js';
import { alignMapsByNames, asItemList, indexThoughtsByName, wrapThoughtItem } from '../harvest.js';

export const characterSweepStrategy: DiscoveryStrategy = {
  mode: 'sweep',
  run: async ({
    brainAId,
    brainBId,
    searchThoughts,
    sweepCharset,
    sweepDelayMs,
    sweepMaxResults,
    signal,
  }) => {
    signal.throwIfAborted();

    const charsetInput = sweepCharset ?? 'abcdefghijklmnopqrstuvwxyz0123456789';
    const charset = Array.from(new Set(charsetInput.toLowerCase().split(''))).filter(
      (c) => c && c !== ' '
    );
    const delayMs = sweepDelayMs ?? 0;
    const maxResults = sweepMaxResults ?? 100;

    if (charset.length === 0) {
      throw new Error('Character Sweep requires a non-empty sweep charset.');
    }

    const harvestedA = new Map<
      string,
      { sourceThought: { id: string; name: string; cleanedUpName?: string } }
    >();
    const harvestedB = new Map<
      string,
      { sourceThought: { id: string; name: string; cleanedUpName?: string } }
    >();

    for (let i = 0; i < charset.length; i++) {
      signal.throwIfAborted();
      const char = charset[i];
      if (!char) continue;

      const [resA, resB] = await Promise.all([
        searchThoughts(brainAId, char, maxResults),
        searchThoughts(brainBId, char, maxResults),
      ]);

      signal.throwIfAborted();

      asItemList(resA).forEach((item) => {
        const wrapped = wrapThoughtItem(item);
        if (wrapped && wrapped.sourceThought.id) {
          harvestedA.set(wrapped.sourceThought.id, wrapped);
        }
      });
      asItemList(resB).forEach((item) => {
        const wrapped = wrapThoughtItem(item);
        if (wrapped && wrapped.sourceThought.id) {
          harvestedB.set(wrapped.sourceThought.id, wrapped);
        }
      });

      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    return {
      pairs: alignMapsByNames(
        indexThoughtsByName(Array.from(harvestedA.values())),
        indexThoughtsByName(Array.from(harvestedB.values()))
      ),
      countA: harvestedA.size,
      countB: harvestedB.size,
    };
  },
};
