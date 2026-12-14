import { describe, it, expect, vi } from 'vitest';
import { graphBfsStrategy } from './graph-bfs.js';

const seedTab = {
  brainA: { id: 'seed-a', name: 'Seed A' },
  brainB: { id: 'seed-b', name: 'Seed B' },
};

function makeCtx(overrides: {
  graphA?: Record<string, unknown>;
  graphB?: Record<string, unknown>;
  throwOnA?: string[];
  throwOnB?: string[];
  abort?: boolean;
}) {
  const calls: string[] = [];
  const fetchThoughtGraph = vi.fn(async (_brainId: string, thoughtId: string) => {
    calls.push(thoughtId);
    if (overrides.abort) throw new DOMException('abort', 'AbortError');
    if (overrides.throwOnA?.includes(thoughtId)) throw new Error(`graph ${thoughtId} down`);
    if (overrides.throwOnB?.includes(thoughtId)) throw new Error(`graph ${thoughtId} down`);
    if (overrides.graphA && thoughtId.startsWith('seed-a')) return overrides.graphA;
    if (overrides.graphB && thoughtId.startsWith('seed-b')) return overrides.graphB;
    return null;
  });

  const searchThoughts = vi.fn(async () => []);
  const fetchThoughtNote = vi.fn(async () => '');

  const getAppState = vi.fn(async () => ({
    tabs: [
      {
        brainId: 'brainA',
        activeThoughtId: seedTab.brainA.id,
        activeThoughtName: seedTab.brainA.name,
      },
      {
        brainId: 'brainB',
        activeThoughtId: seedTab.brainB.id,
        activeThoughtName: seedTab.brainB.name,
      },
    ],
  }));

  const signal = new AbortController().signal;

  return { fetchThoughtGraph, searchThoughts, fetchThoughtNote, getAppState, signal, calls };
}

