'use client';

import * as React from 'react';
import type { NavigationQueue, NavigationResult } from '@/data/api/thebrain/navigation/index.js';
import type { DuplicatePair } from '@/domain/comparison/index.js';
import { errorMessage } from '@/lib/errorMessage.js';
import { showNotification } from '@/lib/toast';

export type NavigationSide = 'A' | 'B';

export interface NavigationToast {
  title: string;
  message: string;
  type: 'info' | 'success';
}

/**
 * Build the contextual toast for a navigation result, preserving legacy
 * tones (focused = info, already-active ignores the restore suffix).
 */
export function navigationToastFor(
  result: Extract<NavigationResult, { ok: true }>,
  name: string,
  sideLabel: string
): NavigationToast {
  const restored =
    result.foregroundRestored === true
      ? ' — you are back on your original tab'
      : result.foregroundRestored === false
        ? ' — your previous tab could not be restored'
        : '';
  switch (result.action) {
    case 'already-active':
      return {
        title: 'Already Active',
        message: `${name} is already focused in ${sideLabel}.`,
        type: 'info',
      };
    case 'focused':
      return {
        title: 'Thought Focused',
        message: `${name} is already active in ${sideLabel}; switch to that tab to view it.${restored}`,
        type: 'info',
      };
    case 'activated':
      return {
        title: 'Thought Activated',
        message: `Navigated to ${name} in ${sideLabel}.${restored}`,
        type: 'success',
      };
    case 'opened':
      return {
        title: 'Brain Opened',
        message: `${name} opened in ${sideLabel} and activated.${restored}`,
        type: 'success',
      };
    default:
      return {
        title: 'Thought Activated',
        message: `Navigated to ${name} in ${sideLabel}.`,
        type: 'success',
      };
  }
}

function notifyNavigationError(message: string) {
  showNotification('Navigation Error', `Could not activate thought: ${message}`, 'error');
}

export function useComparisonNavigation({
  pair,
  navQueue,
}: {
  pair?: DuplicatePair;
  navQueue?: NavigationQueue;
}) {
  // Whether the TheBrain Local API /app/state endpoint is reachable. Open &
  // Activate is disabled while probing and whenever the endpoint is unreachable
  // (network down, wrong API key, or Cloud API which does not expose /app/*).
  const [probeStatus, setProbeStatus] = React.useState<'checking' | 'available' | 'unavailable'>(
    'checking'
  );
  // Which side's navigation is in flight; both buttons disable while pending.
  const [pendingSide, setPendingSide] = React.useState<NavigationSide | null>(null);

  // Both Open & Activate buttons share the same disabled state.
  const navDisabled = probeStatus !== 'available' || pendingSide !== null || !navQueue;

  const runProbe = React.useCallback(async () => {
    if (!navQueue) {
      return 'unavailable';
    }
    try {
      const result = await navQueue.probeAppState();
      return result.available ? 'available' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }, [navQueue]);

  // Runs the probe directly (bypassing the effect's cancellation guard) so the
  // Retry button can refresh status on demand. Retries are intentionally
  // unguarded — the user explicitly asked to re-check.
  const retryProbe = React.useCallback(async () => {
    const status = await runProbe();
    setProbeStatus(status);
  }, [runProbe]);

  React.useEffect(() => {
    let cancelled = false;
    runProbe()
      .then((status) => {
        if (!cancelled) setProbeStatus(status);
      })
      .catch(() => {
        if (!cancelled) setProbeStatus('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [navQueue, runProbe]);

  const openThought = React.useCallback(
    async (side: NavigationSide) => {
      if (!pair || !navQueue) return;
      // Navigate with the brain ids captured at scan time, not live config, so
      // reconfiguring brains after a scan cannot send a thought to the wrong brain.
      const { brainId, thoughtId } =
        side === 'A'
          ? { brainId: pair.brainAId, thoughtId: pair.thoughtA.id }
          : { brainId: pair.brainBId, thoughtId: pair.thoughtB.id };
      const name = pair.name;
      setPendingSide(side);
      try {
        const result = await navQueue.openAndNavigate(brainId, thoughtId);
        if (!result.ok) {
          notifyNavigationError(result.error);
          return;
        }
        // Contextual toasts per legacy behavior. TheBrain has no background-only
        // activation, so activating another brain briefly moves the foreground tab;
        // we restore it when possible (foregroundRestored).
        const sideLabel = side === 'A' ? 'Brain A' : 'Brain B';
        const toast = navigationToastFor(result, name, sideLabel);
        showNotification(toast.title, toast.message, toast.type);
      } catch (err) {
        notifyNavigationError(errorMessage(err));
      } finally {
        setPendingSide(null);
      }
    },
    [pair, navQueue]
  );

  return { probeStatus, pendingSide, navDisabled, runProbe, retryProbe, openThought };
}
