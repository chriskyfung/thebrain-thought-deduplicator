import type { AppStateResponse, AppStateTabResponse } from '../client.js';

export interface ParsedAppState {
  tabs: AppStateTabResponse[];
  currentBrainId: string | null;
  activeThoughtId: string | null;
}

function isUsableTab(tab: unknown): tab is AppStateTabResponse {
  return (
    typeof tab === 'object' &&
    tab !== null &&
    typeof (tab as Record<string, unknown>)['brainId'] === 'string'
  );
}

/**
 * Parse /app/state into a navigable model. Returns null when the payload is
 * unreadable (network down, wrong key, Cloud API 404, malformed body) so
 * callers can fail closed instead of guessing.
 */
export function parseAppState(raw: unknown): ParsedAppState | null {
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
