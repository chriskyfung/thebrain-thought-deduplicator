'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronRight, ChevronDown, GitMerge, Columns, Trash2, Forward } from 'lucide-react';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useDeleteThought } from './useDeleteThought';
import type { DuplicatePair } from '@/domain/comparison/index.js';
import type { Attachment } from '@/domain/thought/thought.js';

interface PairCardProps {
  pair: DuplicatePair;
  onCompare: (pairId: string) => void;
}

const getMatchBadge = (matchFlags: NonNullable<DuplicatePair['matchFlags']>) => {
  if (matchFlags.exact_all)
    return (
      <Badge
        variant="default"
        className="border border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
      >
        Exact Match (All)
      </Badge>
    );
  if (matchFlags.a_subset_of_b && matchFlags.b_subset_of_a)
    return (
      <Badge
        variant="secondary"
        className="border border-purple-500/20 bg-purple-500/10 text-purple-400"
      >
        A ≡ B Subset
      </Badge>
    );
  if (matchFlags.a_subset_of_b)
    return (
      <Badge
        variant="secondary"
        className="border border-purple-500/20 bg-purple-500/10 text-purple-400"
      >
        A ⊆ B Subset
      </Badge>
    );
  if (matchFlags.b_subset_of_a)
    return (
      <Badge
        variant="secondary"
        className="border border-indigo-500/20 bg-indigo-500/10 text-indigo-400"
      >
        B ⊆ A Subset
      </Badge>
    );
  if (matchFlags.same_label && matchFlags.same_note)
    return (
      <Badge className="border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
        Same Label & Notes
      </Badge>
    );
  if (matchFlags.same_label)
    return (
      <Badge className="border border-blue-500/20 bg-blue-500/10 text-blue-400">Same Label</Badge>
    );
  return <Badge variant="outline">Identical Name</Badge>;
};

export function PairCard({ pair, onCompare }: PairCardProps) {
  const { resolvePair, togglePairExpanded, expandedPairIds } = useScanStore();
  const { deleteThought } = useDeleteThought();
  const { setMergeModalOpen } = useUIStore();
  const expanded = expandedPairIds.includes(pair.id);

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    if ('key' in e && e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation();
    togglePairExpanded(pair.id);
  };

  return (
    <div className="glass-panel flex flex-col overflow-hidden rounded-xl border border-slate-800 transition hover:border-slate-700">
      <div className="flex shrink-0 items-center justify-between gap-4 bg-slate-900/60 p-4">
        <div
          className="flex min-w-0 cursor-pointer items-center gap-3"
          role="button"
          tabIndex={0}
          onClick={handleToggle}
          onKeyDown={handleToggle}
          aria-expanded={expanded}
          aria-label="Toggle details"
        >
          <span className="shrink-0 p-1 text-slate-400 hover:text-slate-200">
            {expanded ? (
              <ChevronDown className="h-4 w-4 transition-transform duration-200" />
            ) : (
              <ChevronRight className="h-4 w-4 transition-transform duration-200" />
            )}
          </span>
          <div className="truncate">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              {pair.name}
              {getMatchBadge(pair.matchFlags)}
              {pair.matchFlags.partial_data && (
                <Badge
                  variant="destructive"
                  className="border border-rose-500/20 bg-rose-500/10 text-rose-400"
                >
                  Partial data
                </Badge>
              )}
            </h4>
            <div className="mt-0.5 flex flex-col items-start gap-0.5 font-mono text-[11px] text-slate-400">
              <span>
                Brain A ID: <code className="text-indigo-400">{pair.thoughtA.id}</code>
              </span>
              <span>
                Brain B ID: <code className="text-teal-400">{pair.thoughtB.id}</code>
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            onClick={() => resolvePair(pair.id, 'skipped')}
            size="sm"
            variant="outline"
            className="px-2.5 py-1.5 text-xs"
          >
            <Forward className="h-3.5 w-3.5" /> Skip
          </Button>
          <Button
            onClick={() => deleteThought(pair, 'A')}
            size="sm"
            variant="destructive-subtle"
            className="px-2.5 py-1.5 text-xs"
          >
            <Trash2 className="h-3.5 w-3.5" /> Del Left (A)
          </Button>
          <Button
            onClick={() => deleteThought(pair, 'B')}
            size="sm"
            variant="destructive-subtle"
            className="px-2.5 py-1.5 text-xs"
          >
            <Trash2 className="h-3.5 w-3.5" /> Del Right (B)
          </Button>
          <Button
            onClick={() => {
              setMergeModalOpen(true, pair.id);
            }}
            size="sm"
            className="border border-indigo-500/30 bg-indigo-600/20 px-2.5 py-1.5 text-xs text-indigo-300 hover:bg-indigo-600/30"
          >
            <GitMerge className="h-3.5 w-3.5" /> Merge
          </Button>
          <Button
            onClick={() => onCompare(pair.id)}
            size="sm"
            className="bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-500"
          >
            <Columns className="h-3.5 w-3.5" /> Compare
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="grid grid-cols-2 gap-4 border-t border-slate-800/80 bg-slate-950/60 p-4 text-xs">
          <div className="space-y-1.5 rounded-lg border border-indigo-500/20 bg-slate-900/50 p-3">
            <span className="font-mono text-[10px] font-semibold text-indigo-400 uppercase">
              Brain A
            </span>
            <p>
              <strong className="text-slate-400">Label:</strong> {pair.thoughtA.label || 'None'}
            </p>
            <p>
              <strong className="text-slate-400">Note Snippet:</strong>{' '}
              {pair.thoughtA.note.slice(0, 100) || 'Empty'}
            </p>
            <p>
              <strong className="text-slate-400">Relations:</strong> {pair.thoughtA.parents.length}
              parents, {pair.thoughtA.children.length} children, {pair.thoughtA.jumps.length} jumps,
              {pair.thoughtA.siblings.length} siblings
            </p>
            <p>
              <strong className="text-slate-400">Attachments:</strong>{' '}
              {pair.thoughtA.attachments.length === 0 ? (
                'None'
              ) : (
                <ul className="m-0 list-none space-y-0.5 p-0">
                  {pair.thoughtA.attachments.map((att: Attachment) => (
                    <li key={att.id} className="text-slate-300">
                      {att.name}
                      {att.size ? ` (${att.size})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </p>
          </div>

          <div className="space-y-1.5 rounded-lg border border-teal-500/20 bg-slate-900/50 p-3">
            <span className="font-mono text-[10px] font-semibold text-teal-400 uppercase">
              Brain B
            </span>
            <p>
              <strong className="text-slate-400">Label:</strong> {pair.thoughtB.label || 'None'}
            </p>
            <p>
              <strong className="text-slate-400">Note Snippet:</strong>{' '}
              {pair.thoughtB.note.slice(0, 100) || 'Empty'}
            </p>
            <p>
              <strong className="text-slate-400">Relations:</strong> {pair.thoughtB.parents.length}
              parents, {pair.thoughtB.children.length} children, {pair.thoughtB.jumps.length} jumps,
              {pair.thoughtB.siblings.length} siblings
            </p>
            <p>
              <strong className="text-slate-400">Attachments:</strong>{' '}
              {pair.thoughtB.attachments.length === 0 ? (
                'None'
              ) : (
                <ul className="m-0 list-none space-y-0.5 p-0">
                  {pair.thoughtB.attachments.map((att: Attachment) => (
                    <li key={att.id} className="text-slate-300">
                      {att.name}
                      {att.size ? ` (${att.size})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
