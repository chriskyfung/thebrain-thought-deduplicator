import { useMutation } from '@tanstack/react-query';
import * as React from 'react';
import type { DiscoveryMode } from '@/domain/discovery/discovery.js';
import { STRATEGY_REGISTRY } from '@/domain/discovery/registry.js';
import { compare } from '@/domain/comparison/index.js';
import { normalizeGraph } from '@/domain/thought/normalize.js';
import type { DuplicatePair } from '@/domain/comparison/index.js';
import type { ThoughtId } from '@/domain/thought/thought.js';
import { createTheBrainClient } from '@/data/api/thebrain/index.js';
import { DEMO_BASE_URL } from '@/data/mocks/demoBase.js';
import { inspectPair, computeAvailability, type DetailFailure } from './inspectPair.js';
import { showNotification } from '@/lib/toast';
import { useConfigStore } from '@/state/configStore';
import { useScanStore } from '@/state/scanStore';

export interface ScanMutationVariables {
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

export interface ScanFormValues {
  mode: DiscoveryMode;
  query: string;
  maxResults: number;
  bfsDepth: number;
  sweepCharset: string;
  sweepDelay: number;
  sweepMaxResults: number;
  batchCharset: string;
  isDemoActive: () => boolean;
}

export function useScanRun(form: ScanFormValues) {
  const { setScanning, setCancelled, setProgress, setRawPairs } = useScanStore();

  const abortRef = React.useRef<AbortController | null>(null);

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
      const demo = form.isDemoActive();
      const client = createTheBrainClient({
        baseUrl: demo ? DEMO_BASE_URL : currentConfig.baseUrl,
        apiKey: demo ? '' : currentConfig.apiKey,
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
          brainAId: currentConfig.brainA.id,
          brainBId: currentConfig.brainB.id,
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

  const scan = (overrides: Pick<ScanMutationVariables, 'allowEmptyQuery'> = {}) => {
    runScan.mutate(buildScanVariables(form, overrides));
  };

  const handleScan = () => scan();

  const handleCancel = () => {
    abortRef.current?.abort();
    setCancelled(true);
  };

  return { scan, handleScan, handleCancel };
}

function buildScanVariables(
  form: ScanFormValues,
  overrides: Pick<ScanMutationVariables, 'allowEmptyQuery'> = {}
): ScanMutationVariables {
  return {
    allowEmptyQuery: overrides.allowEmptyQuery ?? false,
    mode: form.mode,
    query: form.query,
    maxResults: form.maxResults,
    bfsDepth: form.bfsDepth,
    sweepCharset: form.sweepCharset,
    sweepDelay: form.sweepDelay,
    sweepMaxResults: form.sweepMaxResults,
    batchSeedChars: form.batchCharset,
  };
}
