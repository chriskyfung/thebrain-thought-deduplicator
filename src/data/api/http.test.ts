import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHttpClient, ApiError, TimeoutError } from './http.js';

const mockFetch = vi.fn();
const originalFetch = globalThis.fetch;

beforeEach(() => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const jsonResponse = (body: unknown, status = 200, contentType = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': contentType } });

// Fetch mock that rejects with an AbortError when the passed signal aborts,
// mirroring real fetch behaviour. Used for abort/timeout tests.
function abortAwareMock() {
  mockFetch.mockImplementation((_url: string, init?: RequestInit & { signal?: AbortSignal }) => {
    return new Promise((_resolve, reject) => {
      const signal = init?.signal;
      const onAbort = () => reject(new DOMException('aborted', 'AbortError'));
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  });
}

describe('createHttpClient', () => {
  it('forwards an external AbortSignal without throwing "Illegal constructor"', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ ok: true }));
    const client = createHttpClient({ baseUrl: 'http://localhost/api' });
    const external = new AbortController();
    const promise = client.get<{ ok: boolean }>('/test', { signal: external.signal });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const callSignal = mockFetch.mock.calls[0]?.[1]?.signal;
    expect(callSignal).toBeDefined();
    expect(callSignal).not.toBe(external.signal);
    await promise;
  });

  it('aborts the request when the external signal aborts', async () => {
    abortAwareMock();
    const client = createHttpClient({ baseUrl: 'http://localhost/api' });
    const external = new AbortController();
    const promise = client.get('/test', { signal: external.signal });
    external.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects with TimeoutError when the request times out and the user did not abort', async () => {
    abortAwareMock();
    const client = createHttpClient({ baseUrl: 'http://localhost/api', timeoutMs: 20 });
    await expect(client.get('/test')).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it('rejects with AbortError (not TimeoutError) when the user aborts during a request', async () => {
    abortAwareMock();
    const client = createHttpClient({ baseUrl: 'http://localhost/api', timeoutMs: 5000 });
    const external = new AbortController();
    const promise = client.get('/test', { signal: external.signal });
    external.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('throws ApiError on non-ok responses', async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ error: 'bad' }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      })
    );
    const client = createHttpClient({ baseUrl: 'http://localhost/api' });
    await expect(client.get('/test')).rejects.toBeInstanceOf(ApiError);
  });

  it('parses JSON responses', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ value: 42 }));
    const client = createHttpClient({ baseUrl: 'http://localhost/api' });
    const data = await client.get<{ value: number }>('/test');
    expect(data).toEqual({ value: 42 });
  });

  it('returns plain text for non-JSON responses', async () => {
    mockFetch.mockResolvedValue(
      new Response('plain text', { status: 200, headers: { 'content-type': 'text/plain' } })
    );
    const client = createHttpClient({ baseUrl: 'http://localhost/api' });
    const data = await client.get<string>('/test');
    expect(data).toBe('plain text');
  });

  it('exports ApiError and TimeoutError', () => {
    expect(new ApiError('x', 500).name).toBe('ApiError');
    expect(new TimeoutError().name).toBe('TimeoutError');
  });
});
