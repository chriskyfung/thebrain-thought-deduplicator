import type { DuplicatePair, PairStatus } from '../comparison/index.js';

export type ResolutionAction = 'skip' | 'delete_a' | 'delete_b' | 'merge';

export function applyResolution(pair: DuplicatePair, action: ResolutionAction): DuplicatePair {
  const statusMap: Record<ResolutionAction, PairStatus> = {
    skip: 'skipped',
    delete_a: 'deleted_a',
    delete_b: 'deleted_b',
    merge: 'merged',
  };
  return { ...pair, status: statusMap[action] };
}
