'use client';

import type { Attachment } from '@/domain/thought/thought.js';
import * as React from 'react';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import { errorMessage } from '@/lib/errorMessage.js';
import { showNotification } from '@/lib/toast';
import { Columns, X, Trash2 } from 'lucide-react';
import type { NavigationQueue } from '@/data/api/thebrain/navigation/index.js';
import { Button } from '@/components/ui/button';
import { useDeleteThought } from '@/features/results/useDeleteThought';
import { Badge } from '@/components/ui/badge';

function renderRelations(
  parents: Array<{ name: string }>,
  children: Array<{ name: string }>,
  jumps: Array<{ name: string }>,
  siblings: Array<{ name: string }>
) {
  const renderItems = (title: string, items: Array<{ name: string }>, color: string) => {
    if (!items || items.length === 0) return '';
    return items.map((item, index) => (
      <div
        key={`${title}-${index}`}
        className="my-1 flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/80 p-1.5"
      >
        <span className="text-xs font-medium text-slate-200">{item.name}</span>
        <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${color}`}>{title}</span>
      </div>
    ));
  };

  const hasRelations =
    parents.length > 0 || children.length > 0 || jumps.length > 0 || siblings.length > 0;
  if (!hasRelations) {
    return (
      <p className="text-xs text-slate-500 italic">
        No related thoughts (parents, children, jumps, or siblings).
      </p>
    );
  }

  return (
    <div className="space-y-1.5 text-xs">
      {renderItems(
        'Parent',
        parents,
        'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
      )}
      {renderItems('Child', children, 'bg-teal-500/20 text-teal-300 border border-teal-500/30')}
      {renderItems('Jump', jumps, 'bg-purple-500/20 text-purple-300 border border-purple-500/30')}
      {renderItems(
        'Sibling',
        siblings,
        'bg-amber-500/20 text-amber-300 border border-amber-500/30'
      )}
    </div>
  );
}

function renderAttachments(attachments: Attachment[]) {
  if (!attachments || attachments.length === 0) {
    return <p className="text-slate-500 italic">No attached files.</p>;
  }
  return (
    <div className="space-y-1 text-xs">
      {attachments.map((att, index) => (
        <div
          key={`att-${index}`}
          className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/80 p-1.5"
        >
          <span className="flex items-center gap-1.5 truncate font-mono text-slate-300">
            {att.name}
          </span>
          <span className="font-mono text-[10px] text-slate-500">{att.size || 'Size N/A'}</span>
        </div>
      ))}
    </div>
  );
}

function notifyNavigationError(message: string) {
  showNotification('Navigation Error', `Could not activate thought: ${message}`, 'error');
}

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

  // Whether the TheBrain Local API /app/state endpoint is reachable. Open &
  // Activate is disabled while probing and whenever the endpoint is unreachable
  // (network down, wrong API key, or Cloud API which does not expose /app/*).
  const [probeStatus, setProbeStatus] = React.useState<'checking' | 'available' | 'unavailable'>(
    'checking'
  );
  // Which side's navigation is in flight; both buttons disable while pending.
  const [pendingSide, setPendingSide] = React.useState<'A' | 'B' | null>(null);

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

  const handleOpenThought = async (side: 'A' | 'B') => {
    if (!pair || !navQueue) return;
    // Navigate with the brain ids captured at scan time, not live config, so
    // reconfiguring brains after a scan cannot send a thought to the wrong brain.
    const { brainId, thoughtId } =
      side === 'A'
        ? { brainId: pair.brainAId, thoughtId: pair.thoughtA.id }
        : { brainId: pair.brainBId, thoughtId: pair.thoughtB.id };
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
      const restored =
        result.foregroundRestored === true
          ? ' — you are back on your original tab'
          : result.foregroundRestored === false
            ? ' — your previous tab could not be restored'
            : '';
      switch (result.action) {
        case 'already-active':
          showNotification(
            'Already Active',
            `${pair.name} is already focused in ${sideLabel}.`,
            'info'
          );
          break;
        case 'focused':
          showNotification(
            'Thought Focused',
            `${pair.name} is already active in ${sideLabel}; switch to that tab to view it.${restored}`,
            'info'
          );
          break;
        case 'activated':
          showNotification(
            'Thought Activated',
            `Navigated to ${pair.name} in ${sideLabel}.${restored}`,
            'success'
          );
          break;
        case 'opened':
          showNotification(
            'Brain Opened',
            `${pair.name} opened in ${sideLabel} and activated.${restored}`,
            'success'
          );
          break;
        default:
          showNotification(
            'Thought Activated',
            `Navigated to ${pair.name} in ${sideLabel}.`,
            'success'
          );
      }
    } catch (err) {
      notifyNavigationError(errorMessage(err));
    } finally {
      setPendingSide(null);
    }
  };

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
          <div className="flex flex-col space-y-4 rounded-xl border border-indigo-500/30 bg-slate-900/80 p-5 text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="block font-mono text-[10px] tracking-wider text-indigo-400 uppercase">
                  Brain A
                </span>
                <h3 className="text-sm font-semibold text-slate-200">{config.brainA.label}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleOpenThought('A')}
                  disabled={navDisabled}
                  aria-busy={pendingSide === 'A'}
                  className="flex items-center gap-1.5 rounded border border-indigo-500/30 bg-indigo-600/20 px-2.5 py-1 text-xs text-indigo-300 transition hover:bg-indigo-600/30 disabled:cursor-not-allowed disabled:opacity-50"
                  title="Open Brain & Activate Thought in TheBrain App"
                >
                  {pendingSide === 'A' ? 'Opening…' : 'Open & Activate'}
                </button>
                <Button
                  onClick={() => deleteThought(pair, 'A', { onSuccess: onClose })}
                  variant="destructive-subtle"
                  size="sm"
                  className="h-auto px-2.5 py-1 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete This
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-3">
              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Thought ID
                </span>
                <p className="font-mono text-xs text-slate-300 select-all">{pair.thoughtA.id}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                    Name
                  </span>
                  <p className="text-xs font-medium text-slate-200">{pair.thoughtA.name}</p>
                </div>
                <div>
                  <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                    Label
                  </span>
                  <p className="text-xs text-slate-300">{pair.thoughtA.label || 'None'}</p>
                </div>
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Note Content
                </span>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs whitespace-pre-wrap text-slate-300">
                  {pair.thoughtA.note || 'No note content.'}
                </div>
                {pair.availability?.thoughtA?.note === false && (
                  <span className="mt-1.5 inline-block font-mono text-xs text-rose-400">
                    Note unavailable (fetch failed)
                  </span>
                )}
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Links & Related Thoughts
                </span>
                {renderRelations(
                  pair.thoughtA.parents.map((n) => ({ name: n })),
                  pair.thoughtA.children.map((n) => ({ name: n })),
                  pair.thoughtA.jumps.map((n) => ({ name: n })),
                  pair.thoughtA.siblings.map((n) => ({ name: n }))
                )}
                {pair.availability?.thoughtA?.graph === false && (
                  <span className="mt-1.5 inline-block font-mono text-xs text-rose-400">
                    Graph unavailable (fetch failed)
                  </span>
                )}
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Attachments
                </span>
                {renderAttachments(pair.thoughtA.attachments)}
              </div>
            </div>
          </div>

          <div className="flex flex-col space-y-4 rounded-xl border border-teal-500/30 bg-slate-900/80 p-5 text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="block font-mono text-[10px] tracking-wider text-teal-400 uppercase">
                  Brain B
                </span>
                <h3 className="text-sm font-semibold text-slate-200">{config.brainB.label}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleOpenThought('B')}
                  disabled={navDisabled}
                  aria-busy={pendingSide === 'B'}
                  className="flex items-center gap-1.5 rounded border border-teal-500/30 bg-teal-600/20 px-2.5 py-1 text-xs text-teal-300 transition hover:bg-teal-600/30 disabled:cursor-not-allowed disabled:opacity-50"
                  title="Open Brain & Activate Thought in TheBrain App"
                >
                  {pendingSide === 'B' ? 'Opening…' : 'Open & Activate'}
                </button>
                <Button
                  onClick={() => deleteThought(pair, 'B', { onSuccess: onClose })}
                  variant="destructive-subtle"
                  size="sm"
                  className="h-auto px-2.5 py-1 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete This
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-3">
              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Thought ID
                </span>
                <p className="font-mono text-xs text-slate-300 select-all">{pair.thoughtB.id}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                    Name
                  </span>
                  <p className="text-xs font-medium text-slate-200">{pair.thoughtB.name}</p>
                </div>
                <div>
                  <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                    Label
                  </span>
                  <p className="text-xs text-slate-300">{pair.thoughtB.label || 'None'}</p>
                </div>
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Note Content
                </span>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs whitespace-pre-wrap text-slate-300">
                  {pair.thoughtB.note || 'No note content.'}
                </div>
                {pair.availability?.thoughtB?.note === false && (
                  <span className="mt-1.5 inline-block font-mono text-xs text-rose-400">
                    Note unavailable (fetch failed)
                  </span>
                )}
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Links & Related Thoughts
                </span>
                {renderRelations(
                  pair.thoughtB.parents.map((n) => ({ name: n })),
                  pair.thoughtB.children.map((n) => ({ name: n })),
                  pair.thoughtB.jumps.map((n) => ({ name: n })),
                  pair.thoughtB.siblings.map((n) => ({ name: n }))
                )}
                {pair.availability?.thoughtB?.graph === false && (
                  <span className="mt-1.5 inline-block font-mono text-xs text-rose-400">
                    Graph unavailable (fetch failed)
                  </span>
                )}
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
                  Attachments
                </span>
                {renderAttachments(pair.thoughtB.attachments)}
              </div>
            </div>
          </div>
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
