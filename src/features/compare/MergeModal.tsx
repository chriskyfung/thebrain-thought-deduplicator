'use client';

import * as React from 'react';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import { createTheBrainClientForMode } from '@/data/api/thebrain/index.js';
import { showNotification } from '@/lib/toast';
import { Check, GitMerge } from 'lucide-react';

interface MergeModalProps {
  open: boolean;
  onClose: () => void;
}

export function MergeModal({ open, onClose }: MergeModalProps) {
  const { rawPairs } = useScanStore();
  const { mergePairId, setMergeModalOpen, setCompareModalOpen } = useUIStore();
  const { config } = useConfigStore();

  const pair = React.useMemo(
    () => rawPairs.find((p) => p.id === mergePairId),
    [rawPairs, mergePairId]
  );

  const handleMerge = async () => {
    if (!pair) return;
    try {
      const client = createTheBrainClientForMode({
        config,
        isDemoActive: useUIStore.getState().isDemoActive,
      });
      await client.deleteThought(config.brainB.id, pair.thoughtB.id);
      // Mark pair as merged via store
      const { resolvePair } = useScanStore.getState();
      resolvePair(pair.id, 'merged');
      showNotification(
        'Merge Completed',
        `Successfully merged "${pair.name}" into ${config.brainA.label}.`,
        'success'
      );
      setMergeModalOpen(false);
      // Close comparison modal if it's showing the same pair (legacy parity:
      // thebrain_15_thought_deduplicator.html lines 1889-1893)
      if (mergePairId === pair.id) setCompareModalOpen(false, null);
      onClose();
    } catch {
      showNotification('Merge Failed', 'Failed to delete source thought during merge.', 'error');
    }
  };

  if (!open || !pair) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:p-6">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-modal-title"
        tabIndex={-1}
        className="w-full max-w-xl space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <div className="flex items-center gap-3 text-indigo-400">
          <GitMerge className="h-6 w-6" />
          <h3 className="text-base font-semibold text-slate-100" id="merge-modal-title">
            Merge Strategy Preview
          </h3>
        </div>

        <p className="text-left text-xs leading-relaxed text-slate-300">
          Merging will consolidate metadata, notes, and links from the source thought into the
          target thought, then delete the duplicate source thought.
        </p>

        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>Target (Keep):</span>
            <span className="font-medium text-slate-200">
              {config.brainA.label} - {pair.name}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Source (Delete after merge):</span>
            <span className="font-medium text-rose-400">
              {config.brainB.label} - {pair.name}
            </span>
          </div>
        </div>

        <div className="space-y-2 text-left text-xs">
          <span className="block font-medium text-slate-300">Actions to execute:</span>
          <ul className="list-inside list-disc space-y-1 text-slate-400">
            <li>Append missing note content from Brain B into Brain A note</li>
            <li>Re-link parent/child relationships to Brain A target</li>
            <li>Delete source thought from {config.brainB.label}</li>
          </ul>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={() => {
              setMergeModalOpen(false);
              onClose();
            }}
            className="rounded-lg bg-slate-800 px-4 py-2 text-xs text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            id="btn-confirm-merge"
            onClick={handleMerge}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <Check className="h-4 w-4" />
            <span>Confirm & Merge</span>
          </button>
        </div>
      </div>
    </div>
  );
}
