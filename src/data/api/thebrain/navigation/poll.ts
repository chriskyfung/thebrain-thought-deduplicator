export function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface PollUntilOptions {
  timeoutMs: number;
  intervalMs: number;
  sleep: (ms: number) => Promise<void>;
  label: string;
}

/**
 * Poll `condition` every `intervalMs` until it returns true or `timeoutMs`
 * elapses. Transient condition failures are logged and treated as "not yet".
 */
export async function pollUntil(
  condition: () => Promise<boolean> | boolean,
  options: PollUntilOptions
): Promise<boolean> {
  const deadline = Date.now() + Math.max(0, options.timeoutMs);
  while (Date.now() < deadline) {
    try {
      if (await condition()) return true;
    } catch (err) {
      // Transient read failure during polling = not ready yet; keep waiting.
      console.warn(`Navigation poll (${options.label}) skipped a read:`, err);
    }
    await options.sleep(options.intervalMs);
  }
  return false;
}
