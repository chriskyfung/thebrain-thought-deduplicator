import type { CandidatePair } from '@/domain/discovery/discovery.js';
import type { PairAvailability } from '@/domain/comparison/index.js';

/** Minimal client surface used to enrich a candidate pair with graph + note detail. */
export interface DetailFetchClient {
  fetchThoughtGraph: (
    brainId: string,
    thoughtId: string,
    init?: { signal?: AbortSignal }
  ) => Promise<unknown>;
  fetchThoughtNote: (
    brainId: string,
    thoughtId: string,
    init?: { signal?: AbortSignal }
  ) => Promise<string>;
}

export interface DetailFailure {
  side: 'A' | 'B';
  kind: 'graph' | 'note';
  thoughtId: string;
  error: unknown;
}

export interface InspectPairResult {
  graphA: unknown;
  graphB: unknown;
  noteA: string;
  noteB: string;
  failures: DetailFailure[];
}

/**
 * Fetch graph + note for both sides of a candidate pair without letting a single
 * failed endpoint abort the whole scan. Every fetch runs concurrently via
 * `Promise.allSettled`; rejections degrade to `null` graph / `''` note and are
 * recorded positionally so the caller can report partial data to the user.
 *
 * User cancellation always wins: if the signal is already aborted the rejection
 * is rethrown so the scan mutation treats it as a user cancel.
 */
/** Calls a fetch and normalizes sync throws into rejected promises so they are caught by Promise.allSettled. */
const attempt = <T>(fn: () => Promise<T>): Promise<T> => {
  try {
    return fn();
  } catch (err) {
    return Promise.reject(err);
  }
};

export async function inspectPair(
  client: DetailFetchClient,
  brainAId: string,
  brainBId: string,
  pair: Pick<CandidatePair, 'itemA' | 'itemB'>,
  signal: AbortSignal
): Promise<InspectPairResult> {
  // An external cancel wins before any fetch is started.
  signal.throwIfAborted();

  const settled = await Promise.allSettled([
    attempt(() => client.fetchThoughtGraph(brainAId, pair.itemA.sourceThought.id, { signal })),
    attempt(() => client.fetchThoughtGraph(brainBId, pair.itemB.sourceThought.id, { signal })),
    attempt(() => client.fetchThoughtNote(brainAId, pair.itemA.sourceThought.id, { signal })),
    attempt(() => client.fetchThoughtNote(brainBId, pair.itemB.sourceThought.id, { signal })),
  ]);

  // Abort must always win — rethrow so the scan mutation handles it as a cancel.
  signal.throwIfAborted();

  const failures: DetailFailure[] = [];

  const graphA = settled[0].status === 'fulfilled' ? settled[0].value : null;
  const graphB = settled[1].status === 'fulfilled' ? settled[1].value : null;
  const noteA = settled[2].status === 'fulfilled' ? settled[2].value : '';
  const noteB = settled[3].status === 'fulfilled' ? settled[3].value : '';

  if (settled[0].status === 'rejected') {
    failures.push({
      side: 'A',
      kind: 'graph',
      thoughtId: pair.itemA.sourceThought.id,
      error: settled[0].reason,
    });
  }
  if (settled[1].status === 'rejected') {
    failures.push({
      side: 'B',
      kind: 'graph',
      thoughtId: pair.itemB.sourceThought.id,
      error: settled[1].reason,
    });
  }
  if (settled[2].status === 'rejected') {
    failures.push({
      side: 'A',
      kind: 'note',
      thoughtId: pair.itemA.sourceThought.id,
      error: settled[2].reason,
    });
  }
  if (settled[3].status === 'rejected') {
    failures.push({
      side: 'B',
      kind: 'note',
      thoughtId: pair.itemB.sourceThought.id,
      error: settled[3].reason,
    });
  }

  return { graphA, graphB, noteA, noteB, failures };
}

/** Derive per-side availability from recorded failures. A side is unavailable
 * when any detail fetch for it failed; its degraded empty values must not be
 * treated as real data by comparison or the UI. */
export function computeAvailability(failures: DetailFailure[]): PairAvailability {
  const failedGraphSides = new Set(failures.filter((f) => f.kind === 'graph').map((f) => f.side));
  const failedNoteSides = new Set(failures.filter((f) => f.kind === 'note').map((f) => f.side));
  return {
    thoughtA: {
      graph: !failedGraphSides.has('A'),
      note: !failedNoteSides.has('A'),
    },
    thoughtB: {
      graph: !failedGraphSides.has('B'),
      note: !failedNoteSides.has('B'),
    },
  };
}
