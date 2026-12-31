import { persist } from 'zustand/middleware';
import { create } from 'zustand';
import { z } from 'zod';
import { createTheBrainClientForMode } from '@/data/api/thebrain/index.js';
import { resolveClientOptions } from '@/data/api/thebrain/resolveClientOptions.js';
import { DEFAULT_API_BASE_URL, LEGACY_API_BASE_URLS, env } from '@/lib/env.js';
import { useUIStore } from '@/state/uiStore.js';

// Ephemeral timer handle for periodic API health checks.
// Not persisted — rebuilt on mount via startApiPolling.
let apiPollingTimer: ReturnType<typeof setInterval> | null = null;

const ConfigSchema = z.object({
  // Relative proxied path (/api, /api/v2) or an absolute URL (direct mode;
  // direct mode may be CORS-blocked by TheBrain).
  baseUrl: z.union([z.string().startsWith('/'), z.string().url()]),
  apiKey: z.string().optional(),
  brainA: z.object({ id: z.string(), label: z.string() }),
  brainB: z.object({ id: z.string(), label: z.string() }),
});

export type Config = z.infer<typeof ConfigSchema>;
export { ConfigSchema };

const defaultConfig: Config = {
  baseUrl: env.VITE_API_BASE_URL,
  apiKey: '',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

// One-way migration for persisted configs written before the endpoint became
// configurable. Exact legacy defaults only: any custom URL (including a
// manually set :11522 or a v1 /api choice) is preserved verbatim.
// Zustand persist calls migrate(state, storedVersion) only when the stored
// version differs from options.version (current store writes version: 1;
// pre-existing localStorage carries version: 0).
export function migrateConfigState(persistedState: unknown): Pick<ConfigState, 'config'> {
  const state = persistedState && typeof persistedState === 'object' ? persistedState : {};
  const rawConfig: Record<string, unknown> =
    state && 'config' in state && state.config && typeof state.config === 'object'
      ? (state.config as Record<string, unknown>)
      : {};

  const legacyBase =
    typeof rawConfig['baseUrl'] === 'string' ? rawConfig['baseUrl'].replace(/\/+$/, '') : undefined;
  const baseUrl =
    legacyBase && LEGACY_API_BASE_URLS.includes(legacyBase)
      ? env.VITE_API_BASE_URL
      : typeof rawConfig['baseUrl'] === 'string'
        ? rawConfig['baseUrl']
        : DEFAULT_API_BASE_URL;

  return {
    config: {
      ...defaultConfig,
      baseUrl,
      apiKey: typeof rawConfig['apiKey'] === 'string' ? rawConfig['apiKey'] : defaultConfig.apiKey,
      brainA:
        rawConfig['brainA'] &&
        typeof rawConfig['brainA'] === 'object' &&
        'id' in rawConfig['brainA'] &&
        'label' in rawConfig['brainA']
          ? (rawConfig['brainA'] as Config['brainA'])
          : defaultConfig.brainA,
      brainB:
        rawConfig['brainB'] &&
        typeof rawConfig['brainB'] === 'object' &&
        'id' in rawConfig['brainB'] &&
        'label' in rawConfig['brainB']
          ? (rawConfig['brainB'] as Config['brainB'])
          : defaultConfig.brainB,
    },
  };
}

interface ConfigState {
  config: Config;
  availableBrains: Array<{ id: string; name: string }>;
  apiConnectionStatus: 'unknown' | 'testing' | 'connected' | 'disconnected';
  lastTestedConfig: { baseUrl: string; apiKey?: string } | null;
  pollingIntervalMs: number;
  setConfig: (config: Partial<Config>) => void;
  restoreConfig: (snapshot: Config) => void;
  setBrain: (side: 'A' | 'B', brain: { id: string; name: string }) => void;
  setAvailableBrains: (brains: Array<{ id: string; name: string }>) => void;
  loadBrains: (override?: { baseUrl?: string; apiKey?: string }) => Promise<void>;
  saveConfig: () => void;
  testApiConnection: (override?: { baseUrl?: string; apiKey?: string }) => Promise<void>;
  checkApiConnection: () => Promise<void>;
  setApiConnectionStatus: (status: 'unknown' | 'testing' | 'connected' | 'disconnected') => void;
  startApiPolling: (intervalMs?: number) => void;
  stopApiPolling: () => void;
  setPollingIntervalMs: (ms: number) => void;
  resetConfig: () => void;
}

export const useConfigStore = create<ConfigState>()(
  persist(
    (set, get) => ({
      config: defaultConfig,
      availableBrains: [],
      apiConnectionStatus: 'unknown',
      lastTestedConfig: null,
      pollingIntervalMs: 60_000,
      setConfig: (partial) =>
        set((state) => ({
          config: { ...state.config, ...partial },
        })),
      restoreConfig: (snapshot) => set({ config: snapshot }),
      setBrain: (side, brain) =>
        set((state) => ({
          config: {
            ...state.config,
            [side === 'A' ? 'brainA' : 'brainB']: {
              id: brain.id,
              label: brain.name,
            },
          },
        })),
      // Catalogue-only setter: refreshing `availableBrains` must never alter
      // `config.brainA/brainB` (the persisted user selection). An empty or
      // misshapen fetch clears the dropdown options, not the saved brains.
      // See commit 7741a58 (reverted here): wiping config here destroyed the
      // persisted selection on demo exit and on any transient empty response.
      setAvailableBrains: (brains) => set({ availableBrains: brains }),
      loadBrains: async () => {
        const { config } = get();
        const client = createTheBrainClientForMode({
          config,
          isDemoActive: useUIStore.getState().isDemoActive,
        });
        const data = await client.fetchBrains();
        const normalized = Array.isArray(data)
          ? data
          : Array.isArray((data as Record<string, unknown>)['brains'])
            ? (data as Record<string, unknown>)['brains']
            : (data as Record<string, unknown>)['items'] || [];
        const brains = Array.isArray(normalized) ? normalized : [];
        // Drop entries without a usable id (null/non-object rows, misshapen
        // shapes). An id-less entry would render as the empty-value placeholder
        // option and collide with "Select Brain …".
        const mapped = brains.flatMap((b: unknown) => {
          if (!b || typeof b !== 'object') return [];
          const r = b as Record<string, unknown>;
          const id =
            typeof r['id'] === 'string'
              ? r['id']
              : typeof r['brainId'] === 'string'
                ? r['brainId']
                : '';
          if (!id) return [];
          const name =
            (typeof r['name'] === 'string' && r['name']) ||
            (typeof r['title'] === 'string' && r['title']) ||
            id;
          return [{ id, name }];
        });
        get().setAvailableBrains(mapped);
      },
      saveConfig: () => {
        // persist middleware handles localStorage automatically
      },
      testApiConnection: async (override) => {
        const { config } = get();
        const isDemoActive = useUIStore.getState().isDemoActive;

        // Explicit user diagnostic always runs against the given host.
        if (!override && isDemoActive) {
          // During demo mode the real API is intentionally unreachable —
          // exit demo mode first to test your configured endpoint.
          throw new Error('Exit demo mode to test the real API connection.');
        }

        // Resolve once: demo → DEMO_BASE_URL/''; otherwise real config.
        // Override wins per-field. Record what was actually tested.
        const resolved = resolveClientOptions({ config, isDemoActive, override });
        const client = createTheBrainClientForMode({
          config,
          isDemoActive,
          override: resolved,
        });

        set({ apiConnectionStatus: 'testing' });
        try {
          await client.getAppState();
          set({
            apiConnectionStatus: 'connected',
            lastTestedConfig: { baseUrl: resolved.baseUrl, apiKey: resolved.apiKey },
          });
        } catch (err) {
          set({ apiConnectionStatus: 'disconnected' });
          throw err;
        }
      },
      checkApiConnection: async () => {
        // Background health check must not hit the real server while demoing.
        const isDemoActive = useUIStore.getState().isDemoActive;
        if (isDemoActive) {
          return;
        }
        const { config } = get();
        set({ apiConnectionStatus: 'testing' });
        try {
          const client = createTheBrainClientForMode({
            config,
            isDemoActive,
          });
          await client.getAppState();
          set({
            apiConnectionStatus: 'connected',
            lastTestedConfig: { baseUrl: config.baseUrl, apiKey: config.apiKey },
          });
        } catch {
          set({ apiConnectionStatus: 'disconnected' });
          // Swallow error — this is a background health check, not a user action.
        }
      },
      setApiConnectionStatus: (status) => set({ apiConnectionStatus: status }),
      startApiPolling: (intervalMs?) => {
        // Never poll the real server while demo mode is active.
        if (useUIStore.getState().isDemoActive) {
          return;
        }
        if (intervalMs !== undefined) {
          get().setPollingIntervalMs(intervalMs);
        }
        const { pollingIntervalMs } = get();
        if (pollingIntervalMs <= 0 || apiPollingTimer !== null) {
          return;
        }
        apiPollingTimer = setInterval(() => {
          void get().checkApiConnection();
        }, pollingIntervalMs);
      },
      stopApiPolling: () => {
        if (apiPollingTimer !== null) {
          clearInterval(apiPollingTimer);
          apiPollingTimer = null;
        }
      },
      setPollingIntervalMs: (ms) => {
        set({ pollingIntervalMs: Math.max(0, ms) });
        if (apiPollingTimer !== null) {
          clearInterval(apiPollingTimer);
          apiPollingTimer = null;
          const { pollingIntervalMs: newInterval } = get();
          if (newInterval > 0) {
            apiPollingTimer = setInterval(() => {
              void get().checkApiConnection();
            }, newInterval);
          }
        }
      },
      resetConfig: () => set({ config: defaultConfig }),
    }),
    {
      name: 'thebrain-config-storage',
      partialize: (state) => ({ config: state.config }),
      version: 1,
      migrate: migrateConfigState,
    }
  )
);
