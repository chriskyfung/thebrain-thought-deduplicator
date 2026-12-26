'use client';

import { RefreshCw } from 'lucide-react';

interface BrainSelectorProps {
  side: 'A' | 'B';
  brain: { id: string; label: string };
  orphan: { id: string; label?: string } | null;
  availableBrains: Array<{ id: string; name: string }>;
  onChange: (value: string) => void;
  onFetch: () => void;
}

const SIDE_LABEL: Record<'A' | 'B', string> = {
  A: 'Brain A (Left)',
  B: 'Brain B (Right)',
};

const SIDE_PLACEHOLDER: Record<'A' | 'B', string> = {
  A: 'Select Brain A...',
  B: 'Select Brain B...',
};

const LABEL_COLOR: Record<'A' | 'B', string> = {
  A: 'text-indigo-400',
  B: 'text-teal-400',
};

const FOCUS_BORDER: Record<'A' | 'B', string> = {
  A: 'focus:border-indigo-500',
  B: 'focus:border-teal-500',
};

export function BrainSelector({
  side,
  brain,
  orphan,
  availableBrains,
  onChange,
  onFetch,
}: BrainSelectorProps) {
  const labelColor = LABEL_COLOR[side];
  const focusBorder = FOCUS_BORDER[side];

  return (
    <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
      <div className="flex items-center justify-between">
        <span className={`font-mono text-[10px] font-semibold uppercase ${labelColor}`}>
          {SIDE_LABEL[side]}
        </span>
        <button
          onClick={onFetch}
          className="flex items-center gap-1 text-[10px] font-medium text-indigo-400 transition hover:text-indigo-300"
          title="Fetch brains from API"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Fetch Brains</span>
        </button>
      </div>
      <select
        value={brain.id}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full cursor-pointer rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 ${focusBorder} focus:outline-none`}
      >
        <option value="">{SIDE_PLACEHOLDER[side]}</option>
        {orphan && <option value={orphan.id}>{orphan.label || orphan.id}</option>}
        {availableBrains.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <div className="text-[10px] text-slate-500">{brain.label}</div>
    </div>
  );
}
