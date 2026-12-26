import type { DuplicatePair } from '../comparison/index.js';

export interface MergePlan {
  keepBrain: 'A' | 'B';
  consolidatedNote: string;
  consolidatedLabel: string;
  mergedAttachments: { id: string; name: string; size?: string }[];
  deletedThoughtId: string;
  deletedBrain: 'A' | 'B';
}

export function buildMergePlan(pair: DuplicatePair, keepBrain: 'A' | 'B' = 'A'): MergePlan {
  const source = keepBrain === 'A' ? pair.thoughtB : pair.thoughtA;
  const target = keepBrain === 'A' ? pair.thoughtA : pair.thoughtB;

  return {
    keepBrain,
    consolidatedNote: target.note || source.note || '',
    consolidatedLabel: target.label || source.label || '',
    mergedAttachments: [...target.attachments, ...source.attachments] as unknown as {
      id: string;
      name: string;
      size?: string;
    }[],
    deletedThoughtId: source.id,
    deletedBrain: keepBrain === 'A' ? 'B' : 'A',
  };
}
