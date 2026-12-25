import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useDeleteThought } from './useDeleteThought';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import type { DuplicatePair, MatchFlags } from '@/domain/comparison/pair.js';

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

const { mockDeleteThought, mockShowNotification } = vi.hoisted(() => ({
  mockDeleteThought: vi.fn().mockResolvedValue({ success: true }),
  mockShowNotification: vi.fn(),
}));

vi.mock('@/data/api/thebrain/client.js', () => ({
  createTheBrainClient: vi.fn(() => ({
    deleteThought: mockDeleteThought,
  })),
}));

vi.mock('@/lib/toast', () => ({
  showNotification: mockShowNotification,
}));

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
    confirmModalOpen: false,
    confirmTitle: '',
    confirmMessage: '',
    onConfirm: null,
  });
  vi.clearAllMocks();
  mockDeleteThought.mockResolvedValue({ success: true });
});

afterEach(() => {
  useScanStore.getState().reset();
  useUIStore.setState({
    confirmModalOpen: false,
    confirmTitle: '',
    confirmMessage: '',
    onConfirm: null,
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
});
