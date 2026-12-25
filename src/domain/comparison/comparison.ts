import type { ThoughtGraph } from '../thought/thought.js';
import type { DuplicatePair, MatchFlags, PairAvailability } from './pair.js';
import { extractThoughtNames } from '../thought/normalize.js';

export function compare(
  a: { name: string; label?: string; note?: string; graph: ThoughtGraph },
  b: { name: string; label?: string; note?: string; graph: ThoughtGraph },
  options: { availability?: PairAvailability } = {}
): {
  pair: Omit<DuplicatePair, 'id' | 'status' | 'brainAId' | 'brainBId'>;
  flags: MatchFlags;
} {
  const aAvail = options.availability?.thoughtA;
  const bAvail = options.availability?.thoughtB;
  // When availability is not supplied (legacy callers), every detail is
  // treated as available so behavior is unchanged.
  const aNoteAvailable = aAvail?.note ?? true;
  const bNoteAvailable = bAvail?.note ?? true;
  const aGraphAvailable = aAvail?.graph ?? true;
  const bGraphAvailable = bAvail?.graph ?? true;

  const sameName = (a.name || '').trim().toLowerCase() === (b.name || '').trim().toLowerCase();
  // Labels are projected from graphs: an unavailable graph means an unknown label.
  const sameLabel =
    aGraphAvailable && bGraphAvailable && (a.label || '').trim() === (b.label || '').trim();
  const sameNote =
    aNoteAvailable && bNoteAvailable && (a.note || '').trim() === (b.note || '').trim();

  // Canonical, legacy-faithful projections: sorted, trimmed display names.
  // Cross-brain equality must never depend on per-brain thought/attachment ids,
  // attachment size, array order, or cleanedUpName-vs-name spelling.
  const graphA = projectGraph(a.graph);
  const graphB = projectGraph(b.graph);

  // A degraded graph yields an empty projection: unavailable graphs must not
  // count as equal, and missing relations must not prove subset inclusion.
  const sameGraph =
    aGraphAvailable &&
    bGraphAvailable &&
    sameStringArray(graphA.parents, graphB.parents) &&
    sameStringArray(graphA.children, graphB.children) &&
    sameStringArray(graphA.jumps, graphB.jumps) &&
    sameStringArray(graphA.siblings, graphB.siblings) &&
    sameStringArray(graphA.attachments, graphB.attachments);

  const exactAll = sameName && sameLabel && sameNote && sameGraph;

  // Subset inclusion is conservative: missing data never proves inclusion.
  const effectiveNoteA = aNoteAvailable ? a.note : undefined;
  const effectiveNoteB = bNoteAvailable ? b.note : undefined;
  const effectiveLabelA = aGraphAvailable ? a.label : undefined;
  const effectiveLabelB = bGraphAvailable ? b.label : undefined;

  const notesSub: boolean = Boolean(
    aNoteAvailable &&
    (!effectiveNoteA?.trim() ||
      (effectiveNoteA &&
        effectiveNoteB &&
        Boolean(effectiveNoteB.trim().includes(effectiveNoteA.trim()))))
  );
  const labelSub: boolean = Boolean(
    aGraphAvailable &&
    (!effectiveLabelA?.trim() ||
      (effectiveLabelA && effectiveLabelB && effectiveLabelA.trim() === effectiveLabelB.trim()))
  );

  const graphSubsetAToB =
    aGraphAvailable &&
    bGraphAvailable &&
    isSubsetList(graphA.parents, graphB.parents) &&
    isSubsetList(graphA.children, graphB.children) &&
    isSubsetList(graphA.jumps, graphB.jumps) &&
    isSubsetList(graphA.siblings, graphB.siblings) &&
    isSubsetList(graphA.attachments, graphB.attachments);

  const graphSubsetBToA =
    aGraphAvailable &&
    bGraphAvailable &&
    isSubsetList(graphB.parents, graphA.parents) &&
    isSubsetList(graphB.children, graphA.children) &&
    isSubsetList(graphB.jumps, graphA.jumps) &&
    isSubsetList(graphB.siblings, graphA.siblings) &&
    isSubsetList(graphB.attachments, graphA.attachments);

  const aSubsetB: boolean = notesSub && labelSub && graphSubsetAToB;
  const bSubsetA: boolean = Boolean(
    bNoteAvailable &&
    (!effectiveNoteB?.trim() ||
      (effectiveNoteB &&
        effectiveNoteA &&
        Boolean(effectiveNoteA.trim().includes(effectiveNoteB.trim())))) &&
    bGraphAvailable &&
    (!effectiveLabelB?.trim() ||
      (effectiveLabelB && effectiveLabelA && effectiveLabelB.trim() === effectiveLabelA.trim())) &&
    graphSubsetBToA
  );
  const subsetMatch = aSubsetB || bSubsetA;

  const flags: MatchFlags = {
    identical_name: sameName,
    same_label: sameLabel,
    same_note: sameNote,
    same_graph: sameGraph,
    exact_all: exactAll,
    subset_match: subsetMatch,
    a_subset_of_b: aSubsetB,
    b_subset_of_a: bSubsetA,
    partial_data: !aNoteAvailable || !bNoteAvailable || !aGraphAvailable || !bGraphAvailable,
  };

  return {
    pair: {
      name: a.name || b.name,
      matchFlags: flags,
      thoughtA: thoughtSummary(a),
      thoughtB: thoughtSummary(b),
    },
    flags,
  };
}

/** Sorted projection used for all comparison & subset logic (legacy parity). */
interface GraphProjection {
  parents: string[];
  children: string[];
  jumps: string[];
  siblings: string[];
  attachments: string[];
}

function projectGraph(graph: ThoughtGraph): GraphProjection {
  return {
    parents: extractThoughtNames(graph.parents),
    children: extractThoughtNames(graph.children),
    jumps: extractThoughtNames(graph.jumps),
    siblings: extractThoughtNames(graph.siblings),
    attachments: graph.attachments.map((att) => att.name.trim()).sort(),
  };
}

/**
 * Display-order projection used for the Compare modal and pair cards.
 * Preserves API insertion order (legacy: raw arrays are rendered as-is).
 * Sorted `GraphProjection` must not leak into the UI.
 */
function extractThoughtNamesInOrder(
  list: readonly { name: string; cleanedUpName?: string }[]
): string[] {
  return list.map((r) => (r.cleanedUpName || r.name || '').trim());
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

function isSubsetList(arrA: readonly string[], arrB: readonly string[]): boolean {
  return arrA.every((itemA) => arrB.includes(itemA));
}

function thoughtSummary(t: { name: string; label?: string; note?: string; graph: ThoughtGraph }) {
  return {
    id: t.graph.thought.id,
    name: t.name,
    label: t.label || '',
    note: t.note || '',
    parents: extractThoughtNamesInOrder(t.graph.parents),
    children: extractThoughtNamesInOrder(t.graph.children),
    jumps: extractThoughtNamesInOrder(t.graph.jumps),
    siblings: extractThoughtNamesInOrder(t.graph.siblings),
    attachments: t.graph.attachments.map((a) => ({
      id: a.id,
      name: a.name.trim(),
      size: a.size,
    })),
  };
}
