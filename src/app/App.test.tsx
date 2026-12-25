import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { server } from '@/data/mocks/node.js';
import { LEGACY_API_BASE_URLS } from '@/lib/env.js';
import type { DuplicatePair, MatchFlags } from '@/domain/comparison/pair.js';

vi.mock('@tanstack/react-query-devtools', () => ({
  ReactQueryDevtools: () => null,
}));

vi.mock('@/lib/toast', () => ({ showNotification: vi.fn() }));

const samplePair: DuplicatePair = {
  id: 'pair-1',
  name: 'Artificial Intelligence',
  brainAId: 'brain-alpha-001',
  brainBId: 'brain-beta-002',
  status: 'pending',
  matchFlags: {
    identical_name: true,
    same_label: true,
    same_note: false,
    same_graph: false,
    exact_all: false,
    subset_match: false,
    a_subset_of_b: false,
    b_subset_of_a: false,
  } as MatchFlags,
  thoughtA: {
    id: 'th-a-101',
    name: 'Artificial Intelligence',
    label: 'Core Tech',
    note: 'AI notes',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
  thoughtB: {
    id: 'th-b-201',
    name: 'Artificial Intelligence',
    label: 'Core Tech',
    note: 'AI notes',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
};

const defaultConfig = {
  baseUrl: LEGACY_API_BASE_URLS[0]!,
  apiKey: '',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

async function loadAppModules() {
  const [{ App }, { useUIStore }, { useConfigStore }, { useScanStore }] = await Promise.all([
    import('./App'),
    import('@/state/uiStore'),
    import('@/state/configStore'),
    import('@/state/scanStore'),
  ]);

  useConfigStore.setState({ config: defaultConfig, availableBrains: [] });
  useScanStore.getState().reset();
  useUIStore.setState({
    configModalOpen: false,
    compareModalOpen: false,
    mergeModalOpen: false,
    mergePairId: null,
    confirmModalOpen: false,
    activePairId: null,
  });

  return { App, useUIStore, useConfigStore, useScanStore };
}

/**
 * Renders the app and drains pending lazy-chunk resolutions (React Query
 * devtools, lazy modals) inside `act`, so no "suspended resource finished
 * loading inside a test" warning leaks between assertions.
 */
async function renderApp(app: ReactElement) {
  render(app);
  await act(async () => {});
}

beforeEach(() => {
  vi.clearAllMocks();
  server.listen({ onUnhandledFrame: 'bypass' });
});

afterEach(async () => {
  server.resetHandlers();
  server.close();
  const { useConfigStore } = await import('@/state/configStore');
  useConfigStore.getState().stopApiPolling();
  // Unregister path mocks registered by individual tests (no-ops otherwise),
  // then reset the module registry so the next test starts fresh even if a
  // previous assertion threw before inline cleanup could run.
  vi.doUnmock('@/features/config/ConfigModal');
  vi.doUnmock('@/features/compare/MergeModal');
  vi.resetModules();
  vi.restoreAllMocks();
});

describe('App lazy modals', () => {
  it('renders the app shell with no dialogs open initially', async () => {
    const { App } = await loadAppModules();
    await renderApp(<App />);

    expect(screen.getByText('TheBrain 15 Deduplicator')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lazy-loads ConfigModal on open and discards unsaved edits on reopen', async () => {
    const { App } = await loadAppModules();
    await renderApp(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Configure' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('TheBrain 15 Local API Settings');

    const baseUrlInput = screen.getByPlaceholderText('/api/v2') as HTMLInputElement;
    expect(baseUrlInput.value).toBe(defaultConfig.baseUrl);
    fireEvent.change(baseUrlInput, { target: { value: 'http://unsaved.local/api' } });
    expect(baseUrlInput.value).toBe('http://unsaved.local/api');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Configure' }));
    await screen.findByRole('dialog');
    expect((screen.getByPlaceholderText('/api/v2') as HTMLInputElement).value).toBe(
      defaultConfig.baseUrl
    );
  });

  it('lazy-loads ComparisonModal and stacked MergeModal when opened via UI store', async () => {
    const { App, useUIStore, useScanStore } = await loadAppModules();
    act(() => {
      useScanStore.setState({ rawPairs: [samplePair] });
    });

    await renderApp(<App />);

    act(() => {
      useUIStore.getState().setCompareModalOpen(true, samplePair.id);
    });

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
    expect(screen.getByText('Thought Name Comparison')).toBeDefined();

    act(() => {
      useUIStore.getState().setMergeModalOpen(true, samplePair.id);
    });

    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(2);
    });
    expect(screen.getByText('Merge Strategy Preview')).toBeDefined();
  });

  it('shows ModalLoadingFallback while a lazy modal chunk is loading', async () => {
    let resolveModal!: (mod: { ConfigModal: () => React.ReactNode }) => void;
    vi.doMock(
      '@/features/config/ConfigModal',
      () =>
        new Promise<{ ConfigModal: () => React.ReactNode }>((resolve) => {
          resolveModal = resolve;
        })
    );

    const { App } = await loadAppModules();
    await renderApp(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Configure' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Loading settings…');

    act(() => {
      resolveModal({ ConfigModal: () => <div role="dialog">Mock Settings</div> });
    });
    expect((await screen.findByRole('dialog')).textContent).toContain('Mock Settings');
  });

  it('isolates chunk load failure in ModalErrorBoundary without unmounting App or sibling modals', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.doMock('@/features/compare/MergeModal', () =>
      Promise.reject(new Error('Failed to fetch dynamically imported module'))
    );

    const { App, useUIStore, useScanStore } = await loadAppModules();
    act(() => {
      useScanStore.setState({ rawPairs: [samplePair] });
    });

    await renderApp(<App />);

    act(() => {
      useUIStore.getState().setCompareModalOpen(true, samplePair.id);
    });
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeDefined();
    });

    act(() => {
      useUIStore.getState().setMergeModalOpen(true, samplePair.id);
    });

    const alert = await screen.findByRole('alertdialog');
    expect(alert.textContent).toContain('Failed to load dialog');
    // App shell and sibling ComparisonModal remain mounted.
    expect(screen.getByText('TheBrain 15 Deduplicator')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(useUIStore.getState().mergeModalOpen).toBe(false);
  });
});
