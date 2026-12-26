import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ResultsList } from './ResultsList';
import { useScanStore } from '@/state/scanStore';
import { useUIStore } from '@/state/uiStore';
import { makeDuplicatePair } from '@/test/makeDuplicatePair.js';

const mockStartDemoMode = vi.fn();

vi.mock('@/features/scan/ScanControllerContext', () => ({
  useScanController: () => ({
    startDemoMode: mockStartDemoMode,
    isDemoStarting: false,
    isScanning: false,
  }),
}));
const samplePair = makeDuplicatePair();

beforeEach(() => {
  useScanStore.getState().reset();
  useUIStore.setState({ configModalOpen: false });
  vi.clearAllMocks();
});

afterEach(() => {
  useScanStore.getState().reset();
  useUIStore.setState({ configModalOpen: false });
});

describe('ResultsList empty state', () => {
  it('shows "No Duplicates Loaded" with quick actions when nothing has been scanned', () => {
    render(<ResultsList />);
    expect(screen.getByText('No Duplicates Loaded')).toBeDefined();
    expect(screen.getByRole('button', { name: /Load Demo Dataset/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Configure Local API/ })).toBeDefined();
  });

  it('opens the ConfigModal when "Configure Local API" is clicked', () => {
    render(<ResultsList />);
    fireEvent.click(screen.getByRole('button', { name: /Configure Local API/ }));
    expect(useUIStore.getState().configModalOpen).toBe(true);
  });

  it('triggers demo loading when "Load Demo Dataset" is clicked', () => {
    render(<ResultsList />);
    fireEvent.click(screen.getByRole('button', { name: /Load Demo Dataset/ }));
    expect(mockStartDemoMode).toHaveBeenCalled();
  });

  it('shows a filter-empty message when pairs exist but none match the filters', () => {
    useScanStore.setState({ rawPairs: [samplePair], filteredPairs: [] });
    render(<ResultsList />);
    expect(screen.getByText('No duplicate pairs match the current filters.')).toBeDefined();
    expect(screen.queryByText('No Duplicates Loaded')).toBeNull();
  });
});
