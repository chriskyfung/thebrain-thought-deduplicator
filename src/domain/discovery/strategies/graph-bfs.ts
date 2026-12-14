import type { DiscoveryStrategy } from '../discovery.js';
import { alignMapsByNames, wrapThoughtItem } from '../harvest.js';

export const graphBfsStrategy: DiscoveryStrategy = {
  mode: 'bfs',
  run: async ({ brainAId, brainBId, fetchThoughtGraph, getAppState, bfsMaxDepth, signal }) => {
    signal.throwIfAborted();

    const maxDepth = Math.min(5, Math.max(1, bfsMaxDepth ?? 2));

    const seedA = await getSeedThought(brainAId, 'A', { getAppState, signal });
    signal.throwIfAborted();
    const seedB = await getSeedThought(brainBId, 'B', { getAppState, signal });
    signal.throwIfAborted();

    const harvestA = await crawlBrain(brainAId, seedA.id, {
      fetchThoughtGraph,
      signal,
      maxDepth,
    });
    signal.throwIfAborted();
    const harvestB = await crawlBrain(brainBId, seedB.id, {
      fetchThoughtGraph,
      signal,
      maxDepth,
    });

    return {
      pairs: alignMapsByNames(harvestA.map, harvestB.map),
      countA: harvestA.map.size,
      countB: harvestB.map.size,
      degradedFetches: harvestA.degraded + harvestB.degraded,
    };
  },
};

async function getSeedThought(
  brainId: string,
  label: string,
  ctx: {
    getAppState: () => Promise<unknown>;
    signal: AbortSignal;
  }
): Promise<{ id: string; name: string }> {
  try {
    const appState = await ctx.getAppState();
    const tabs = (
      appState as {
        tabs?: Array<{ brainId?: string; activeThoughtId?: string; activeThoughtName?: string }>;
      } | null
    )?.tabs;
    const tab = tabs?.find((t) => t.brainId === brainId);
    if (tab?.activeThoughtId) {
      return { id: tab.activeThoughtId, name: tab.activeThoughtName || '' };
    }
  } catch {
    // An external cancel must win over a transient seed lookup failure.
    ctx.signal.throwIfAborted();
  }
  throw new Error(
    `No active thought found for Brain ${label}. Open the brain in a TheBrain tab to establish the BFS crawl seed node.`
  );
}

interface CrawlResult {
  map: Map<string, { sourceThought: { id: string; name: string; cleanedUpName?: string } }>;
  degraded: number;
}

async function crawlBrain(
  brainId: string,
  startId: string,
  ctx: {
    fetchThoughtGraph: (brainId: string, thoughtId: string) => Promise<unknown | null>;
    signal: AbortSignal;
    maxDepth: number;
  }
): Promise<CrawlResult> {
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: startId, depth: 0 }];
  const harvested = new Map<
    string,
    { sourceThought: { id: string; name: string; cleanedUpName?: string } }
  >();
  let degraded = 0;

  while (queue.length > 0) {
    ctx.signal.throwIfAborted();
    const { id, depth } = queue.shift()!;
    if (visited.has(id) || depth > ctx.maxDepth) continue;
    visited.add(id);

    let graph: unknown;
    try {
      graph = await ctx.fetchThoughtGraph(brainId, id);
    } catch {
      // An external cancel must win over a transient graph failure.
      ctx.signal.throwIfAborted();
      // Legacy parity: one bad graph endpoint skips this node; the crawl continues.
      degraded += 1;
      continue;
    }
    if (!graph) continue;

    const g = graph as Record<string, unknown>;
    const active = g['activeThought'] ?? g['sourceThought'];
    if (active) {
      const wrapped = wrapThoughtItem(active);
      if (wrapped) {
        const key = ((wrapped.sourceThought.cleanedUpName ?? wrapped.sourceThought.name) || '')
          .trim()
          .toLowerCase();
        if (key && !harvested.has(key)) harvested.set(key, wrapped);
      }
    }

    const neighbors = ([] as unknown[]).concat(
      g['parents'] ?? [],
      g['children'] ?? [],
      g['jumps'] ?? [],
      g['siblings'] ?? []
    );
    for (const n of neighbors) {
      if (n && typeof n === 'object') {
        const nn = n as Record<string, unknown>;
        if (typeof nn['id'] === 'string' && !visited.has(nn['id'])) {
          queue.push({ id: nn['id'], depth: depth + 1 });
        }
      }
    }
  }

  return { map: harvested, degraded };
}
