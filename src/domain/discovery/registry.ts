import type { DiscoveryMode, DiscoveryStrategy } from './discovery.js';
import { keywordStrategy } from './strategies/keyword.js';
import { graphBfsStrategy } from './strategies/graph-bfs.js';
import { characterSweepStrategy } from './strategies/character-sweep.js';
import { batchSeedStrategy } from './strategies/batch-seed.js';

export const STRATEGY_REGISTRY: Record<DiscoveryMode, DiscoveryStrategy> = {
  keyword: keywordStrategy,
  bfs: graphBfsStrategy,
  sweep: characterSweepStrategy,
  batch: batchSeedStrategy,
};

export function getStrategy(mode: DiscoveryMode): DiscoveryStrategy {
  const strategy = STRATEGY_REGISTRY[mode];
  if (!strategy) throw new Error(`Unknown discovery strategy: ${mode}`);
  return strategy;
}
