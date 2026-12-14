'use client';

import { useEffect } from 'react';
import { FlaskConical, LoaderCircle, RefreshCw, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import type { DiscoveryMode } from '@/domain/discovery/discovery.js';
import { showNotification } from '@/lib/toast';
import { useScanController } from './ScanControllerContext.js';

const MODES: Array<{ value: DiscoveryMode; label: string }> = [
  { value: 'keyword', label: 'Keyword Search (Fast / Targeted)' },
  { value: 'bfs', label: 'Graph Traversal BFS (Deep Linked)' },
  { value: 'sweep', label: 'Character Sweep (Comprehensive A-Z)' },
  { value: 'batch', label: 'Batch Seed Matching (Brain A → Brain B)' },
];

export function ScanPanel() {
  const { isScanning, progress, progressMsg } = useScanStore();
  const { setConfigModalOpen } = useUIStore();
  const { config, availableBrains, loadBrains, setBrain, apiConnectionStatus, checkApiConnection } =
    useConfigStore();
  const brainA = config.brainA;
  const brainB = config.brainB;

  // Restored selection survives even when the brain is no longer in the
  // catalogue (e.g. deleted server-side, or demo exit with a failed refresh).
  // Render it as an option so the dropdown shows the live selection instead of
  // blanking. Derived UI only — no store writes.
  const orphanA = brainA.id && !availableBrains.some((b) => b.id === brainA.id) ? brainA : null;
  const orphanB = brainB.id && !availableBrains.some((b) => b.id === brainB.id) ? brainB : null;

  const {
    mode,
    setMode,
    query,
    setQuery,
    maxResults,
    setMaxResults,
    bfsDepth,
    setBfsDepth,
    sweepCharset,
    setSweepCharset,
    sweepDelay,
    setSweepDelay,
    sweepMaxResults,
    setSweepMaxResults,
    batchCharset,
    setBatchCharset,
    isDemoActive,
    isDemoStarting,
    toggleDemoMode,
    handleScan,
    handleCancel,
  } = useScanController();
  const { startApiPolling, stopApiPolling } = useConfigStore();

  // Health-check the configured API when config changes (on mount too).
  // Check is a no-op if config hasn't changed since the last successful test.
  useEffect(() => {
    void checkApiConnection();
  }, [config.baseUrl, config.apiKey, checkApiConnection]);

  // Start periodic API health checks on mount; stop on unmount.
  // Demo mode pauses/resumes polling internally via ScanControllerContext.
  useEffect(() => {
    startApiPolling();
    return () => stopApiPolling();
  }, [startApiPolling, stopApiPolling]);

  const handleBrainChange = (side: 'A' | 'B', value: string) => {
    const foundBrain = availableBrains.find((b) => b.id === value);
    if (foundBrain) {
      setBrain(side, { id: foundBrain.id, name: foundBrain.name });
    }
  };

  const handleFetchBrains = async () => {
    try {
      await loadBrains();
      showNotification('Brains Loaded', 'Brains fetched from the configured API.', 'success');
    } catch (err) {
      showNotification(
        'Fetch Brains Failed',
        err instanceof Error ? err.message : String(err),
        'error'
      );
    }
  };

  const isKeyword = mode === 'keyword';
  const isBFS = mode === 'bfs';
  const isSweep = mode === 'sweep';
  const isBatch = mode === 'batch';

  return (
    <aside className="z-10 flex w-80 shrink-0 flex-col border-r border-slate-800 bg-slate-900/50">
      <div className="border-b border-slate-800 bg-slate-900/80 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Target Brains
            </span>
            <span
              className={`h-2 w-2 rounded-full transition-colors ${isDemoActive || apiConnectionStatus === 'connected' ? 'bg-emerald-400' : apiConnectionStatus === 'testing' ? 'animate-status-pulse bg-amber-400' : 'bg-amber-500'}`}
              title={
                isDemoActive
                  ? 'Demo mode active'
                  : apiConnectionStatus === 'connected'
                    ? 'Connected to API'
                    : apiConnectionStatus === 'testing'
                      ? 'Checking API connection…'
                      : 'API Disconnected'
              }
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfigModalOpen(true)}
              className="text-xs"
            >
              Configure
            </Button>
            <Button
              size="icon"
              variant="outline"
              onClick={toggleDemoMode}
              disabled={isDemoStarting}
              className="h-9 w-9"
              aria-label={isDemoActive ? 'Disable Demo Mode' : 'Enable Demo Mode'}
              title={
                isDemoActive ? 'Demo Mode Active — Click to exit' : 'Enable Demo Mode (Dev/Test)'
              }
            >
              <FlaskConical
                className={`h-5 w-5 ${isDemoActive ? 'text-emerald-500' : 'text-slate-400'}`}
              />
            </Button>
          </div>
        </div>
        <div className="space-y-3 text-xs">
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold text-indigo-400 uppercase">
                Brain A (Left)
              </span>
              <button
                onClick={handleFetchBrains}
                className="flex items-center gap-1 text-[10px] font-medium text-indigo-400 transition hover:text-indigo-300"
                title="Fetch brains from API"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Fetch Brains</span>
              </button>
            </div>
            <select
              value={brainA.id}
              onChange={(e) => handleBrainChange('A', e.target.value)}
              className="w-full cursor-pointer rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select Brain A...</option>
              {orphanA && <option value={orphanA.id}>{orphanA.label || orphanA.id}</option>}
              {availableBrains.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <div className="text-[10px] text-slate-500">{brainA.label}</div>
          </div>
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold text-teal-400 uppercase">
                Brain B (Right)
              </span>
              <button
                onClick={handleFetchBrains}
                className="flex items-center gap-1 text-[10px] font-medium text-indigo-400 transition hover:text-indigo-300"
                title="Fetch brains from API"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Fetch Brains</span>
              </button>
            </div>
            <select
              value={brainB.id}
              onChange={(e) => handleBrainChange('B', e.target.value)}
              className="w-full cursor-pointer rounded-md border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 focus:border-teal-500 focus:outline-none"
            >
              <option value="">Select Brain B...</option>
              {orphanB && <option value={orphanB.id}>{orphanB.label || orphanB.id}</option>}
              {availableBrains.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <div className="text-[10px] text-slate-500">{brainB.label}</div>
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-slate-800 p-4 pt-3">
        <div>
          <label
            className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
            htmlFor="discovery-mode-select"
          >
            Discovery Strategy
          </label>
          <Select value={mode} onValueChange={(v) => setMode(v as DiscoveryMode)}>
            <SelectTrigger className="w-full cursor-pointer rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none">
              <SelectValue placeholder="Select strategy" />
            </SelectTrigger>
            <SelectContent className="border border-slate-800 bg-slate-950 text-slate-200">
              {MODES.map((m) => (
                <SelectItem
                  key={m.value}
                  value={m.value}
                  className="text-slate-200 hover:bg-slate-800 hover:text-white"
                >
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isKeyword && (
          <div className="strategy-cfg space-y-2">
            <label
              className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
              htmlFor="keyword-input"
            >
              Target Keyword
            </label>
            <input
              id="keyword-input"
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter keyword..."
            />
            <label
              className="mt-2 mb-1 block font-mono text-[10px] text-slate-400 uppercase"
              htmlFor="max-results-input"
            >
              Max Results
            </label>
            <input
              id="max-results-input"
              type="number"
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              value={maxResults}
              onChange={(e) => setMaxResults(parseInt(e.target.value) || 100)}
            />
          </div>
        )}

        {isBFS && (
          <div className="strategy-cfg space-y-2">
            <div className="flex items-center gap-2">
              <label
                className="mb-0 block font-mono text-[10px] text-slate-400 uppercase"
                htmlFor="bfs-depth-input"
              >
                Max Crawl Depth (1-5)
              </label>
              <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-400">
                {bfsDepth}
              </span>
            </div>
            <input
              id="bfs-depth-input"
              type="range"
              min="1"
              max="5"
              value={bfsDepth}
              onChange={(e) => setBfsDepth(parseInt(e.target.value) || 2)}
              className="w-full accent-indigo-500"
            />
          </div>
        )}

        {isSweep && (
          <div className="strategy-cfg space-y-2">
            <label
              className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
              htmlFor="sweep-charset-input"
            >
              Sweep Charset
            </label>
            <input
              id="sweep-charset-input"
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              value={sweepCharset}
              onChange={(e) => setSweepCharset(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
                  htmlFor="sweep-delay-input"
                >
                  Delay / Request (ms)
                </label>
                <input
                  id="sweep-delay-input"
                  type="number"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                  value={sweepDelay}
                  onChange={(e) => setSweepDelay(parseInt(e.target.value) || 0)}
                />
              </div>
              <div>
                <label
                  className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
                  htmlFor="sweep-max-results-input"
                >
                  Max / Request
                </label>
                <input
                  id="sweep-max-results-input"
                  type="number"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                  value={sweepMaxResults}
                  onChange={(e) => setSweepMaxResults(parseInt(e.target.value) || 100)}
                  min="1"
                />
              </div>
            </div>
          </div>
        )}

        {isBatch && (
          <div className="strategy-cfg space-y-2">
            <div>
              <label
                className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
                htmlFor="batch-match-mode-input"
              >
                Match Mode
              </label>
              <select
                id="batch-match-mode-input"
                className="w-full cursor-pointer rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="exact">Exact Name Match (Search + Filter)</option>
              </select>
            </div>
            <div>
              <label
                className="mb-1 block font-mono text-[10px] text-slate-400 uppercase"
                htmlFor="batch-charset-input"
              >
                Seed Harvest Charset (Brain A)
              </label>
              <input
                id="batch-charset-input"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                value={batchCharset}
                onChange={(e) => setBatchCharset(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <Button
            onClick={handleScan}
            disabled={isScanning}
            className="flex-1 bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {isScanning ? 'Scanning...' : 'Start Scan'}
          </Button>
          <Button
            onClick={handleCancel}
            disabled={!isScanning}
            variant="destructive-subtle"
            size="sm"
          >
            <Square className="h-3.5 w-3.5" />
            Cancel
          </Button>
        </div>
      </div>

      {isScanning && (
        <div className="border-t border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-slate-400">
              <LoaderCircle className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              <span id="scan-status-label">{progressMsg}</span>
            </span>
            <span id="scan-percentage" className="font-mono font-semibold text-indigo-400">
              {progress}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              id="scan-progress-bar"
              className="h-1.5 rounded-full bg-indigo-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p id="scan-detail-msg" className="mt-1 truncate font-mono text-[10px] text-slate-500">
            {progressMsg}
          </p>
        </div>
      )}
    </aside>
  );
}
