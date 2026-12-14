'use client';

import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import type { DiscoveryMode } from '@/domain/discovery/discovery.js';
import { STRATEGY_REGISTRY } from '@/domain/discovery/registry.js';
import { compare } from '@/domain/comparison/comparison.js';
import { normalizeGraph } from '@/domain/thought/normalize.js';
import type { DuplicatePair } from '@/domain/comparison/pair.js';
import type { ThoughtId } from '@/domain/thought/thought.js';
import { createTheBrainClient } from '@/data/api/thebrain/client.js';
import { inspectPair, computeAvailability, type DetailFailure } from './inspectPair.js';
import { showNotification } from '@/lib/toast';
import { startDemoWorker, stopDemoWorker } from '@/data/mocks/demoWorker.js';
import { useConfigStore } from '@/state/configStore';
import { useScanStore } from '@/state/scanStore';

const DEMO_BRAIN_A = { id: 'brain-alpha-001', name: 'Main Knowledge Base' };
const DEMO_BRAIN_B = { id: 'brain-beta-002', name: 'Project Archives' };

interface ScanControllerValue {
  mode: DiscoveryMode;
  setMode: (v: DiscoveryMode) => void;
  query: string;
  setQuery: (v: string) => void;
  maxResults: number;
  setMaxResults: (v: number) => void;
  bfsDepth: number;
  setBfsDepth: (v: number) => void;
  sweepCharset: string;
  setSweepCharset: (v: string) => void;
  sweepDelay: number;
  setSweepDelay: (v: number) => void;
  sweepMaxResults: number;
  setSweepMaxResults: (v: number) => void;
  batchCharset: string;
  setBatchCharset: (v: string) => void;
  isDemoActive: boolean;
  isDemoStarting: boolean;
  toggleDemoMode: () => void;
  startDemoMode: () => Promise<void>;
  isScanning: boolean;
  progress: number;
  progressMsg: string;
  handleScan: () => void;
  handleCancel: () => void;
}

const ScanControllerContext = React.createContext<ScanControllerValue | null>(null);

export function useScanController() {
  const ctx = React.useContext(ScanControllerContext);
  if (!ctx) throw new Error('useScanController must be used within a ScanControllerProvider');
  return ctx;
}

