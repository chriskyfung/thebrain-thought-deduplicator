import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useDeleteThought } from './useDeleteThought';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import { makeDuplicatePair } from '@/test/makeDuplicatePair.js';

const samplePair = makeDuplicatePair();

const { mockDeleteThought, mockShowNotification } = vi.hoisted(() => ({
  mockDeleteThought: vi.fn().mockResolvedValue({ success: true }),
  mockShowNotification: vi.fn(),
}));

const demoConfig = {
  baseUrl: 'http://[IP_ADDRESS]:9999/api',
  apiKey: 'sentinel-real-key',
  brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
  brainB: { id: 'brain-beta-002', label: 'Project Archives' },
};

vi.mock('@/data/api/thebrain/index.js', () => ({
  createTheBrainClientForMode: vi.fn(() => ({
    deleteThought: mockDeleteThought,
  })),
}));

vi.mock('@/lib/toast', () => ({
  showNotification: mockShowNotification,
}));

import { createTheBrainClientForMode } from '@/data/api/thebrain/index.js';

const mockCreateTheBrainClientForMode = vi.mocked(createTheBrainClientForMode);

function TestComponent() {
  const { deleteThought } = useDeleteThought();
  return (
    <div>
      <button onClick={() => deleteThought(samplePair, 'A')} id="btn-delete-a">
        Del Left (A)
      </button>
      <button onClick={() => deleteThought(samplePair, 'B')} id="btn-delete-b">
        Del Right (B)
      </button>
    </div>
  );
}

beforeEach(() => {
  useScanStore.getState().reset();
  useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
  useUIStore.setState({
    isDemoActive: false,
    confirmModalOpen: false,
    confirmTitle: '',
    confirmMessage: '',
    onConfirm: null,
  });
  useConfigStore.setState({
    config: {
      baseUrl: 'http://localhost:11522',
      apiKey: '',
      brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
      brainB: { id: 'brain-beta-002', label: 'Project Archives' },
    },
  });
  vi.clearAllMocks();
  mockDeleteThought.mockResolvedValue({ success: true });
});

afterEach(() => {
  useScanStore.getState().reset();
  useUIStore.setState({
    isDemoActive: false,
    confirmModalOpen: false,
    confirmTitle: '',
    confirmMessage: '',
    onConfirm: null,
  });
  useConfigStore.setState({
    config: {
      baseUrl: 'http://localhost:11522',
      apiKey: '',
      brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
      brainB: { id: 'brain-beta-002', label: 'Project Archives' },
    },
  });
});

