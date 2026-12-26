import type { TheBrainEndpoints } from './endpoints.js';
import type { AppStateResponse, AppStateTabResponse } from './client.js';

export type NavigationResult =
  | {
      ok: true;
      action: 'already-active' | 'focused' | 'activated' | 'opened';
      foregroundRestored?: boolean;
    }
  | { ok: false; error: string };

interface ParsedAppState {
  tabs: AppStateTabResponse[];
  currentBrainId: string | null;
  activeThoughtId: string | null;
}

interface NavigationQueueOptions {
  sleep?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
  tabReadyTimeoutMs?: number;
  activationTimeoutMs?: number;
  stateReadAttempts?: number;
}

/** Normalize brain/thought ids before comparing (UUIDs can differ by case/whitespace). */
function idsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  const normalize = (v: string | null | undefined): string | null =>
    v == null ? null : String(v).trim().toLowerCase();
  const na = normalize(a);
  const nb = normalize(b);
  return na !== null && na === nb;
}

function normalizeId(id: string | null | undefined): string {
  return String(id ?? '')
    .trim()
    .toLowerCase();
}

/** Outcome of probing whether /app/state is currently readable. */
export type ProbeResult = { available: true } | { available: false; error: string };

function isUsableTab(tab: unknown): tab is AppStateTabResponse {
  return (
    typeof tab === 'object' &&
    tab !== null &&
    typeof (tab as Record<string, unknown>)['brainId'] === 'string'
  );
}

/**
 * Build a successful navigation result. `foregroundRestored` is `true` only
 * when restoration actually succeeded; `false` means restoration was attempted
 * but could not be verified; `undefined` means no restore was needed.
 */
function navigationResult(
  action: 'focused' | 'activated' | 'opened',
  foregroundRestored?: boolean
): NavigationResult {
  return foregroundRestored === true
    ? { ok: true, action, foregroundRestored: true }
    : foregroundRestored === false
      ? { ok: true, action, foregroundRestored: false }
      : { ok: true, action };
}

/**
 * Parse /app/state into a navigable model. Returns null when the payload is
 * unreadable (network down, wrong key, Cloud API 404, malformed body) so
 * callers can fail closed instead of guessing.
 */
function parseAppState(raw: unknown): ParsedAppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const state = raw as Partial<AppStateResponse>;
  const tabsRaw = state.tabs;
  let tabs: AppStateTabResponse[] = [];
  if (tabsRaw !== null && tabsRaw !== undefined) {
    if (!Array.isArray(tabsRaw)) return null;
    tabs = tabsRaw.filter(isUsableTab);
  }
  return {
    tabs,
    currentBrainId: state.currentBrainId ?? null,
    activeThoughtId: state.activeThoughtId ?? null,
  };
}

export class NavigationQueue {
  // Strictly serialises calls one at a time. Kept separate from each caller's
  // result promise so a rejected caller can never wedge the queue for later
  // callers.
  private tail: Promise<void> = Promise.resolve();
  // In-flight navigations keyed by normalized brainId/thoughtId so concurrent
  // identical clicks share one execution instead of queueing duplicates.
  private readonly inflight = new Map<string, Promise<NavigationResult>>();
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly pollIntervalMs: number;
  private readonly tabReadyTimeoutMs: number;
  private readonly activationTimeoutMs: number;
  private readonly stateReadAttempts: number;

  constructor(
    private readonly endpoints: Pick<
      TheBrainEndpoints,
      'getAppState' | 'openBrain' | 'activateThought'
    >,
    options: NavigationQueueOptions = {}
  ) {
    this.sleep =
      options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.pollIntervalMs = options.pollIntervalMs ?? 200;
    this.tabReadyTimeoutMs = options.tabReadyTimeoutMs ?? 10_000;
    this.activationTimeoutMs = options.activationTimeoutMs ?? 5_000;
    this.stateReadAttempts = options.stateReadAttempts ?? 3;
  }

  async openAndNavigate(brainId: string, thoughtId: string): Promise<NavigationResult> {
    const key = `${normalizeId(brainId)}|${normalizeId(thoughtId)}`;

    // Coalesce concurrent identical clicks: share one execution instead of
    // queueing duplicate navigations that could open duplicate tabs.
    const existing = this.inflight.get(key);
    if (existing) return existing;

    const next = this.tail.then(() => this._executeOpenAndNavigate(brainId, thoughtId));

    // Always absorb rejection on the stored tail so the next click runs even if
    // this one failed. Each caller still observes its own result.
    this.tail = next.then(
      () => undefined,
      () => undefined
    );

    const settled = next.finally(() => this.inflight.delete(key));
    this.inflight.set(key, settled);
    return settled;
  }

