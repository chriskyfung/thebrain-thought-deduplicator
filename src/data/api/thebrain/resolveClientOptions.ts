import { createTheBrainClient } from './client.js';
import { DEMO_BASE_URL } from '@/data/mocks/demoBase.js';

export interface ClientConfigLike {
  baseUrl: string;
  apiKey?: string;
}

/**
 * Resolve baseUrl/apiKey for a TheBrain client under demo mode.
 *
 * Rules:
 * 1. Explicit `override` wins per-field (a partial override still strips the
 *    real apiKey when demo is active — we never fall back to config.apiKey
 *    while demoing).
 * 2. Demo mode → DEMO_BASE_URL, empty apiKey (all traffic goes to MSW).
 * 3. Otherwise → real config baseUrl/apiKey.
 *
 * Never call createTheBrainClient() directly outside this module and
 * src/data/api/thebrain/client.ts — this resolver is the single demo-aware
 * decision point so demo mode cannot leak to a real server.
 */
export function resolveClientOptions(args: {
  isDemoActive: boolean;
  config: ClientConfigLike;
  override?: Partial<ClientConfigLike>;
}): { baseUrl: string; apiKey: string } {
  const { isDemoActive, config, override } = args;
  return {
    baseUrl: override?.baseUrl ?? (isDemoActive ? DEMO_BASE_URL : config.baseUrl),
    apiKey: override?.apiKey ?? (isDemoActive ? '' : (config.apiKey ?? '')),
  };
}

/**
 * Build a TheBrain client using resolveClientOptions.
 * This is the only client-construction entry point that should be used
 * by feature code (scan, delete, merge, navigation, config).
 */
export function createTheBrainClientForMode(args: Parameters<typeof resolveClientOptions>[0]) {
  return createTheBrainClient(resolveClientOptions(args));
}