describe('useDeleteThought', () => {
  it('opens confirmation modal with correct title and message when Del Left (A) is clicked', () => {
    render(<TestComponent />);
    fireEvent.click(screen.getByRole('button', { name: 'Del Left (A)' }));

    const ui = useUIStore.getState();
    expect(ui.confirmModalOpen).toBe(true);
    expect(ui.confirmTitle).toBe('Confirm Deletion');
    expect(ui.confirmMessage).toContain('Artificial Intelligence');
    expect(ui.confirmMessage).toContain('Main Knowledge Base');
    expect(ui.onConfirm).toBeInstanceOf(Function);
  });

  it('opens confirmation modal with correct title and message when Del Right (B) is clicked', () => {
    render(<TestComponent />);
    fireEvent.click(screen.getByRole('button', { name: 'Del Right (B)' }));

    const ui = useUIStore.getState();
    expect(ui.confirmModalOpen).toBe(true);
    expect(ui.confirmTitle).toBe('Confirm Deletion');
    expect(ui.confirmMessage).toContain('Artificial Intelligence');
    expect(ui.confirmMessage).toContain('Project Archives');
    expect(ui.onConfirm).toBeInstanceOf(Function);
  });

  it('calls API deleteThought and updates local state on confirm (side A)', async () => {
    render(<TestComponent />);
    fireEvent.click(screen.getByRole('button', { name: 'Del Left (A)' }));

    const { onConfirm } = useUIStore.getState();
    expect(onConfirm).toBeInstanceOf(Function);

    await act(async () => {
      onConfirm!();
    });

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);
    expect(mockDeleteThought).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('deleted_a');

    expect(mockShowNotification).toHaveBeenCalledWith(
      'Thought Deleted',
      'Deleted "Artificial Intelligence" successfully.',
      'success'
    );

    expect(useUIStore.getState().confirmModalOpen).toBe(false);
  });

  it('calls API deleteThought and updates local state on confirm (side B)', async () => {
    render(<TestComponent />);
    fireEvent.click(screen.getByRole('button', { name: 'Del Right (B)' }));

    const { onConfirm } = useUIStore.getState();
    await act(async () => {
      onConfirm!();
    });

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);
    expect(mockDeleteThought).toHaveBeenCalledWith('brain-beta-002', 'th-b-201');

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('deleted_b');

    expect(mockShowNotification).toHaveBeenCalledWith(
      'Thought Deleted',
      'Deleted "Artificial Intelligence" successfully.',
      'success'
    );
    expect(useUIStore.getState().confirmModalOpen).toBe(false);
  });

  it('shows error toast when API deleteThought fails', async () => {
    mockDeleteThought.mockRejectedValue(new Error('API error'));

    render(<TestComponent />);
    fireEvent.click(screen.getByRole('button', { name: 'Del Left (A)' }));

    const { onConfirm } = useUIStore.getState();
    await act(async () => {
      onConfirm!();
    });

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('pending');

    expect(mockShowNotification).toHaveBeenCalledWith(
      'Deletion Failed',
      'API failed to delete the requested thought.',
      'error'
    );

    expect(useUIStore.getState().confirmModalOpen).toBe(false);
  });

  it('closes confirmation modal in finally block even on error', async () => {
    mockDeleteThought.mockRejectedValue(new Error('API error'));

    render(<TestComponent />);
    fireEvent.click(screen.getByRole('button', { name: 'Del Left (A)' }));

    const { onConfirm } = useUIStore.getState();
    await act(async () => {
      onConfirm!();
    });

    expect(useUIStore.getState().confirmModalOpen).toBe(false);
    expect(useUIStore.getState().confirmTitle).toBe('');
    expect(useUIStore.getState().confirmMessage).toBe('');
    expect(useUIStore.getState().onConfirm).toBeInstanceOf(Function);
  });

  describe('demo mode isolation', () => {
    beforeEach(() => {
      useUIStore.setState({ isDemoActive: true });
      useConfigStore.setState({ config: demoConfig });
    });

    it('routes delete through DEMO_BASE_URL with empty apiKey, not real config', async () => {
      render(<TestComponent />);
      fireEvent.click(screen.getByRole('button', { name: 'Del Left (A)' }));

      const { onConfirm } = useUIStore.getState();
      await act(async () => {
        onConfirm!();
      });

      expect(mockCreateTheBrainClientForMode).toHaveBeenCalledWith(
        expect.objectContaining({
          config: demoConfig,
          isDemoActive: true,
        })
      );
      // Factory routes demo → DEMO_BASE_URL, empty key
      expect(mockDeleteThought).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');
    });

    it('uses the click-time config/demo snapshot even if flipped before confirm', async () => {
      // Start non-demo with a real (custom) host, click delete, then flip to demo
      // before confirming. The factory must use the click-time snapshot.
      useUIStore.setState({ isDemoActive: false });
      useConfigStore.setState({
        config: {
          baseUrl: 'http://localhost:11522',
          apiKey: '',
          brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
          brainB: { id: 'brain-beta-002', label: 'Project Archives' },
        },
      });

      render(<TestComponent />);
      fireEvent.click(screen.getByRole('button', { name: 'Del Left (A)' }));

      // Flip flag + config after the click, before confirm.
      useUIStore.setState({ isDemoActive: true });
      useConfigStore.setState({ config: demoConfig });

      const { onConfirm } = useUIStore.getState();
      await act(async () => {
        onConfirm!();
      });

      expect(mockCreateTheBrainClientForMode).toHaveBeenLastCalledWith(
        expect.objectContaining({
          config: {
            baseUrl: 'http://localhost:11522',
            apiKey: '',
            brainA: { id: 'brain-alpha-001', label: 'Main Knowledge Base' },
            brainB: { id: 'brain-beta-002', label: 'Project Archives' },
          },
          isDemoActive: false,
        })
      );
      expect(mockDeleteThought).toHaveBeenCalledWith('brain-alpha-001', 'th-a-101');
    });
  });
});
