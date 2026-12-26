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
