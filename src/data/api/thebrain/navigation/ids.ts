/** Normalize brain/thought ids before comparing (UUIDs can differ by case/whitespace). */
export function normalizeId(id: string | null | undefined): string {
  return String(id ?? '')
    .trim()
    .toLowerCase();
}

export function idsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  const normalize = (v: string | null | undefined): string | null =>
    v == null ? null : String(v).trim().toLowerCase();
  const na = normalize(a);
  const nb = normalize(b);
  return na !== null && na === nb;
}
