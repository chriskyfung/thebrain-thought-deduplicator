'use client';

import * as React from 'react';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import type { NavigationQueue } from '@/data/api/thebrain/navigation/index.js';
import { Columns, X, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDeleteThought } from '@/features/results/useDeleteThought';
import { Badge } from '@/components/ui/badge';
import { ThoughtPanel } from './ThoughtPanel';
import { useComparisonNavigation } from './useComparisonNavigation';

export function ComparisonModal({
  open,
  onClose,
  navQueue,
}: {
  open: boolean;
  onClose: () => void;
  navQueue?: NavigationQueue;
}) {
  const { rawPairs, resolvePair } = useScanStore();
  const { activePairId, setCompareModalOpen, setMergeModalOpen } = useUIStore();
  const { config } = useConfigStore();
  const { deleteThought } = useDeleteThought();

  const pair = React.useMemo(
    () => rawPairs.find((p) => p.id === activePairId),
    [rawPairs, activePairId]
  );

  const { probeStatus, pendingSide, navDisabled, runProbe, setProbeStatus, openThought } =
    useComparisonNavigation({ pair, navQueue });

  // Slice A: wire Merge Preview button to open MergeModal (legacy parity)
  // Keep compare open so merge stacks on top; set mergePairId explicitly.
  const handleMergePreview = () => {
    if (!pair) return;
    setMergeModalOpen(true, pair.id);
  };

  if (!open || !pair) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:p-6">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="comparison-modal-title"
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/90 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/20 text-indigo-400">
              <Columns className="h-4 w-4" />
            </div>
            <div>
              <h2
                className="flex items-center gap-2 text-base font-semibold text-slate-100"
                id="comparison-modal-title"
              >
                Thought Name Comparison
              </h2>
              <span className="inline-block rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-400">
                Matches: Name + Label
              </span>
              {pair.matchFlags.partial_data && (
                <Badge
                  variant="destructive"
                  className="border border-rose-500/20 bg-rose-500/10 text-rose-400"
                >
                  Partial data
                </Badge>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-400 transition hover:bg-slate-700 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950 px-6 py-2.5 text-xs">
          <span className="text-slate-400">Resolution Actions:</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                resolvePair(pair.id, 'skipped');
                setCompareModalOpen(false, null);
              }}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              Skip
            </button>
            <Button
              onClick={() => deleteThought(pair, 'A', { onSuccess: onClose })}
              variant="destructive-subtle"
              size="sm"
              className="h-auto px-3 py-1.5 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Left (A)
            </Button>
            <Button
              onClick={() => deleteThought(pair, 'B', { onSuccess: onClose })}
              variant="destructive-subtle"
              size="sm"
              className="h-auto px-3 py-1.5 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Right (B)
            </Button>
            <button
              onClick={handleMergePreview}
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              Merge Preview
            </button>
          </div>
        </div>

        {probeStatus === 'unavailable' && (
          <div className="mb-4 flex items-center gap-2 rounded-md border border-rose-500/30 bg-rose-900/40 px-3 py-2 text-xs text-rose-300">
            <span>Open &amp; Activate unavailable</span>
            <span>— needs the TheBrain Local API (`/app/state` unreachable).</span>
            <button
              onClick={() => void runProbe().then(setProbeStatus)}
              className="underline underline-offset-4 hover:text-rose-200"
            >
              Retry
            </button>
          </div>
        )}

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto bg-slate-950/50 p-6 md:grid-cols-2">
          <ThoughtPanel
            side="A"
            brainLabel={config.brainA.label}
            thought={pair.thoughtA}
            availability={pair.availability?.thoughtA}
            navDisabled={navDisabled}
            pending={pendingSide === 'A'}
            onOpen={() => openThought('A')}
            onDelete={() => deleteThought(pair, 'A', { onSuccess: onClose })}
          />

          <ThoughtPanel
            side="B"
            brainLabel={config.brainB.label}
            thought={pair.thoughtB}
            availability={pair.availability?.thoughtB}
            navDisabled={navDisabled}
            pending={pendingSide === 'B'}
            onOpen={() => openThought('B')}
            onDelete={() => deleteThought(pair, 'B', { onSuccess: onClose })}
          />
        </div>

        <div className="flex shrink-0 items-center justify-between border-t border-slate-800 bg-slate-900 p-4 text-xs">
          <span className="text-slate-500">
            Use merge preview to transfer links & notes before deleting duplicates.
          </span>
          <button
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-4 py-2 text-slate-200 transition hover:bg-slate-700"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );
}
