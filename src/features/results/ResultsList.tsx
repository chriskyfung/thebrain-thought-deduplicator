'use client';

import { Layers } from 'lucide-react';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useScanController } from '@/features/scan/ScanControllerContext';
import { PairCard } from './PairCard';
import { Button } from '@/components/ui/button';
import type { DuplicatePair, MatchCriteria } from '@/domain/comparison/index.js';

export function ResultsList() {
  const {
    filteredPairs,
    rawPairs,
    criteria,
    setCriteria,
    searchQuery,
    setSearchQuery,
    stats,
    expandAllPairs,
    collapseAllPairs,
  } = useScanStore();
  const { setCompareModalOpen, setConfigModalOpen } = useUIStore();
  const { startDemoMode, isDemoStarting, isScanning } = useScanController();

  const criteriaOptions: Array<{ value: MatchCriteria; label: string }> = [
    { value: 'identical_name', label: 'Identical Name' },
    { value: 'same_label', label: 'Same Label' },
    { value: 'same_note', label: 'Same Note' },
    { value: 'same_graph', label: 'Same Graph' },
    { value: 'exact_all', label: 'Exact Match (All)' },
    { value: 'subset_match', label: 'Subset Match' },
  ];

  const handleCompare = (pairId: string) => {
    setCompareModalOpen(true, pairId);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-12 items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6">
        <div className="flex items-center gap-4">
          <label
            className="font-mono text-[10px] text-slate-400 uppercase"
            htmlFor="filter-criteria-select"
          >
            Filter Criteria
          </label>
          <select
            id="filter-criteria-select"
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            value={criteria}
            onChange={(e) => setCriteria(e.target.value as MatchCriteria)}
          >
            {criteriaOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <input
            className="ml-4 w-48 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            placeholder="Search pairs..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-0.5">
            <span className="text-[10px] text-slate-400">Analyzed:</span>
            <span className="font-mono text-[10px] font-semibold text-slate-200">
              {stats.totalAnalyzed}
            </span>
          </div>
          <div className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-0.5">
            <span className="text-[10px] text-slate-400">Dupes:</span>
            <span className="font-mono text-[10px] font-semibold text-amber-400">
              {stats.dupesFound}
            </span>
          </div>
          <div className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-0.5">
            <span className="text-[10px] text-slate-400">Resolved:</span>
            <span className="font-mono text-[10px] font-semibold text-emerald-400">
              {stats.resolved}
            </span>
          </div>
          <div className="mx-1 h-4 w-px bg-slate-800" />
          <div className="flex items-center gap-1">
            <button
              onClick={expandAllPairs}
              className="text-[10px] text-slate-400 underline underline-offset-4 hover:text-slate-200"
            >
              Expand All
            </button>
            <span className="text-slate-600">|</span>
            <button
              onClick={collapseAllPairs}
              className="text-[10px] text-slate-400 underline underline-offset-4 hover:text-slate-200"
            >
              Collapse All
            </button>
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            {filteredPairs.length} visible
          </span>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {filteredPairs.length === 0 ? (
          rawPairs.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-slate-500">
              <div className="mb-3 rounded bg-slate-800/50 p-2 text-slate-400">
                <Layers size={24} />
              </div>
              <h2 className="mb-1 text-sm font-semibold text-slate-200">No Duplicates Loaded</h2>
              <p className="mb-6 max-w-xs text-center text-xs text-slate-400">
                Run a scan to surface duplicate thought pairs across your two brains. Use the demo
                dataset to try it out, or configure your local TheBrain API to scan real data.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  onClick={startDemoMode}
                  disabled={isDemoStarting || isScanning}
                  className="rounded-lg border border-indigo-500/30 bg-indigo-600/20 px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:bg-indigo-600/30 disabled:opacity-50"
                >
                  Load Demo Dataset
                </Button>
                <Button
                  onClick={() => setConfigModalOpen(true)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Configure Local API
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-slate-500">
              <p className="text-xs">No duplicate pairs match the current filters.</p>
            </div>
          )
        ) : (
          <div className="space-y-2">
            {filteredPairs.map((pair: DuplicatePair) => (
              <PairCard key={pair.id} pair={pair} onCompare={handleCompare} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
