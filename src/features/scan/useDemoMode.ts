import * as React from 'react';
import { startDemoWorker, stopDemoWorker } from '@/data/mocks/demoWorker.js';
import { showNotification } from '@/lib/toast';
import {
  savePreDemoSnapshot,
  restorePreDemoSnapshot,
  clearPreDemoSnapshot,
} from './demoSnapshot.js';
import type { Config } from '@/state/configStore';
import { useConfigStore } from '@/state/configStore';
import { useUIStore } from '@/state/uiStore';
import { useScanStore } from '@/state/scanStore';
import type { ScanMutationVariables } from './useScanRun.js';

export interface UseDemoModeParams {
  scan: (overrides?: Pick<ScanMutationVariables, 'allowEmptyQuery'>) => void;
  setBrain: (side: 'A' | 'B', brain: { id: string; name: string }) => void;
  setAvailableBrains: (brains: Array<{ id: string; name: string }>) => void;
  loadBrains: () => Promise<void>;
  restoreConfig: (snapshot: Config) => void;
  startApiPolling: () => void;
  stopApiPolling: () => void;
}

export interface UseDemoModeReturn {
  isDemoActive: boolean;
  isDemoStarting: boolean;
  toggleDemoMode: () => void;
  startDemoMode: () => Promise<void>;
  exitDemoMode: () => Promise<void>;
}

const DEMO_BRAIN_A = { id: 'brain-alpha-001', name: 'Main Knowledge Base' };
const DEMO_BRAIN_B = { id: 'brain-beta-002', name: 'Project Archives' };

// Stops the demo worker, but never wedges demo-mode exit: if MSW's
// `worker.stop()` does not settle within `timeoutMs`, proceed anyway. A
// hanging shutdown must not leave the UI locked — exit always unlocks.
async function stopDemoWorkerWithTimeout(timeoutMs = 2_500): Promise<void> {
  let timer: number | undefined;
  const timeout = new Promise((resolve) => {
    timer = window.setTimeout(resolve, timeoutMs);
  });
  await Promise.race([stopDemoWorker(), timeout]);
  if (timer !== undefined) {
    window.clearTimeout(timer);
  }
}

export function useDemoMode(params: UseDemoModeParams): UseDemoModeReturn {
  const {
    scan,
    setBrain,
    setAvailableBrains,
    loadBrains,
    restoreConfig,
    startApiPolling,
    stopApiPolling,
  } = params;
  const { reset: resetScan } = useScanStore();

  const [isDemoStarting, setIsDemoStarting] = React.useState(false);
  const configSnapshot = React.useRef<{ config: Config } | null>(null);
  const isDemoActive = useUIStore((state) => state.isDemoActive);
  const setIsDemoActive = useUIStore((state) => state.setIsDemoActive);

  // Restore pre-demo config snapshot on mount, so a page reload mid-demo
  // boots with the user's real config rather than demo-overridden values.
  // Runs after Zustand rehydration from localStorage, so the snapshot
  // (saved when entering demo) takes precedence.
  React.useEffect(() => {
    const snapshot = restorePreDemoSnapshot();
    if (snapshot) {
      const current = useConfigStore.getState().config;
      // Restore only the brains demo mode swapped; keep any apiKey/baseUrl
      // changes the user made while in demo mode.
      restoreConfig({
        ...current,
        brainA: snapshot.brainA,
        brainB: snapshot.brainB,
      });
    }
    clearPreDemoSnapshot();
  }, [restoreConfig]);

  const startDemoMode = async () => {
    setIsDemoStarting(true);
    try {
      // Pause periodic API health checks while demo mode is active
      stopApiPolling();
      configSnapshot.current = { config: useConfigStore.getState().config };
      savePreDemoSnapshot(configSnapshot.current.config);
      await startDemoWorker();
      // Flag first — synchronous Zustand write — so loadBrains and the
      // auto-scan both resolve through DEMO_BASE_URL instead of real config.
      setIsDemoActive(true);
      await loadBrains();

      const state = useConfigStore.getState();
      const currentConfig = state.config;
      const demoBrainIds = state.availableBrains.map((b) => b.id);
      if (!demoBrainIds.includes(currentConfig.brainA.id)) {
        setBrain('A', DEMO_BRAIN_A);
      }
      if (!demoBrainIds.includes(currentConfig.brainB.id)) {
        setBrain('B', DEMO_BRAIN_B);
      }

      scan({ allowEmptyQuery: true });
      showNotification('Demo Mode', 'Demo dataset loaded.', 'success');
    } catch (err) {
      // Best-effort: demo shutdown must not mask the original error or skip
      // config restoration / polling resume, and must never hang forever.
      await stopDemoWorkerWithTimeout();
      clearPreDemoSnapshot();
      if (configSnapshot.current) {
        restoreConfig(configSnapshot.current.config);
      }
      setIsDemoActive(false);
      // Demo failed to start — we're no longer in demo mode, so resume
      // periodic health checks against the (restored) real API.
      startApiPolling();
      showNotification(
        'Demo Mode',
        `Failed to start demo mode: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setIsDemoStarting(false);
    }
  };

  const exitDemoMode = async () => {
    // Lock the UI immediately so a double-click cannot start a second exit
    // while the demo worker is shutting down.
    setIsDemoStarting(true);

    try {
      // Stop the demo worker FIRST: otherwise its MSW browser worker
      // intercepts the auto-refetch below and returns demo brains instead
      // of real ones. Best-effort: config restore proceeds regardless of
      // shutdown outcome, and a hanging shutdown never blocks exit.
      await stopDemoWorkerWithTimeout();

      const snapshot = configSnapshot.current?.config;
      if (snapshot) {
        restoreConfig(snapshot);
        clearPreDemoSnapshot();
      }
      // `availableBrains` is ephemeral catalogue state — clearing it never
      // touches the persisted `config` (see configStore setAvailableBrains).
      setAvailableBrains([]);
      resetScan();
      setIsDemoActive(false);
      configSnapshot.current = null;
      // Resume periodic API health checks after demo mode exits
      startApiPolling();
      showNotification('Demo Mode', 'Demo mode disabled.', 'info');
      setIsDemoStarting(false);

      // Auto-refetch real brains against the restored config. Non-fatal: the
      // restored selection survives either way; only the dropdown options
      // depend on this (mirrors ConfigModal's "saved, discovery failed").
      try {
        await loadBrains();
      } catch (err) {
        showNotification(
          'Demo Mode',
          `Restored your previous settings, but brains could not be refreshed: ${
            err instanceof Error ? err.message : String(err)
          }`,
          'error'
        );
      }
    } finally {
      setIsDemoStarting(false);
    }
  };

  const toggleDemoMode = () => {
    // Same-tick-safe read so a rapid toggle sees the current flag.
    if (useUIStore.getState().isDemoActive) {
      void exitDemoMode();
    } else {
      void startDemoMode();
    }
  };

  return {
    isDemoActive,
    isDemoStarting,
    toggleDemoMode,
    startDemoMode,
    exitDemoMode,
  };
}
