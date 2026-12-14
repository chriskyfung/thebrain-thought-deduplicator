import { describe, it, expect, vi } from 'vitest';
import { inspectPair, type DetailFetchClient } from './inspectPair.js';

function failingClient(overrides: {
  graphA?: 'ok' | 'reject';
  graphB?: 'ok' | 'reject';
  noteA?: 'ok' | 'reject';
  noteB?: 'ok' | 'reject';
}): DetailFetchClient {
  const thoughtAId = 'th-a-1';
  const thoughtBId = 'th-b-1';
  return {
    fetchThoughtGraph: vi.fn(async (_brainId: string, thoughtId: string) => {
      if (thoughtId === thoughtAId && overrides.graphA === 'reject')
        throw new Error('graph A down');
      if (thoughtId === thoughtBId && overrides.graphB === 'reject')
        throw new Error('graph B down');
      return { activeThought: { id: thoughtId, name: `thought ${thoughtId}` } };
    }) as unknown as DetailFetchClient['fetchThoughtGraph'],
    fetchThoughtNote: vi.fn(async (_brainId: string, thoughtId: string) => {
      if (thoughtId === thoughtAId && overrides.noteA === 'reject') throw new Error('note A down');
      if (thoughtId === thoughtBId && overrides.noteB === 'reject') throw new Error('note B down');
      return `note for ${thoughtId}`;
    }) as unknown as DetailFetchClient['fetchThoughtNote'],
  };
}

const pair = {
  itemA: { sourceThought: { id: 'th-a-1', name: 'Thought A' } },
  itemB: { sourceThought: { id: 'th-b-1', name: 'Thought B' } },
};

describe('inspectPair', () => {
  it('resolves all four fetches when every endpoint is healthy', async () => {
    const client = failingClient({});
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.graphA).toEqual({ activeThought: { id: 'th-a-1', name: 'thought th-a-1' } });
    expect(result.graphB).toEqual({ activeThought: { id: 'th-b-1', name: 'thought th-b-1' } });
    expect(result.noteA).toBe('note for th-a-1');
    expect(result.noteB).toBe('note for th-b-1');
    expect(result.failures).toEqual([]);
    expect(client.fetchThoughtGraph).toHaveBeenCalledTimes(2);
    expect(client.fetchThoughtNote).toHaveBeenCalledTimes(2);
  });

  it('degrades a rejected graph to null and records the failure', async () => {
    const client = failingClient({ graphA: 'reject' });
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.graphA).toBeNull();
    expect(result.graphB).toBeDefined();
    expect(result.noteA).toBe('note for th-a-1');
    expect(result.failures).toEqual([
      { side: 'A', kind: 'graph', thoughtId: 'th-a-1', error: expect.any(Error) },
    ]);
  });

  it('degrades a rejected note to an empty string and records the failure', async () => {
    const client = failingClient({ noteB: 'reject' });
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.noteB).toBe('');
    expect(result.noteA).toBe('note for th-a-1');
    expect(result.failures).toEqual([
      { side: 'B', kind: 'note', thoughtId: 'th-b-1', error: expect.any(Error) },
    ]);
  });

  it('records multiple independent failures positionally', async () => {
    const client = failingClient({ graphA: 'reject', noteB: 'reject' });
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.graphA).toBeNull();
    expect(result.noteB).toBe('');
    expect(result.failures).toHaveLength(2);
    expect(result.failures[0]).toMatchObject({ side: 'A', kind: 'graph', thoughtId: 'th-a-1' });
    expect(result.failures[1]).toMatchObject({ side: 'B', kind: 'note', thoughtId: 'th-b-1' });
  });

  it('rethrows on user abort so the scan treats it as cancellation', async () => {
    const client = failingClient({});
    const controller = new AbortController();
    controller.abort();

    await expect(
      inspectPair(client, 'brainA', 'brainB', pair, controller.signal)
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('degrades a rejected graph B to null and records the failure', async () => {
    const client = failingClient({ graphB: 'reject' });
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.graphB).toBeNull();
    expect(result.graphA).toBeDefined();
    expect(result.noteB).toBe('note for th-b-1');
    expect(result.failures).toEqual([
      { side: 'B', kind: 'graph', thoughtId: 'th-b-1', error: expect.any(Error) },
    ]);
  });

  it('degrades a rejected note A to an empty string and records the failure', async () => {
    const client = failingClient({ noteA: 'reject' });
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.noteA).toBe('');
    expect(result.noteB).toBe('note for th-b-1');
    expect(result.failures).toEqual([
      { side: 'A', kind: 'note', thoughtId: 'th-a-1', error: expect.any(Error) },
    ]);
  });

  it('forwards the signal to all four fetches', async () => {
    const client = failingClient({});
    const signal = new AbortController().signal;

    await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(client.fetchThoughtGraph).toHaveBeenCalledWith('brainA', 'th-a-1', { signal });
    expect(client.fetchThoughtGraph).toHaveBeenCalledWith('brainB', 'th-b-1', { signal });
    expect(client.fetchThoughtNote).toHaveBeenCalledWith('brainA', 'th-a-1', { signal });
    expect(client.fetchThoughtNote).toHaveBeenCalledWith('brainB', 'th-b-1', { signal });
  });

  it('rejects with AbortError when aborted mid-flight', async () => {
    const controller = new AbortController();
    const client = {
      fetchThoughtGraph: vi.fn(async (_brainId: string, _thoughtId: string, { signal }) => {
        if (signal?.aborted) throw new DOMException('abort', 'AbortError');
        return new Promise<unknown>((_resolve, reject) => {
          signal!.addEventListener('abort', () => reject(new DOMException('abort', 'AbortError')), {
            once: true,
          });
        });
      }),
      fetchThoughtNote: vi.fn(async () => ''),
    } as unknown as DetailFetchClient;

    const promise = inspectPair(client, 'brainA', 'brainB', pair, controller.signal);
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('degrades a synchronously-throwing fetch like an async rejection', async () => {
    const client = {
      fetchThoughtGraph: vi.fn(() => {
        throw new Error('sync graph failure');
      }),
      fetchThoughtNote: vi.fn(() => 'note'),
    } as unknown as DetailFetchClient;
    const signal = new AbortController().signal;

    const result = await inspectPair(client, 'brainA', 'brainB', pair, signal);

    expect(result.graphA).toBeNull();
    expect(result.graphB).toBeNull();
    expect(result.noteA).toBe('note');
    expect(result.noteB).toBe('note');
    expect(result.failures).toEqual([
      { side: 'A', kind: 'graph', thoughtId: 'th-a-1', error: expect.any(Error) },
      { side: 'B', kind: 'graph', thoughtId: 'th-b-1', error: expect.any(Error) },
    ]);
  });

  it('makes no fetch calls when the signal is already aborted', async () => {
    const client = {
      fetchThoughtGraph: vi.fn(async () => ({})),
      fetchThoughtNote: vi.fn(async () => ''),
    } as unknown as DetailFetchClient;
    const controller = new AbortController();
    controller.abort();

    await expect(
      inspectPair(client, 'brainA', 'brainB', pair, controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(client.fetchThoughtGraph).not.toHaveBeenCalled();
    expect(client.fetchThoughtNote).not.toHaveBeenCalled();
  });
});
