'use client';

import { useEffect, useRef } from 'react';
import { FlaskConical, LoaderCircle, Square } from 'lucide-react';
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
import { BrainSelector } from './BrainSelector.js';
import { cn } from '@/lib/utils';

// Shared field styling so every input/select/label uses one source of truth.
// Kept private: these constants are only consumed within this file.
const FIELD_LABEL_CLASS = 'mb-1 block font-mono text-[10px] text-slate-400 uppercase';
const FIELD_INPUT_CLASS =
  'w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none';
const FIELD_SELECT_CLASS =
  'w-full cursor-pointer rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none';

const MODES: Array<{ value: DiscoveryMode; label: string }> = [
  { value: 'keyword', label: 'Keyword Search (Fast / Targeted)' },
  { value: 'bfs', label: 'Graph Traversal BFS (Deep Linked)' },
  { value: 'sweep', label: 'Character Sweep (Comprehensive A-Z)' },
  { value: 'batch', label: 'Batch Seed Matching (Brain A → Brain B)' },
];

export function ScanPanel() {
  const { isScanning, progress, progressMsg } = useScanStore();
  const {
    mobileSidebarOpen,
    setMobileSidebarOpen,
    configModalOpen,
    compareModalOpen,
    mergeModalOpen,
    confirmModalOpen,
    setConfigModalOpen,
  } = useUIStore();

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

  const toggleRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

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

  // Close the drawer and return focus to the shell toggle when a scan starts
  // (mobile-only behaviour; the pinned desktop sidebar is unaffected).
  const handleStartScan = () => {
    handleScan();
    setMobileSidebarOpen(false);
    const toggle = document.getElementById('scan-panel-toggle');
    if (toggle) {
      toggle.focus();
    }
  };

  // Open: focus the panel; close: return focus to the toggle.
  useEffect(() => {
    if (!mobileSidebarOpen) return;
    panelRef.current?.focus({ preventScroll: true });
    const toggle = document.getElementById('scan-panel-toggle');
    if (toggle) toggleRef.current = toggle;

    return () => {
      // Runs on every close; refocus the shell toggle so keyboard users
      // aren't stranded after the drawer disappears.
      const toggle = toggleRef.current ?? document.getElementById('scan-panel-toggle');
      if (toggle && document.body.contains(toggle)) {
        toggle.focus({ preventScroll: true });
      }
    };
  }, [mobileSidebarOpen]);

  // Keyboard handling while the drawer is open. Escape always closes the
  // drawer; focus trapping is only applied at mobile widths.
  useEffect(() => {
    if (!mobileSidebarOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      // Radix's DismissableLayer handles Escape in capture phase and calls
      // preventDefault() when it dismisses its own layer (e.g. the strategy
      // Select dropdown). Only close the drawer if nothing consumed the key.
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        // Yield to any open modal: Escape there closes the modal, not the drawer.
        if (configModalOpen || compareModalOpen || mergeModalOpen || confirmModalOpen) return;
        e.preventDefault();
        setMobileSidebarOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;

      // Yield to any open modal: Tab there should not be trapped behind it.
      if (configModalOpen || compareModalOpen || mergeModalOpen || confirmModalOpen) return;

      // Focus trapping: only at mobile widths. At lg+ the panel is a normal
      // pinned landmark and needs no trapping. (1024 = lg breakpoint)
      if (window.innerWidth >= 1024) return;

      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables?.length) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;

      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          document.activeElement === panelRef.current ||
          !panelRef.current?.contains(document.activeElement as Node)
        ) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (
        document.activeElement === last ||
        !panelRef.current?.contains(document.activeElement as Node)
      ) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [
    mobileSidebarOpen,
    setMobileSidebarOpen,
    configModalOpen,
    compareModalOpen,
    mergeModalOpen,
    confirmModalOpen,
  ]);

  const closeDrawer = () => setMobileSidebarOpen(false);

  return (
    <>
      {mobileSidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-16 bottom-0 z-30 bg-slate-950/60 backdrop-blur-sm lg:hidden"
          onClick={closeDrawer}
        />
      )}
      <aside
        ref={panelRef}
        id="scan-panel"
        tabIndex={-1}
        aria-label="Scan settings"
        className={cn(
          'flex flex-col overflow-hidden border-r border-slate-800 bg-slate-900 shadow-2xl outline-none',
          'invisible fixed top-16 bottom-0 left-0 z-40 w-[min(85vw,20rem)] -translate-x-full transition-[transform,visibility] duration-300 ease-in-out motion-reduce:transition-none',
          mobileSidebarOpen ? 'visible translate-x-0' : '',
          'lg:visible lg:static lg:top-auto lg:bottom-0 lg:left-auto lg:w-80 lg:shrink-0 lg:translate-x-0 lg:bg-slate-900/50 lg:shadow-none'
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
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
                    isDemoActive
                      ? 'Demo Mode Active — Click to exit'
                      : 'Enable Demo Mode (Dev/Test)'
                  }
                >
                  <FlaskConical
                    className={`h-5 w-5 ${isDemoActive ? 'text-emerald-500' : 'text-slate-400'}`}
                  />
                </Button>
              </div>
            </div>
            <div className="space-y-3 text-xs">
              <BrainSelector
                side="A"
                brain={brainA}
                orphan={orphanA}
                availableBrains={availableBrains}
                onChange={(value) => handleBrainChange('A', value)}
                onFetch={handleFetchBrains}
              />
              <BrainSelector
                side="B"
                brain={brainB}
                orphan={orphanB}
                availableBrains={availableBrains}
                onChange={(value) => handleBrainChange('B', value)}
                onFetch={handleFetchBrains}
              />
            </div>
          </div>
          <div className="mt-3 space-y-2 border-t border-slate-800 p-4 pt-3">
            <div>
              <label className={FIELD_LABEL_CLASS} htmlFor="discovery-mode-select">
                Discovery Strategy
              </label>
              <Select value={mode} onValueChange={(v) => setMode(v as DiscoveryMode)}>
                <SelectTrigger className={FIELD_SELECT_CLASS}>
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
                <label className={FIELD_LABEL_CLASS} htmlFor="keyword-input">
                  Target Keyword
                </label>
                <input
                  id="keyword-input"
                  className={FIELD_INPUT_CLASS}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter keyword..."
                />
                <label className={`mt-2 ${FIELD_LABEL_CLASS}`} htmlFor="max-results-input">
                  Max Results
                </label>
                <input
                  id="max-results-input"
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
                <label className={FIELD_LABEL_CLASS} htmlFor="sweep-charset-input">
                  Sweep Charset
                </label>
                <input
                  id="sweep-charset-input"
                  className={FIELD_INPUT_CLASS}
                  value={sweepCharset}
                  onChange={(e) => setSweepCharset(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={FIELD_LABEL_CLASS} htmlFor="sweep-delay-input">
                      Delay / Request (ms)
                    </label>
                    <input
                      id="sweep-delay-input"
                      type="number"
                      className={FIELD_INPUT_CLASS}
                      value={sweepDelay}
                      onChange={(e) => setSweepDelay(parseInt(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <label className={FIELD_LABEL_CLASS} htmlFor="sweep-max-results-input">
                      Max / Request
                    </label>
                    <input
                      id="sweep-max-results-input"
                      type="number"
                      className={FIELD_INPUT_CLASS}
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
                  <label className={FIELD_LABEL_CLASS} htmlFor="batch-match-mode-input">
                    Match Mode
                  </label>
                  <select id="batch-match-mode-input" className={FIELD_SELECT_CLASS}>
                    <option value="exact">Exact Name Match (Search + Filter)</option>
                  </select>
                </div>
                <div>
                  <label className={FIELD_LABEL_CLASS} htmlFor="batch-charset-input">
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
        </div>

        <div className="shrink-0 border-t border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <Button
              onClick={handleStartScan}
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
          <div className="shrink-0 border-t border-slate-800 bg-slate-900/80 p-4">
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
    </>
  );
}
