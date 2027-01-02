import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MergeModal } from './MergeModal';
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

function renderMerge() {
  return render(<MergeModal open={true} onClose={() => {}} />);
}

beforeEach(() => {
  useScanStore.getState().reset();
  useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [samplePair] });
  useUIStore.setState({
    isDemoActive: false,
    mergeModalOpen: true,
    mergePairId: 'pair-1',
    compareModalOpen: false,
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
    mergeModalOpen: false,
    mergePairId: null,
    compareModalOpen: false,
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

describe('MergeModal', () => {
  it('calls API deleteThought for the source thought and resolves the pair on confirm', async () => {
    renderMerge();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm & Merge/ }));
    });
    // Flush the async deleteThought resolution so resolvePair runs.
    await act(async () => {});

    expect(mockDeleteThought).toHaveBeenCalledTimes(1);
    expect(mockDeleteThought).toHaveBeenCalledWith('brain-beta-002', 'th-b-201');

    const resolvedPair = useScanStore.getState().rawPairs.find((p) => p.id === 'pair-1');
    expect(resolvedPair?.status).toBe('merged');

    expect(mockShowNotification).toHaveBeenCalledWith(
      'Merge Completed',
      expect.stringContaining('Artificial Intelligence'),
      'success'
    );

    expect(useUIStore.getState().mergeModalOpen).toBe(false);
  });

  describe('demo mode isolation', () => {
    beforeEach(() => {
      useUIStore.setState({ isDemoActive: true });
      useConfigStore.setState({ config: demoConfig });
    });

    it('routes merge delete through DEMO_BASE_URL with empty apiKey, not real config', async () => {
      renderMerge();
      fireEvent.click(screen.getByRole('button', { name: /Confirm & Merge/ }));

      expect(mockCreateTheBrainClientForMode).toHaveBeenCalledWith(
        expect.objectContaining({
          config: demoConfig,
          isDemoActive: true,
        })
      );
      expect(mockDeleteThought).toHaveBeenCalledWith('brain-beta-002', 'th-b-201');
    });
  });
});
