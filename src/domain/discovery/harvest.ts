import type { CandidatePair } from './discovery.js';

export function wrapThoughtItem(
  item: unknown
): { sourceThought: { id: string; name: string; cleanedUpName?: string } } | null {
  if (!item || typeof item !== 'object') return null;
  const src = (item as Record<string, unknown>)['sourceThought'] ?? item;
  if (!src || typeof src !== 'object') return null;
  const s = src as Record<string, unknown>;
  const id = typeof s['id'] === 'string' ? s['id'] : '';
  const name = typeof s['name'] === 'string' ? s['name'] : '';
  if (!id || !name) return null;
  return {
    sourceThought: {
      id,
      name,
      cleanedUpName: typeof s['cleanedUpName'] === 'string' ? s['cleanedUpName'] : undefined,
    },
  };
}

export function asItemList(response: unknown): unknown[] {
  if (Array.isArray(response)) return response;
  if (response && typeof response === 'object') {
    const r = response as Record<string, unknown>;
    if (Array.isArray(r['items'])) return r['items'];
    if (Array.isArray(r['brains'])) return r['brains'];
  }
  return [];
}

export function indexThoughtsByName(
  items: readonly unknown[]
): Map<string, { sourceThought: { id: string; name: string; cleanedUpName?: string } }> {
  const map = new Map<
    string,
    { sourceThought: { id: string; name: string; cleanedUpName?: string } }
  >();
  for (const item of items) {
    const wrapped = wrapThoughtItem(item);
    if (!wrapped) continue;
    const key = ((wrapped.sourceThought.cleanedUpName ?? wrapped.sourceThought.name) || '')
      .trim()
      .toLowerCase();
    if (key && !map.has(key)) map.set(key, wrapped);
  }
  return map;
}

export function alignMapsByNames(
  mapA: Map<string, { sourceThought: { id: string; name: string; cleanedUpName?: string } }>,
  mapB: Map<string, { sourceThought: { id: string; name: string; cleanedUpName?: string } }>
): CandidatePair[] {
  const pairs: CandidatePair[] = [];
  for (const [, itemA] of mapA) {
    const itemB = mapB.get(
      ((itemA.sourceThought.cleanedUpName ?? itemA.sourceThought.name) || '').trim().toLowerCase()
    );
    if (itemB) pairs.push({ itemA, itemB });
  }
  return pairs;
}
