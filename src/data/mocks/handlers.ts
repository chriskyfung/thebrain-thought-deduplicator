import { http, type HttpHandler } from 'msw';
import { MOCK_BRAINS, MOCK_DATA_THOUGHTS_A, MOCK_DATA_THOUGHTS_B } from './fixtures.js';

const BASE = 'http://localhost:8001';

// Register both /api-prefixed and bare variants for every route so MSW intercepts
// requests regardless of whether config.baseUrl ends with /api, omits /api, or uses
// a custom host/port / relative proxy path.
function both(
  method: 'get' | 'post' | 'delete',
  path: string,
  handler: Parameters<typeof http.get>[1]
): HttpHandler[] {
  return [http[method](`${BASE}/api${path}`, handler), http[method](`${BASE}${path}`, handler)];
}

export const handlers: HttpHandler[] = [
  ...both('get', '/app/state', () => {
    return new Response(
      JSON.stringify({
        currentBrainId: 'brain-alpha-001',
        currentBrainName: 'Main Knowledge Base',
        activeThoughtId: 'th-a-101',
        activeThoughtName: 'Artificial Intelligence',
        isLoggedIn: true,
        userId: 'demo-user-123',
        tabs: [
          {
            id: 'tab-demo-1',
            brainId: 'brain-alpha-001',
            brainName: 'Main Knowledge Base',
            isActive: true,
            activeThoughtId: 'th-a-101',
            activeThoughtName: 'Artificial Intelligence',
          },
          {
            id: 'tab-demo-2',
            brainId: 'brain-beta-002',
            brainName: 'Project Archives',
            isActive: true,
            activeThoughtId: 'th-b-201',
            activeThoughtName: 'Artificial Intelligence',
          },
        ],
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  }),

  ...both('post', '/app/brain/:brainId/open', () => {
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  ...both('post', '/app/brain/:brainId/thought/:thoughtId/activate', () => {
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  ...both('get', '/brains', () => {
    return new Response(JSON.stringify(MOCK_BRAINS), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  ...both('get', '/thoughts/:brainId/:thoughtId/graph', ({ params }) => {
    const brainId = params['brainId'] as string;
    const thoughtId = params['thoughtId'] as string;
    const list = brainId === 'brain-alpha-001' ? MOCK_DATA_THOUGHTS_A : MOCK_DATA_THOUGHTS_B;
    const found = list.find((t) => t.sourceThought.id === thoughtId) || null;
    return new Response(JSON.stringify(found), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  ...both('get', '/notes/:brainId/:thoughtId/text', ({ params }) => {
    const brainId = params['brainId'] as string;
    const thoughtId = params['thoughtId'] as string;
    const list = brainId === 'brain-alpha-001' ? MOCK_DATA_THOUGHTS_A : MOCK_DATA_THOUGHTS_B;
    const found = list.find((t) => t.sourceThought.id === thoughtId);
    return new Response(JSON.stringify({ text: found?.note || '' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  ...both('get', '/search/:brainId', ({ params, request }) => {
    const brainId = params['brainId'] as string;
    const list = brainId === 'brain-alpha-001' ? MOCK_DATA_THOUGHTS_A : MOCK_DATA_THOUGHTS_B;
    const searchParams = new URL(request.url).searchParams;
    const queryText = searchParams.get('queryText') || '';
    const filtered = queryText
      ? list.filter((t) =>
          (t.sourceThought.cleanedUpName || t.sourceThought.name)
            .toLowerCase()
            .includes(queryText.toLowerCase())
        )
      : list;
    return new Response(JSON.stringify(filtered), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  ...both('delete', '/thoughts/:brainId/:thoughtId', () => {
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),
];
