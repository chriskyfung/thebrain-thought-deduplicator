export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class TimeoutError extends Error {
  constructor() {
    super('Request timed out');
    this.name = 'TimeoutError';
  }
}

export interface HttpClientOptions {
  baseUrl: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export function createHttpClient(options: HttpClientOptions) {
  const { baseUrl, headers = {}, timeoutMs = 10000 } = options;

  async function request<T>(
    path: string,
    init: RequestInit & { signal?: AbortSignal } = {}
  ): Promise<T> {
    const { signal, ...rest } = init;
    const url = baseUrl.replace(/\/$/, '') + (path.startsWith('/') ? path : `/${path}`);

    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();

    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timeoutId = timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

    try {
      const res = await fetch(url, {
        ...rest,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...headers,
          ...(rest.headers as Record<string, string> | undefined),
        },
      });

      if (!res.ok) {
        let body: unknown;
        try {
          body = await res.json();
        } catch {
          body = await res.text();
        }
        throw new ApiError(`API request failed (${res.status})`, res.status, body);
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return (await res.json()) as T;
      }
      return (await res.text()) as unknown as T;
    } catch (err) {
      // A timeout is indistinguishable from an external abort to fetch, so
      // surface it as TimeoutError unless the user themselves cancelled.
      if ((err as DOMException)?.name === 'AbortError' && timedOut && !signal?.aborted) {
        throw new TimeoutError();
      }
      throw err;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    get: <T>(path: string, init?: RequestInit & { signal?: AbortSignal }) =>
      request<T>(path, { ...init, method: 'GET' }),
    post: <T>(path: string, body?: unknown, init?: RequestInit & { signal?: AbortSignal }) =>
      request<T>(path, { ...init, method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    delete: <T>(path: string, init?: RequestInit & { signal?: AbortSignal }) =>
      request<T>(path, { ...init, method: 'DELETE' }),
  };
}
