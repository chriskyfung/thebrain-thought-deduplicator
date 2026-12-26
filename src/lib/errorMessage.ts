/** Extract a message from an unknown thrown value.
 *
 * `Error` instances contribute their `message`; anything else is
 * stringified with `String()` so callers always get a string (never
 * `undefined`) for logs and toasts. Plain objects stringify to
 * `[object Object]`, matching the previous inline idiom.
 */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
