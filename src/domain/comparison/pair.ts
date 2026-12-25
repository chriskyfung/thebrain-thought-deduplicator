export type PairStatus = 'pending' | 'skipped' | 'deleted_a' | 'deleted_b' | 'merged';
export type MatchCriteria =
  'identical_name' | 'same_label' | 'same_note' | 'same_graph' | 'exact_all' | 'subset_match';

export interface ThoughtAvailability {
  graph: boolean;
  note: boolean;
}

export interface PairAvailability {
  thoughtA: ThoughtAvailability;
  thoughtB: ThoughtAvailability;
}

export interface MatchFlags {
  identical_name: boolean;
  same_label: boolean;
  same_note: boolean;
  same_graph: boolean;
  exact_all: boolean;
  subset_match: boolean;
  a_subset_of_b: boolean;
  b_subset_of_a: boolean;
  partial_data?: boolean;
}

import type { Attachment } from '../thought/thought.js';

export interface DuplicatePair {
  id: string;
  name: string;
  /** The brain ids these thoughts were scanned from, captured at scan time so
   * navigation never depends on live config (which may change after a scan). */
  brainAId: string;
  brainBId: string;
  status: PairStatus;
  matchFlags: MatchFlags;
  /** Which sides had their detail data actually fetched vs degraded to empty defaults. */
  availability?: PairAvailability;
  thoughtA: {
    id: string;
    name: string;
    label: string;
    note: string;
    parents: string[];
    children: string[];
    jumps: string[];
    siblings: string[];
    attachments: Attachment[];
  };
  thoughtB: {
    id: string;
    name: string;
    label: string;
    note: string;
    parents: string[];
    children: string[];
    jumps: string[];
    siblings: string[];
    attachments: Attachment[];
  };
}