export function ScanControllerProvider({ children }: { children: React.ReactNode }) {
  const {
    config,
    availableBrains,
    setBrain,
    setAvailableBrains,
    loadBrains,
    restoreConfig,
    startApiPolling,
    stopApiPolling,
  } = useConfigStore();
  const { setScanning, setCancelled, setProgress, setRawPairs, reset: resetScan } = useScanStore();

  const [mode, setMode] = React.useState<DiscoveryMode>('keyword');
  const [query, setQuery] = React.useState('');
  const [maxResults, setMaxResults] = React.useState(100);
  const [bfsDepth, setBfsDepth] = React.useState(2);
  const [sweepCharset, setSweepCharset] = React.useState('abcdefghijklmnopqrstuvwxyz0123456789');
  const [sweepDelay, setSweepDelay] = React.useState(0);
  const [sweepMaxResults, setSweepMaxResults] = React.useState(100);
  const [batchCharset, setBatchCharset] = React.useState('aeioust');

  const [isDemoActive, setIsDemoActive] = React.useState(false);
  const [isDemoStarting, setIsDemoStarting] = React.useState(false);
  const configSnapshot = React.useRef<{ config: typeof config } | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

  interface ScanMutationVariables {
    allowEmptyQuery?: boolean;
    mode: DiscoveryMode;
    query: string;
    maxResults: number;
    bfsDepth: number;
    sweepCharset: string;
    sweepDelay: number;
    sweepMaxResults: number;
    batchSeedChars: string;
  }

  const runScan = useMutation({
    mutationFn: async (variables?: ScanMutationVariables) => {
      const allowEmptyQuery = variables?.allowEmptyQuery ?? false;
      const controller = new AbortController();
      abortRef.current = controller;

      // Read form values from the mutate arguments (fresh at call time) so there is
      // no stale closure and no ref access during render.
      const m = variables?.mode ?? 'keyword';
      const q = variables?.query ?? '';
      const maxR = variables?.maxResults ?? 100;

      setScanning(true);
      setCancelled(false);
      setProgress(2, `Initializing ${m.toUpperCase()} discovery engine...`);

      const strategy = STRATEGY_REGISTRY[m];
      const { config: currentConfig } = useConfigStore.getState();
      const client = createTheBrainClient({
        baseUrl: isDemoActive ? 'http://localhost:8001/api' : currentConfig.baseUrl,
        apiKey: isDemoActive ? '' : currentConfig.apiKey,
      });

      const result = await strategy.run({
        brainAId: currentConfig.brainA.id,
        brainBId: currentConfig.brainB.id,
        searchThoughts: async (brainId: string, queryText: string, maxResults: number) => {
          return client.searchThoughts(brainId, queryText, maxResults, {
            signal: controller.signal,
          });
        },
        fetchThoughtGraph: async (brainId: string, thoughtId: string) => {
          return client.fetchThoughtGraph(brainId, thoughtId, {
            signal: controller.signal,
          });
        },
        fetchThoughtNote: async (brainId: string, thoughtId: string) => {
          return client.fetchThoughtNote(brainId, thoughtId, {
            signal: controller.signal,
          });
        },
        getAppState: async () => {
          return (await client.getAppState({ signal: controller.signal })) as {
            tabs?: Array<{
              brainId?: string;
              activeThoughtId?: string;
              activeThoughtName?: string;
            }>;
            currentBrainId?: string;
            activeThoughtId?: string;
          } | null;
        },
        allowEmptyQuery,
        keywordQuery: m === 'keyword' ? q : undefined,
        keywordMaxResults: m === 'keyword' ? maxR : undefined,
        bfsMaxDepth: m === 'bfs' ? variables?.bfsDepth : undefined,
        sweepCharset: m === 'sweep' ? variables?.sweepCharset : undefined,
        sweepDelayMs: m === 'sweep' ? variables?.sweepDelay : undefined,
        sweepMaxResults: m === 'sweep' ? variables?.sweepMaxResults : undefined,
        batchSeedChars: m === 'batch' ? variables?.batchSeedChars : undefined,
        batchMaxResults: m === 'batch' ? variables?.maxResults : undefined,
        signal: controller.signal,
      });

      setProgress(
        75,
        `Discovery complete. Found ${result.pairs.length} candidate pairs. Inspecting details...`
      );

      const pairs: DuplicatePair[] = [];
      const total = result.pairs.length;
      const detailFailures: DetailFailure[] = [];
      const bfsFailures = result.degradedFetches ?? 0;
      for (let i = 0; i < total; i++) {
        controller.signal.throwIfAborted();
        const p = result.pairs[i];
        if (!p) continue;
        setProgress(
          75 + Math.floor((22 * (i + 1)) / Math.max(total, 1)),
          `Inspecting pair ${i + 1} of ${total}...`
        );

        const { graphA, graphB, noteA, noteB, failures } = await inspectPair(
          client,
          currentConfig.brainA.id,
          currentConfig.brainB.id,
          p,
          controller.signal
        );
        detailFailures.push(...failures);

        const gA = normalizeGraph(graphA);
        const gB = normalizeGraph(graphB);

        const availability = computeAvailability(failures);

        const { pair, flags } = compare(
          {
            name: p.itemA.sourceThought.name,
            label: gA.label ?? '',
            note: noteA,
            graph: gA,
          },
          {
            name: p.itemB.sourceThought.name,
            label: gB.label ?? '',
            note: noteB,
            graph: gB,
          },
          { availability }
        );

        pairs.push({
          id: `pair-${i}`,
          name: pair.name,
          status: 'pending',
          matchFlags: flags,
          availability,
          thoughtA: {
            ...pair.thoughtA,
            id: (pair.thoughtA.id || p.itemA.sourceThought.id) as ThoughtId,
          },
          thoughtB: {
            ...pair.thoughtB,
            id: (pair.thoughtB.id || p.itemB.sourceThought.id) as ThoughtId,
          },
        });
      }

      setRawPairs(pairs, {
        totalAnalyzed: result.countA + result.countB,
        dupesFound: pairs.length,
        resolved: 0,
      });

      const messageParts: string[] = [];

      if (detailFailures.length > 0) {
        messageParts.push(
          `${detailFailures.length} detail fetch(es) failed (graph/note unavailable for some pairs). Match flags for affected pairs may be inaccurate.`
        );
      }

      if (bfsFailures > 0) {
        messageParts.push(
          `BFS crawl skipped ${bfsFailures} node(s) whose graph endpoint failed — coverage may be incomplete.`
        );
        if (result.countA === 0) {
          messageParts.push('No candidates were discovered for Brain A.');
        }
        if (result.countB === 0) {
          messageParts.push('No candidates were discovered for Brain B.');
        }
      }

      // Visible partial-data notice: legacy degraded per-pair; we mirror that and tell
      // the user when some detail endpoints were unavailable so match flags are read
      // with the right caveat.
      if (messageParts.length > 0) {
        showNotification('Scan complete with partial data', messageParts.join(' '), 'info');
      }

      setProgress(100, 'Scan Complete!');
      setScanning(false);
      abortRef.current = null;
    },
    onError: (err) => {
      // Aborts surface as DOMException in some hosts, not always Error instances.
      const name = err instanceof Error ? err.name : (err as { name?: string })?.name;
      const isAbort = name === 'AbortError' || abortRef.current?.signal.aborted;
      if (isAbort) {
        setProgress(0, 'Scan cancelled by user.');
        setScanning(false);
        return;
      }
      setProgress(0, 'Scan failed.');
      setScanning(false);
      abortRef.current = null;
      showNotification('Scan Failed', err instanceof Error ? err.message : String(err), 'error');
    },
  });

  const handleScan = () => {
    runScan.mutate({
      mode,
      query,
      maxResults,
      bfsDepth,
      sweepCharset,
      sweepDelay,
      sweepMaxResults,
      batchSeedChars: batchCharset,
    });
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setCancelled(true);
  };

  const startDemoMode = async () => {
    setIsDemoStarting(true);
    try {
      // Pause periodic API health checks while demo mode is active
      stopApiPolling();
      configSnapshot.current = { config };
      await startDemoWorker();
      await loadBrains({ baseUrl: 'http://localhost:8001/api', apiKey: '' });

      const currentConfig = useConfigStore.getState().config;
      const demoBrainIds = availableBrains.map((b) => b.id);
      if (!demoBrainIds.includes(currentConfig.brainA.id)) {
        setBrain('A', DEMO_BRAIN_A);
      }
      if (!demoBrainIds.includes(currentConfig.brainB.id)) {
        setBrain('B', DEMO_BRAIN_B);
      }

      runScan.mutate({
        allowEmptyQuery: true,
        mode,
        query,
        maxResults,
        bfsDepth,
        sweepCharset,
        sweepDelay,
        sweepMaxResults,
        batchSeedChars: batchCharset,
      });
      setIsDemoActive(true);
      showNotification('Demo Mode', 'Demo dataset loaded.', 'success');
    } catch (err) {
      stopDemoWorker();
      if (configSnapshot.current) {
        restoreConfig(configSnapshot.current.config);
      }
      setIsDemoActive(false);
      showNotification(
        'Demo Mode',
        `Failed to start demo mode: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setIsDemoStarting(false);
    }
  };

  const toggleDemoMode = () => {
    if (isDemoActive) {
      stopDemoWorker();
      if (configSnapshot.current) {
        restoreConfig(configSnapshot.current.config);
      }
      setAvailableBrains([]);
      resetScan();
      setIsDemoActive(false);
      configSnapshot.current = null;
      // Resume periodic API health checks after demo mode exits
      startApiPolling();
      showNotification('Demo Mode', 'Demo mode disabled.', 'info');
    } else {
      void startDemoMode();
    }
  };

  const isScanning = useScanStore((state) => state.isScanning);
  const progress = useScanStore((state) => state.progress);
  const progressMsg = useScanStore((state) => state.progressMsg);

  const value: ScanControllerValue = {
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
    startDemoMode,
    isScanning,
    progress,
    progressMsg,
    handleScan,
    handleCancel,
  };

  return <ScanControllerContext.Provider value={value}>{children}</ScanControllerContext.Provider>;
}