describe('graphBfsStrategy (BFS crawl)', () => {
  it('crawls both brains when all graph fetches succeed', async () => {
    const ctx = makeCtx({
      graphA: { activeThought: { id: 'seed-a', name: 'Seed A', children: [] } },
      graphB: { activeThought: { id: 'seed-b', name: 'Seed B', children: [] } },
    });

    const result = await graphBfsStrategy.run({
      brainAId: 'brainA',
      brainBId: 'brainB',
      fetchThoughtGraph: ctx.fetchThoughtGraph,
      searchThoughts: ctx.searchThoughts,
      fetchThoughtNote: ctx.fetchThoughtNote,
      getAppState: ctx.getAppState,
      signal: ctx.signal,
    });

    expect(result.pairs).toEqual([]);
    expect(result.countA).toBe(1);
    expect(result.countB).toBe(1);
    expect(ctx.fetchThoughtGraph).toHaveBeenCalledWith('brainA', 'seed-a');
    expect(ctx.fetchThoughtGraph).toHaveBeenCalledWith('brainB', 'seed-b');
  });

  it('skips a node whose graph fetch throws but continues the crawl (legacy parity)', async () => {
    // Brain A: seed has a child 'child-a'; fetching the child's graph throws.
    // children/parents live at graph root, alongside activeThought.
    const ctx = makeCtx({
      graphA: {
        activeThought: { id: 'seed-a', name: 'Seed A' },
        children: [{ id: 'child-a' }],
      },
      graphB: { activeThought: { id: 'seed-b', name: 'Seed B' }, children: [] },
      throwOnA: ['child-a'],
    });

    const result = await graphBfsStrategy.run({
      brainAId: 'brainA',
      brainBId: 'brainB',
      fetchThoughtGraph: ctx.fetchThoughtGraph,
      searchThoughts: ctx.searchThoughts,
      fetchThoughtNote: ctx.fetchThoughtNote,
      getAppState: ctx.getAppState,
      signal: ctx.signal,
    });

    // The crawl must not abort: seed was still harvested, the throwing child was skipped.
    expect(result.countA).toBe(1);
    expect(result.countB).toBe(1);
    expect(ctx.calls).toContain('seed-a');
    expect(ctx.calls).toContain('child-a'); // attempted, then skipped
    expect(ctx.calls).toContain('seed-b');
  });

  it('reports zero harvested count and degraded fetches when the seed graph fails', async () => {
    const ctx = makeCtx({
      graphA: { activeThought: { id: 'seed-a', name: 'Seed A' } },
      graphB: { activeThought: { id: 'seed-b', name: 'Seed B' }, children: [] },
      throwOnA: ['seed-a'],
    });

    const result = await graphBfsStrategy.run({
      brainAId: 'brainA',
      brainBId: 'brainB',
      fetchThoughtGraph: ctx.fetchThoughtGraph,
      searchThoughts: ctx.searchThoughts,
      fetchThoughtNote: ctx.fetchThoughtNote,
      getAppState: ctx.getAppState,
      signal: ctx.signal,
    });

    expect(result.countA).toBe(0);
    expect(result.countB).toBe(1);
    expect(result.degradedFetches).toBe(1);
  });

  it('propagates user abort so the scan is cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchThoughtGraph = vi.fn(async () => {
      throw new DOMException('abort', 'AbortError');
    });
    const getAppState = vi.fn(async () => ({
      tabs: [
        {
          brainId: 'brainA',
          activeThoughtId: seedTab.brainA.id,
          activeThoughtName: seedTab.brainA.name,
        },
        {
          brainId: 'brainB',
          activeThoughtId: seedTab.brainB.id,
          activeThoughtName: seedTab.brainB.name,
        },
      ],
    }));

    await expect(
      graphBfsStrategy.run({
        brainAId: 'brainA',
        brainBId: 'brainB',
        fetchThoughtGraph,
        searchThoughts: vi.fn(async () => []),
        fetchThoughtNote: vi.fn(async () => ''),
        getAppState,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('skips a failed branch but keeps crawling sibling branches', async () => {
    // seed-a has children child-a (graph throws) and child-b (graph resolves null -> not harvested).
    // The crawl must not abort when child-a's graph fails.
    const ctx = makeCtx({
      graphA: {
        activeThought: { id: 'seed-a', name: 'Seed A' },
        children: [{ id: 'child-a' }, { id: 'child-b' }],
      },
      graphB: { activeThought: { id: 'seed-b', name: 'Seed B' }, children: [] },
      throwOnA: ['child-a'],
    });

    const result = await graphBfsStrategy.run({
      brainAId: 'brainA',
      brainBId: 'brainB',
      fetchThoughtGraph: ctx.fetchThoughtGraph,
      searchThoughts: ctx.searchThoughts,
      fetchThoughtNote: ctx.fetchThoughtNote,
      getAppState: ctx.getAppState,
      signal: ctx.signal,
    });

    expect(result.countA).toBe(1); // seed-a harvested; failed child skipped
    expect(result.countB).toBe(1);
    expect(ctx.calls).toContain('seed-a');
    expect(ctx.calls).toContain('child-a'); // attempted then skipped
    expect(ctx.calls).toContain('child-b'); // crawl continued past the failure
    expect(ctx.calls).toContain('seed-b');
  });

  it('reports degraded graph fetch count in HarvestResult', async () => {
    // Brain A: seed + one failing child; Brain B: clean.
    const ctx = makeCtx({
      graphA: {
        activeThought: { id: 'seed-a', name: 'Seed A' },
        children: [{ id: 'child-a' }],
      },
      graphB: { activeThought: { id: 'seed-b', name: 'Seed B' }, children: [] },
      throwOnA: ['child-a'],
    });

    const result = await graphBfsStrategy.run({
      brainAId: 'brainA',
      brainBId: 'brainB',
      fetchThoughtGraph: ctx.fetchThoughtGraph,
      searchThoughts: ctx.searchThoughts,
      fetchThoughtNote: ctx.fetchThoughtNote,
      getAppState: ctx.getAppState,
      signal: ctx.signal,
    });

    expect(result.degradedFetches).toBe(1); // one graph fetch failed on Brain A
  });

  it('propagates abort during seed resolution instead of masking it as a missing seed', async () => {
    const controller = new AbortController();
    const fetchThoughtGraph = vi.fn(async () => null);
    const getAppState = vi.fn(async () => {
      return new Promise<{
        tabs?: Array<{ brainId?: string; activeThoughtId?: string; activeThoughtName?: string }>;
      } | null>((_resolve, reject) => {
        controller.signal.addEventListener(
          'abort',
          () => reject(new DOMException('abort', 'AbortError')),
          { once: true }
        );
        if (controller.signal.aborted) {
          reject(new DOMException('abort', 'AbortError'));
        }
      });
    }) as unknown as () => Promise<{
      tabs?: Array<{ brainId?: string; activeThoughtId?: string; activeThoughtName?: string }>;
    } | null>;

    const promise = graphBfsStrategy.run({
      brainAId: 'brainA',
      brainBId: 'brainB',
      fetchThoughtGraph,
      searchThoughts: vi.fn(async () => []),
      fetchThoughtNote: vi.fn(async () => ''),
      getAppState,
      signal: controller.signal,
    });
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('still throws when no active thought can be resolved for a brain', async () => {
    const getAppState = vi.fn(async () => ({ tabs: [] }));
    const fetchThoughtGraph = vi.fn();
    const signal = new AbortController().signal;

    await expect(
      graphBfsStrategy.run({
        brainAId: 'brainA',
        brainBId: 'brainB',
        fetchThoughtGraph,
        searchThoughts: vi.fn(async () => []),
        fetchThoughtNote: vi.fn(async () => ''),
        getAppState,
        signal,
      })
    ).rejects.toThrow(/No active thought found for Brain A/);
  });
});
