'use client';

import { useCallback } from 'react';

import { useConfigStore } from '@/state/configStore';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { createTheBrainClientForMode } from '@/data/api/thebrain/index.js';
import { showNotification } from '@/lib/toast';
import type { DuplicatePair } from '@/domain/comparison/index.js';

/**
 * Deletes a thought from the specified brain (A or B) for a given pair.
 * Shows a confirmation dialog via the shared ConfirmationModal, calls the API,
 * and updates local state on success ??matching legacy deleteSingleSide behavior.
 */
export function useDeleteThought() {
  const { config } = useConfigStore();
  const { resolvePair } = useScanStore();
  const { setConfirmModal } = useUIStore();

  /**
   * Deletes a single side of a duplicate pair server-side.
   *
   * @param pair   The duplicate pair containing the thought to delete.
   * @param side   'A' deletes thoughtA, 'B' deletes thoughtB.
   * @param options.updateLocalState  Whether to call resolvePair to update local store state (default: true).
   * @param options.onSuccess         Optional callback invoked after a successful API delete.
   */
  const deleteThought = useCallback(
    (
      pair: DuplicatePair,
      side: 'A' | 'B',
      options?: {
        updateLocalState?: boolean;
        onSuccess?: () => void;
      }
    ) => {
      // Defensive guard: ensure config and brains exist before proceeding.
      // Prevents a silent throw that would leave buttons appearing unclickable.
      if (!config?.brainA?.id || !config?.brainB?.id) {
        showNotification(
          'Configuration Error',
          'Brain configuration is missing. Please configure brains first.',
          'error'
        );
        return;
      }

      const configAtClick = useConfigStore.getState().config;
      const brainId = side === 'A' ? configAtClick.brainA.id : configAtClick.brainB.id;
      const thoughtId = side === 'A' ? pair.thoughtA.id : pair.thoughtB.id;
      const thoughtName = side === 'A' ? pair.thoughtA.name : pair.thoughtB.name;
      const brainLabel = side === 'A' ? configAtClick.brainA.label : configAtClick.brainB.label;
      const status = side === 'A' ? 'deleted_a' : 'deleted_b';
      const isDemoAtClick = useUIStore.getState().isDemoActive;

      // Open confirmation modal; onConfirm executes the API delete flow
      setConfirmModal(
        true,
        'Confirm Deletion',
        `Are you sure you want to delete thought "${thoughtName}" from ${brainLabel}?`,
        async () => {
          try {
            const client = createTheBrainClientForMode({
              config: configAtClick,
              isDemoActive: isDemoAtClick,
            });
            await client.deleteThought(brainId, thoughtId);

            // Update local state (default: true)
            if (options?.updateLocalState !== false) {
              resolvePair(pair.id, status);
            }
            showNotification(
              'Thought Deleted',
              `Deleted "${thoughtName}" successfully.`,
              'success'
            );
            options?.onSuccess?.();
          } catch {
            showNotification(
              'Deletion Failed',
              'API failed to delete the requested thought.',
              'error'
            );
          } finally {
            // Always close confirmation modal
            setConfirmModal(false, '', '', () => {});
          }
        }
      );
    },
    [config, resolvePair, setConfirmModal]
  );

  return { deleteThought };
}