  /**
   * Probe whether /app/state is readable right now (single direct read, not
   * queued). Used by the UI to enable/disable Open & Activate before the user
   * clicks. A `tabs: null` payload counts as readable.
   */
  async probeAppState(): Promise<ProbeResult> {
    try {
      const raw = await this.endpoints.getAppState();
      const parsed = parseAppState(raw);
      if (parsed === null) {
        return { available: false, error: 'TheBrain tab state (/app/state) is not readable.' };
      }
      return { available: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { available: false, error: message };
    }
  }

  /**
   * Read /app/state with a small number of retries. Transient failures (TheBrain
   * busy, momentary proxy glitch) are retried; a persistently unreadable state
   * fails closed rather than guessing and opening a duplicate tab.
   */
  private async _readAppState(): Promise<ParsedAppState | null> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < this.stateReadAttempts; attempt++) {
      try {
        const raw = await this.endpoints.getAppState();
        const parsed = parseAppState(raw);
        if (parsed !== null) return parsed;
        // Payload present but malformed — treat as unreadable, don't retry
        // endlessly on a shape TheBrain will never return usefully.
        return null;
      } catch (err) {
        lastError = err;
        if (attempt < this.stateReadAttempts - 1) {
          await this.sleep(this.pollIntervalMs);
        }
      }
    }
    console.warn('Could not read TheBrain tab state (/app/state):', lastError);
    return null;
  }

  private async _pollUntil(
    condition: () => Promise<boolean> | boolean,
    timeoutMs: number,
    label: string
  ): Promise<boolean> {
    const deadline = Date.now() + Math.max(0, timeoutMs);
    while (Date.now() < deadline) {
      try {
        if (await condition()) return true;
      } catch (err) {
        // Transient read failure during polling = not ready yet; keep waiting.
        console.warn(`Navigation poll (${label}) skipped a read:`, err);
      }
      await this.sleep(this.pollIntervalMs);
    }
    return false;
  }

  /**
   * Re-read app state and return the open tab for brainId, preferring the
   * currently active tab when several tabs reference the same brain.
   */
  private async _findTab(brainId: string): Promise<AppStateTabResponse | null> {
    const state = await this._readAppState();
    if (!state) return null;
    const matches = state.tabs.filter((t) => idsEqual(t.brainId, brainId));
    if (matches.length === 0) return null;
    const active = matches.find((t) => t.isActive);
    return active ?? matches[0] ?? null;
  }

  private async _restoreForeground(
    snapshot: { currentBrainId: string | null; activeThoughtId: string | null } | null,
    targetBrainId: string
  ): Promise<boolean | undefined> {
    if (!snapshot || !snapshot.currentBrainId || !snapshot.activeThoughtId) return undefined; // nothing to restore

    // Same brain: the user explicitly asked to change the thought within this
    // brain — don't yank them back to the old thought.
    if (idsEqual(snapshot.currentBrainId, targetBrainId)) return undefined;

    const now = await this._readAppState();
    if (!now) return undefined; // unreadable — can't tell, don't yank

    // Only restore if we actually moved the foreground to the target brain.
    // If it's elsewhere, the user moved it mid-operation — don't yank them back.
    if (!idsEqual(now.currentBrainId, targetBrainId)) return undefined;

    // We moved foreground to the target tab; move it back to the snapshot
    // thought so the user is left where they started (Option B).
    try {
      await this.endpoints.activateThought(snapshot.currentBrainId, snapshot.activeThoughtId);
      return await this._pollUntil(
        async () => {
          const fresh = await this._readAppState();
          return (
            !!fresh &&
            idsEqual(fresh.currentBrainId, snapshot.currentBrainId) &&
            idsEqual(fresh.activeThoughtId, snapshot.activeThoughtId)
          );
        },
        this.activationTimeoutMs,
        'foreground-restore'
      );
    } catch (err) {
      console.error('Foreground restore activation failed:', err);
      return false; // attempted but failed
    }
  }

  /**
   * Activate the target thought and verify the target tab holds it. Activates,
   * polls for confirmation, retries activation once on timeout, polls again —
   * and only returns `true` when the target tab's active thought is actually
   * observed.
   */
  private async _activateAndVerify(brainId: string, thoughtId: string): Promise<boolean> {
    const matches = (tab: AppStateTabResponse | null) =>
      !!tab && idsEqual(tab.activeThoughtId, thoughtId);

    // Activate, poll for confirmation, retry activation once on timeout,
    // poll again — only `true` when the target tab's active thought is
    // actually observed. At most two activateThought calls.
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.endpoints.activateThought(brainId, thoughtId);
      if (
        await this._pollUntil(
          async () => matches(await this._findTab(brainId)),
          this.activationTimeoutMs,
          'activation'
        )
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Activate the target thought inside the given (already-read) tab, then
   * restore the original foreground. Shared by the existing-tab,
   * pre-open-re-check, and post-open branches so restore-on-failure lives
   * in exactly one place.
   *
   * When `tab` already holds `thoughtId`, returns `focused` without calling
   * `activateThought` (that would switch the foreground tab). Otherwise
   * activates and verifies; on failure attempts best-effort restore and
   * returns { ok: false }. `action` is 'activated' for an already-open tab
   * or 'opened' for a tab just opened. Never opens a brain itself — the
   * caller opens exactly once.
   */
  private async _activateInTab(
    tab: AppStateTabResponse | null,
    brainId: string,
    thoughtId: string,
    snapshot: ParsedAppState | null,
    action: 'activated' | 'opened'
  ): Promise<NavigationResult> {
    if (!tab || !idsEqual(tab.activeThoughtId, thoughtId)) {
      const verified = await this._activateAndVerify(brainId, thoughtId);
      if (!verified) {
        // Best-effort restore: activation may have switched foreground before
        // it failed verification.
        await this._restoreForeground(snapshot, brainId);
        return {
          ok: false,
          error: `Thought ${thoughtId} was not activated in brain ${brainId}.`,
        };
      }
      return navigationResult(action, await this._restoreForeground(snapshot, brainId));
    }
    // Thought already active in its tab. Don't call activateThought — that
    // would switch the foreground tab; leave the user where they are.
    return { ok: true, action: 'focused' };
  }

  private async _executeOpenAndNavigate(
    brainId: string,
    thoughtId: string
  ): Promise<NavigationResult> {
    let snapshot: ParsedAppState | null = null;

    try {
      // Read /app/state once up front. If we cannot read it we fail closed: we
      // never openBrain on a guess, which is the duplicate-tab source this fix
      // removes.
      const state = await this._readAppState();
      if (state === null) {
        return {
          ok: false,
          error:
            'Could not read TheBrain tab state (/app/state). Brain was not opened. Please check your Local API connection and try again.',
        };
      }

      // Snapshot the foreground before we touch anything, so we can put the user
      // back where they started (Option B: never permanently steal the active tab).
      snapshot = state;

      // 1. The thought is already the active foreground thought — nothing to do.
      if (
        snapshot.currentBrainId !== null &&
        snapshot.activeThoughtId !== null &&
        idsEqual(snapshot.currentBrainId, brainId) &&
        idsEqual(snapshot.activeThoughtId, thoughtId)
      ) {
        return { ok: true, action: 'already-active' };
      }

      // 2. A tab for this brain is already open (fresh read).
      const existingTab = await this._findTab(brainId);
      if (existingTab) {
        return await this._activateInTab(existingTab, brainId, thoughtId, snapshot, 'activated');
      }

      // 3. No open tab for this brain. Fail-closed: confirm state is still
      // readable right before opening (an external action may have opened it).
      const preOpen = await this._readAppState();
      if (preOpen === null) {
        return {
          ok: false,
          error:
            'Could not read TheBrain tab state (/app/state) before opening. Brain was not opened.',
        };
      }
      const tabJustOpened = preOpen.tabs.find((t) => idsEqual(t.brainId, brainId));
      if (tabJustOpened) {
        return await this._activateInTab(tabJustOpened, brainId, thoughtId, snapshot, 'activated');
      }

      // Open exactly once. If it fails we never retry open — a retry-open is the
      // duplicate-tab source this fix removes.
      try {
        await this.endpoints.openBrain(brainId);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('openBrain failed:', err);
        if (snapshot) await this._restoreForeground(snapshot, brainId);
        return { ok: false, error: `Could not open brain in TheBrain app: ${message}` };
      }

      // Wait for the tab to actually appear in /app/state before activating.
      const tabReady = await this._pollUntil(
        async () => {
          const tab = await this._findTab(brainId);
          return !!tab;
        },
        this.tabReadyTimeoutMs,
        'tab-ready'
      );
      if (!tabReady) {
        // Deliberately no foreground restore here: we never switched the
        // foreground to the target brain, so there is nothing to yank back.
        return {
          ok: false,
          error: `TheBrain tab for brain ${brainId} did not become ready after open. Thought was not activated.`,
        };
      }

      // tab just appeared; activate the target thought now that it exists.
      return await this._activateInTab(null, brainId, thoughtId, snapshot, 'opened');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Navigation queue execution error:', err);
      if (snapshot) await this._restoreForeground(snapshot, brainId);
      return { ok: false, error: message };
    }
  }
}
