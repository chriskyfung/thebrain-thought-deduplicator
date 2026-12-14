export type DiscoveryMode = 'keyword' | 'bfs' | 'sweep' | 'batch';

export interface CandidatePair {
  itemA: { sourceThought: { id: string; name: string; cleanedUpName?: string } };
  itemB: { sourceThought: { id: string; name: string; cleanedUpName?: string } };
}

export interface HarvestResult {
  pairs: CandidatePair[];
  countA: number;
  countB: number;
  /** Number of detail fetches that failed and were degraded (graph/note unavailable). */
  degradedFetches?: number;
}

export interface DiscoveryStrategy {
  mode: DiscoveryMode;
  run: (ctx: {
    brainAId: string;
    brainBId: string;
    searchThoughts: (brainId: string, query: string, maxResults: number) => Promise<unknown[]>;
    fetchThoughtGraph: (brainId: string, thoughtId: string) => Promise<unknown | null>;
    fetchThoughtNote: (brainId: string, thoughtId: string) => Promise<string>;
    getAppState: () => Promise<{
      tabs?: Array<{ brainId?: string; activeThoughtId?: string; activeThoughtName?: string }>;
      currentBrainId?: string;
      activeThoughtId?: string;
    } | null>;
    allowEmptyQuery?: boolean;
    signal: AbortSignal;
    // Strategy-specific configuration (read by the relevant strategy)
    keywordQuery?: string;
    keywordMaxResults?: number;
    bfsMaxDepth?: number;
    sweepCharset?: string;
    sweepDelayMs?: number;
    sweepMaxResults?: number;
    batchSeedChars?: string;
    batchMaxResults?: number;
  }) => Promise<HarvestResult>;
}
