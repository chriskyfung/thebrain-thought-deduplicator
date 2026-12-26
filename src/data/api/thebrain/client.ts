import { createHttpClient, type HttpClientOptions } from '../http.js';

export interface TheBrainClientOptions extends HttpClientOptions {
  apiKey?: string;
}

/** TheBrain Local API App Control contract (docs/thebrain/api/{v1,v2}/docs.json). */

export interface AppStateTabResponse {
  id: string;
  brainId: string;
  brainName: string | null;
  isActive: boolean;
  activeThoughtId: string | null;
  activeThoughtName: string | null;
}

export interface AppStateResponse {
  currentBrainId: string | null;
  currentBrainName: string | null;
  activeThoughtId: string | null;
  activeThoughtName: string | null;
  isLoggedIn: boolean;
  userId: string | null;
  tabs: AppStateTabResponse[] | null;
}

function normalizeApiPath(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  // Strip a duplicate leading /api from the PATH when baseUrl already ends with /api,
  // mirroring BrainAPI.getEndpointUrl so /api/app/... never occurs.
  // Returns a path (relative to baseUrl), because createHttpClient prepends baseUrl.
  if (cleanBase.endsWith('/api') && path.startsWith('/api/')) {
    return path.slice('/api'.length);
  }
  return path;
}

export function createTheBrainClient(options: TheBrainClientOptions) {
  const { apiKey, ...httpOptions } = options;
  const http = createHttpClient(httpOptions);

  function getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
    return headers;
  }

  return {
    getAppState: (init?: RequestInit & { signal?: AbortSignal }) =>
      http.get<AppStateResponse>(normalizeApiPath(httpOptions.baseUrl, '/app/state'), {
        headers: getHeaders(),
        ...init,
      }),

    openBrain: (brainId: string, init?: RequestInit & { signal?: AbortSignal }) =>
      http.post<unknown>(
        normalizeApiPath(httpOptions.baseUrl, `/app/brain/${encodeURIComponent(brainId)}/open`),
        undefined,
        {
          headers: getHeaders(),
          ...init,
        }
      ),

    activateThought: (
      brainId: string,
      thoughtId: string,
      init?: RequestInit & { signal?: AbortSignal }
    ) =>
      http.post<unknown>(
        normalizeApiPath(
          httpOptions.baseUrl,
          `/app/brain/${encodeURIComponent(brainId)}/thought/${encodeURIComponent(thoughtId)}/activate`
        ),
        undefined,
        { headers: getHeaders(), ...init }
      ),

    fetchBrains: (init?: RequestInit & { signal?: AbortSignal }) =>
      http.get<unknown[]>('/brains', { headers: getHeaders(), ...init }),

    fetchThoughtGraph: (
      brainId: string,
      thoughtId: string,
      init?: RequestInit & { signal?: AbortSignal }
    ) =>
      http.get<unknown>(
        `/thoughts/${encodeURIComponent(brainId)}/${encodeURIComponent(thoughtId)}/graph?includeSiblings=true`,
        { headers: getHeaders(), ...init }
      ),

    fetchThoughtNote: async (
      brainId: string,
      thoughtId: string,
      init?: RequestInit & { signal?: AbortSignal }
    ): Promise<string> => {
      const res = await http.get<{ text?: string } | string>(
        `/notes/${encodeURIComponent(brainId)}/${encodeURIComponent(thoughtId)}/text`,
        { headers: getHeaders(), ...init }
      );
      return typeof res === 'string' ? res : (res?.text ?? '');
    },

    searchThoughts: (
      brainId: string,
      queryText: string,
      maxResults: number,
      init?: RequestInit & { signal?: AbortSignal }
    ) =>
      http.get<unknown[]>(
        `/search/${encodeURIComponent(brainId)}?queryText=${encodeURIComponent(queryText)}&maxResults=${maxResults}`,
        { headers: getHeaders(), ...init }
      ),

    deleteThought: (
      brainId: string,
      thoughtId: string,
      init?: RequestInit & { signal?: AbortSignal }
    ) =>
      http.delete<{ success: boolean }>(
        `/thoughts/${encodeURIComponent(brainId)}/${encodeURIComponent(thoughtId)}`,
        { headers: getHeaders(), ...init }
      ),
  };
}
