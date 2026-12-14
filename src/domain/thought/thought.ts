export type BrainId = string & { __brand: 'BrainId' };
export type ThoughtId = string & { __brand: 'ThoughtId' };

export interface Attachment {
  id: string;
  name: string;
  size?: string;
}

export interface ThoughtRef {
  id: ThoughtId;
  name: string;
  cleanedUpName?: string;
}

export interface ThoughtGraph {
  thought: ThoughtRef;
  parents: ThoughtRef[];
  children: ThoughtRef[];
  jumps: ThoughtRef[];
  siblings: ThoughtRef[];
  attachments: Attachment[];
  label?: string;
  note?: string;
}

export interface Thought {
  id: ThoughtId;
  name: string;
  cleanedUpName?: string;
  label?: string;
  note?: string;
  parents: ThoughtRef[];
  children: ThoughtRef[];
  jumps: ThoughtRef[];
  siblings: ThoughtRef[];
  attachments: Attachment[];
}

export function makeBrainId(id: string): BrainId {
  return id as BrainId;
}

export function makeThoughtId(id: string): ThoughtId {
  return id as ThoughtId;
}

export function normalizeThoughtName(
  thought: { name?: string; cleanedUpName?: string } | null | undefined
): string {
  // Legacy parity: prefer cleanedUpName, fall back to name (||, not ??, so an
  // empty-string cleanedUpName still falls back to name).
  return (thought?.cleanedUpName || thought?.name || '').trim().toLowerCase();
}
