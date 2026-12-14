import type { Attachment, ThoughtGraph, ThoughtRef, ThoughtId } from './thought.js';
import { formatBytes } from '../formatter/bytes.js';

export function normalizeGraph(graph: unknown): ThoughtGraph {
  if (!graph || typeof graph !== 'object') {
    return emptyGraph();
  }

  const g = graph as Record<string, unknown>;

  const thought = normalizeThoughtRef(g['activeThought'] ?? g['sourceThought'] ?? g['thought']);
  const parents = normalizeThoughtRefList(g['parents'] ?? g['parentThoughts']);
  const children = normalizeThoughtRefList(g['children'] ?? g['childThoughts']);
  const jumps = normalizeThoughtRefList(g['jumps'] ?? g['jumpThoughts']);
  const siblings = normalizeThoughtRefList(g['siblings'] ?? g['siblingThoughts']);
  const attachments = normalizeAttachmentList(g['attachments']);

  return {
    thought: thought as ThoughtRef,
    parents,
    children,
    jumps,
    siblings,
    attachments,
    label: resolveLabel(g),
    note: typeof g['note'] === 'string' ? g['note'] : undefined,
  };
}

function resolveLabel(g: Record<string, unknown>): string | undefined {
  // Legacy precedence: sourceThought.label wins over activeThought.label,
  // because we want the examined thought's own label, not whatever happens
  // to be active in the UI. The label may live nested under source/active
  // thought, or as a top-level field. Top-level is checked last so an
  // explicitly-nested label always wins over an ambiguous top-level one.
  const active = g['activeThought'];
  const source = g['sourceThought'];
  const thought = g['thought'];
  const labelFrom = (v: unknown): string | undefined =>
    v && typeof v === 'object' && typeof (v as Record<string, unknown>)['label'] === 'string'
      ? ((v as Record<string, unknown>)['label'] as string)
      : undefined;
  return (
    // Legacy precedence: sourceThought.label wins over activeThought.label,
    // because we want the examined thought's own label, not whatever happens
    // to be active in the UI.
    labelFrom(source) ??
    labelFrom(active) ??
    labelFrom(thought) ??
    (typeof g['label'] === 'string' ? g['label'] : undefined)
  );
}

function emptyGraph(): ThoughtGraph {
  return {
    thought: { id: '' as ThoughtId, name: '', cleanedUpName: undefined },
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  };
}

function normalizeThoughtRef(value: unknown): { id: string; name: string; cleanedUpName?: string } {
  if (!value || typeof value !== 'object') {
    return { id: '', name: '', cleanedUpName: undefined };
  }
  const r = value as Record<string, unknown>;
  return {
    id: (typeof r['id'] === 'string' ? r['id'] : '') as ThoughtId,
    name: typeof r['name'] === 'string' ? r['name'] : '',
    cleanedUpName: typeof r['cleanedUpName'] === 'string' ? r['cleanedUpName'] : undefined,
  };
}

function normalizeThoughtRefList(value: unknown): ThoughtRef[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => normalizeThoughtRef(v) as ThoughtRef);
}

export function normalizeAttachmentList(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === 'object')
    .map((a) => {
      // Name: prefer `name`, fallback to `location`, fallback to 'Unknown'
      const rawName = typeof a['name'] === 'string' ? a['name'] : '';
      const location = typeof a['location'] === 'string' ? a['location'] : '';
      const name = rawName.trim() || location.trim() || 'Unknown';

      // Size: prefer existing `size` (mock compat), fallback to computed from `dataLength`
      let size: string | undefined;
      const existingSize = typeof a['size'] === 'string' ? a['size'] : undefined;
      if (existingSize) {
        size = existingSize;
      } else {
        const dataLength =
          typeof a['dataLength'] === 'number'
            ? a['dataLength']
            : typeof a['size'] === 'number'
              ? a['size']
              : 0;
        if (dataLength > 0) {
          size = formatBytes(dataLength);
        }
      }

      return {
        id: typeof a['id'] === 'string' ? a['id'] : '',
        name,
        size,
      };
    });
}

export function extractThoughtNames(
  list: readonly { name: string; cleanedUpName?: string }[]
): string[] {
  return [...list]
    .map((r) => r.cleanedUpName || r.name)
    .map((n) => n.trim())
    .sort();
}
