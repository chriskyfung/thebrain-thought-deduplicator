import { create } from 'zustand';
import type { DuplicatePair, MatchCriteria, PairStatus } from '@/domain/comparison/pair.js';
import { matches } from '@/domain/comparison/criteria.js';

interface ScanState {
  isScanning: boolean;
  scanCancelled: boolean;
  progress: number;
  progressMsg: string;
  rawPairs: DuplicatePair[];
  filteredPairs: DuplicatePair[];
  stats: {
    totalAnalyzed: number;
    dupesFound: number;
    resolved: number;
  };
  criteria: MatchCriteria;
  searchQuery: string;
  expandedPairIds: string[];
  setScanning: (scanning: boolean) => void;
  setCancelled: (cancelled: boolean) => void;
  setProgress: (progress: number, msg: string) => void;
  setRawPairs: (pairs: DuplicatePair[], stats: ScanState['stats']) => void;
  setCriteria: (criteria: MatchCriteria) => void;
  setSearchQuery: (query: string) => void;
  applyFilters: () => void;
  togglePairExpanded: (pairId: string) => void;
  expandAllPairs: () => void;
  collapseAllPairs: () => void;
  resolvePair: (pairId: string, status: PairStatus) => void;
  reset: () => void;
}

export const useScanStore = create<ScanState>((set, get) => ({
  isScanning: false,
  scanCancelled: false,
  progress: 0,
  progressMsg: '',
  rawPairs: [],
  filteredPairs: [],
  stats: { totalAnalyzed: 0, dupesFound: 0, resolved: 0 },
  criteria: 'identical_name',
  searchQuery: '',
  expandedPairIds: [],
  setScanning: (scanning) => set({ isScanning: scanning }),
  setCancelled: (cancelled) => set({ scanCancelled: cancelled }),
  setProgress: (progress, msg) => set({ progress, progressMsg: msg }),
  setRawPairs: (pairs, stats) => {
    set({ rawPairs: pairs, stats });
    get().applyFilters();
  },
  setCriteria: (criteria) => {
    set({ criteria });
    get().applyFilters();
  },
  setSearchQuery: (query) => {
    set({ searchQuery: query });
    get().applyFilters();
  },
  applyFilters: () =>
    set((state) => {
      const query = state.searchQuery.toLowerCase();
      const filtered = state.rawPairs.filter((pair) => {
        if (pair.status !== 'pending') return false;
        if (query && !pair.name.toLowerCase().includes(query)) return false;
        return matches(pair.matchFlags, state.criteria);
      });
      return { filteredPairs: filtered };
    }),
  togglePairExpanded: (pairId) =>
    set((state) => ({
      expandedPairIds: state.expandedPairIds.includes(pairId)
        ? state.expandedPairIds.filter((id) => id !== pairId)
        : [...state.expandedPairIds, pairId],
    })),
  expandAllPairs: () =>
    set((state) => ({
      expandedPairIds: state.filteredPairs.map((p) => p.id),
    })),
  collapseAllPairs: () =>
    set({
      expandedPairIds: [],
    }),
  resolvePair: (pairId, status) => {
    set((state) => ({
      rawPairs: state.rawPairs.map((p) => (p.id === pairId ? { ...p, status } : p)),
      stats: {
        ...state.stats,
        resolved:
          state.rawPairs.filter((p) => p.id === pairId && status !== 'pending').length +
          state.rawPairs.filter((p) => p.id !== pairId && p.status !== 'pending').length,
      },
    }));
    get().applyFilters();
  },
  reset: () =>
    set({
      isScanning: false,
      scanCancelled: false,
      progress: 0,
      progressMsg: '',
      rawPairs: [],
      filteredPairs: [],
      expandedPairIds: [],
      stats: { totalAnalyzed: 0, dupesFound: 0, resolved: 0 },
    }),
}));
