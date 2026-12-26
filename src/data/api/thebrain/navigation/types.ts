export type NavigationResult =
  | {
      ok: true;
      action: 'already-active' | 'focused' | 'activated' | 'opened';
      foregroundRestored?: boolean;
    }
  | { ok: false; error: string };

/** Outcome of probing whether /app/state is currently readable. */
export type ProbeResult = { available: true } | { available: false; error: string };

export interface NavigationQueueOptions {
  sleep?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
  tabReadyTimeoutMs?: number;
  activationTimeoutMs?: number;
  stateReadAttempts?: number;
}
