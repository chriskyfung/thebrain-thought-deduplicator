import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { handlers } from '../../mocks/handlers.js';
import { MOCK_BRAINS } from '../../mocks/fixtures.js';
import { createTheBrainClient } from './client.js';

const BASE = 'http://localhost:8001';
const server = setupServer(...handlers);

let capturedAuth: string | null = null;

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:match', (event: unknown) => {
    const req = (event as { request: { headers: { get: (k: string) => string | null } } }).request;
    capturedAuth = req.headers.get('authorization');
  });
});

afterEach(() => {
  server.resetHandlers();
  capturedAuth = null;
});

afterAll(() => server.close());

describe('createTheBrainClient', () => {
  it('dedupes the /api prefix when baseUrl already ends with /api (getAppState)', async () => {
    const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
    const res = await client.getAppState();
    expect(res).toBeDefined();
    expect(capturedAuth).toBeNull();
  });

  it('builds /api/app/state correctly when baseUrl omits /api', async () => {
    const client = createTheBrainClient({ baseUrl: BASE });
    await client.getAppState();
    expect(capturedAuth).toBeNull();
  });

  it('builds /api/v2/app/state from a relative v2 baseUrl via MSW', async () => {
    const client = createTheBrainClient({ baseUrl: '/api/v2' });
    const res = await client.getAppState();
    expect(res.currentBrainId).toBe('brain-alpha-001');
  });

  it('sends Authorization: Bearer when apiKey is configured', async () => {
    const client = createTheBrainClient({ baseUrl: BASE, apiKey: 'demo-secret' });
    await client.getAppState();
    expect(capturedAuth).toBe('Bearer demo-secret');
  });

  it('fetchBrains returns MOCK_BRAINS via MSW', async () => {
    const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
    const brains = await client.fetchBrains();
    expect(brains).toEqual(MOCK_BRAINS);
  });

  it('fetchThoughtNote unwraps the { text } body to a string', async () => {
    const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
    const note = await client.fetchThoughtNote('brain-alpha-001', 'th-a-101');
    expect(typeof note).toBe('string');
    expect(note).toContain('AI Notes');
  });

  it('fetchThoughtNote passes through a raw string response', async () => {
    const textHandler = http.get(
      `${BASE}/api/notes/brain-alpha-001/th-a-101/text`,
      () => new Response('raw note text', { headers: { 'content-type': 'text/plain' } })
    );
    server.use(textHandler);
    try {
      const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
      const note = await client.fetchThoughtNote('brain-alpha-001', 'th-a-101');
      expect(note).toBe('raw note text');
    } finally {
      server.resetHandlers();
    }
  });

  it('searchThoughts returns the full list when query is empty', async () => {
    const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
    const results = await client.searchThoughts('brain-alpha-001', '', 100);
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBe(MOCK_BRAINS.length);
  });

  it('openBrain and activateThought succeed against MSW', async () => {
    const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
    await expect(client.openBrain('brain-alpha-001')).resolves.toMatchObject({ success: true });
    await expect(client.activateThought('brain-alpha-001', 'th-a-101')).resolves.toMatchObject({
      success: true,
    });
  });

  it('deleteThought succeeds against MSW', async () => {
    const client = createTheBrainClient({ baseUrl: `${BASE}/api` });
    await expect(client.deleteThought('brain-alpha-001', 'th-a-101')).resolves.toMatchObject({
      success: true,
    });
  });
});
