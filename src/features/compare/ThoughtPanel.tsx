'use client';

import type { DuplicatePair, ThoughtAvailability } from '@/domain/comparison/pair.js';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { OpenActivateButton } from './OpenActivateButton';
import { ThoughtAttachments } from './ThoughtAttachments';
import { ThoughtRelations } from './ThoughtRelations';

type ThoughtPanelSide = 'A' | 'B';

interface ThoughtPanelProps {
  side: ThoughtPanelSide;
  brainLabel: string;
  thought: DuplicatePair['thoughtA'];
  availability?: ThoughtAvailability;
  navDisabled: boolean;
  pending: boolean;
  onOpen: () => void;
  onDelete: () => void;
}

/** One side of the comparison: brain header, Open & Activate trigger, and the
 *  thought's detail (ID, name/label, note, relations, attachments). Both sides
 *  share this markup; only the accent color, label, and data differ. */
export function ThoughtPanel({
  side,
  brainLabel,
  thought,
  availability,
  navDisabled,
  pending,
  onOpen,
  onDelete,
}: ThoughtPanelProps) {
  // Static, complete Tailwind tokens so the scanner emits each accent color's
  // panel border and label text classes. Dynamic interpolation
  // (e.g. `border-${accent}-500/30`) is invisible to Tailwind's extractor.
  const PANEL_CLASSES: Record<ThoughtPanelSide, string> = {
    A: 'flex flex-col space-y-4 rounded-xl border border-indigo-500/30 bg-slate-900/80 p-5 text-left',
    B: 'flex flex-col space-y-4 rounded-xl border border-teal-500/30 bg-slate-900/80 p-5 text-left',
  };
  const LABEL_CLASSES: Record<ThoughtPanelSide, string> = {
    A: 'block font-mono text-[10px] tracking-wider text-indigo-400 uppercase',
    B: 'block font-mono text-[10px] tracking-wider text-teal-400 uppercase',
  };
  const SIDE_COLOR: Record<ThoughtPanelSide, 'indigo' | 'teal'> = {
    A: 'indigo',
    B: 'teal',
  };

  return (
    <div className={PANEL_CLASSES[side]}>
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <span className={LABEL_CLASSES[side]}>Brain {side}</span>
          <h3 className="text-sm font-semibold text-slate-200">{brainLabel}</h3>
        </div>
        <div className="flex items-center gap-2">
          <OpenActivateButton
            color={SIDE_COLOR[side]}
            disabled={navDisabled}
            pending={pending}
            onClick={onOpen}
          />
          <Button
            onClick={onDelete}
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
          <p className="font-mono text-xs text-slate-300 select-all">{thought.id}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">Name</span>
            <p className="text-xs font-medium text-slate-200">{thought.name}</p>
          </div>
          <div>
            <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">Label</span>
            <p className="text-xs text-slate-300">{thought.label || 'None'}</p>
          </div>
        </div>

        <div>
          <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
            Note Content
          </span>
          <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs whitespace-pre-wrap text-slate-300">
            {thought.note || 'No note content.'}
          </div>
          {availability?.note === false && (
            <span className="mt-1.5 inline-block font-mono text-xs text-rose-400">
              Note unavailable (fetch failed)
            </span>
          )}
        </div>

        <div>
          <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
            Links & Related Thoughts
          </span>
          <ThoughtRelations
            parents={thought.parents.map((n) => ({ name: n }))}
            children={thought.children.map((n) => ({ name: n }))}
            jumps={thought.jumps.map((n) => ({ name: n }))}
            siblings={thought.siblings.map((n) => ({ name: n }))}
          />
          {availability?.graph === false && (
            <span className="mt-1.5 inline-block font-mono text-xs text-rose-400">
              Graph unavailable (fetch failed)
            </span>
          )}
        </div>

        <div>
          <span className="mb-1 block font-mono text-[10px] text-slate-500 uppercase">
            Attachments
          </span>
          <ThoughtAttachments attachments={thought.attachments} />
        </div>
      </div>
    </div>
  );
}
