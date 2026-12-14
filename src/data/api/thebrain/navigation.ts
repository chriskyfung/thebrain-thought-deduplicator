import type { TheBrainEndpoints } from './endpoints.js';

export type NavigationResult =
  | { ok: true; action: 'already-active' | 'focused' | 'activated' | 'opened' }
  | { ok: false; error: string };

interface NavigationQueueOptions {
  sleep?: (ms: number) => Promise<void>;
  verifyDelayMs?: number;
  retryDelayMs?: number;
}
export class NavigationQueue {
  // The stored "tail" promise chains calls strictly one at a time. It is kept
  // separate from each caller's result promise so a rejected caller can never
  // wedge the queue for later callers (legacy: navQueue.then(...).catch(...)).
  private tail: Promise<void> = Promise.resolve();
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly verifyDelayMs: number;
  private readonly retryDelayMs: number;

  constructor(
    private readonly endpoints: Pick<
      TheBrainEndpoints,
      'getAppState' | 'openBrain' | 'activateThought'
    >,
    options: NavigationQueueOptions = {}
  ) {
    this.sleep =
      options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.verifyDelayMs = options.verifyDelayMs ?? 250;
    this.retryDelayMs = options.retryDelayMs ?? 200;
  }

  async openAndNavigate(brainId: string, thoughtId: string): Promise<NavigationResult> {
    const next = this.tail.then(() => this._executeOpenAndNavigate(brainId, thoughtId));

    // Always absorb rejection on the stored tail so the next click runs even if
    // this one failed. Each caller still observes its own result.
    this.tail = next.then(
      () => undefined,
      () => undefined
    );

    return next;
  }

  private async _executeOpenAndNavigate(
    brainId: string,
    thoughtId: string
  ): Promise<NavigationResult> {
    let appState: {
      tabs?: Array<{ brainId?: string; activeThoughtId?: string }>;
      currentBrainId?: string;
      activeThoughtId?: string;
    } | null = null;

    try {
      try {
        const raw = await this.endpoints.getAppState();
        appState = {
          tabs:
            (raw.tabs as Array<{ brainId?: string; activeThoughtId?: string }> | undefined) ??
            undefined,
          currentBrainId: raw.currentBrainId,
          activeThoughtId: raw.activeThoughtId,
        };
      } catch (err) {
        console.warn('Could not fetch app state prior to navigation:', err);
      }

      // Legacy parity: only inspect tabs when the payload is well-formed; a
      // malformed payload falls through to open-brain navigation.
      if (appState && Array.isArray(appState.tabs)) {
        if (appState.currentBrainId === brainId && appState.activeThoughtId === thoughtId) {
          return { ok: true, action: 'already-active' };
        }

        const existingTab = appState.tabs.find((tab) => tab.brainId === brainId);

        if (existingTab) {
          if (existingTab.activeThoughtId === thoughtId) {
            await this.endpoints.activateThought(brainId, thoughtId);
            await this._verifyActivationState(brainId, thoughtId);
            return { ok: true, action: 'focused' };
          }

          await this.endpoints.activateThought(brainId, thoughtId);
          await this._verifyActivationState(brainId, thoughtId);
          return { ok: true, action: 'activated' };
        }
      }

      await this.endpoints.openBrain(brainId);
      await this.endpoints.activateThought(brainId, thoughtId);
      await this._verifyActivationState(brainId, thoughtId);

      return { ok: true, action: 'opened' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Navigation queue execution error:', err);
      return { ok: false, error: message };
    }
  }

  private async _verifyActivationState(brainId: string, thoughtId: string): Promise<boolean> {
    // Brief delay to give TheBrain desktop UI time to finish processing tab switch
    await this.sleep(this.verifyDelayMs);

    let checkState:
      | {
          currentBrainId?: string;
          activeThoughtId?: string;
        }
      | undefined;

    try {
      const raw = await this.endpoints.getAppState();
      checkState = {
        currentBrainId: raw.currentBrainId,
        activeThoughtId: raw.activeThoughtId,
      };
    } catch (err) {
      console.warn('Post-activation state verification skipped:', err);
      return false;
    }

    if (checkState?.currentBrainId === brainId && checkState?.activeThoughtId === thoughtId) {
      return true;
    }

    console.warn('Post-activation check mismatch. Retrying activation call...');
    // Retry activation once if target thought was not activated. A retry
    // failure propagates to the outer catch and surfaces as { ok: false }.
    await this.endpoints.activateThought(brainId, thoughtId);
    await this.sleep(this.retryDelayMs);
    return true;
  }
}
