/** Normalize brain/thought ids before comparing (UUIDs can differ by case/whitespace). */
export function normalizeId(id: string | null | undefined): string {
  return String(id ?? '')
    .trim()
    .toLowerCase();
}

export function idsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  // null/undefined never equal anything (including each other); matches the
  // pinned semantics in ids.test.ts.
  if (a == null || b == null) return false;
  return normalizeId(a) === normalizeId(b);
}
