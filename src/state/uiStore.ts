import { create } from 'zustand';

interface UIState {
  configModalOpen: boolean;
  compareModalOpen: boolean;
  mergeModalOpen: boolean;
  mergePairId: string | null;
  confirmModalOpen: boolean;
  activePairId: string | null;
  confirmTitle: string;
  confirmMessage: string;
  onConfirm: (() => void) | null;
  isDemoActive: boolean;
  mobileSidebarOpen: boolean;
  setConfigModalOpen: (open: boolean) => void;
  setCompareModalOpen: (open: boolean, pairId: string | null) => void;
  setMergeModalOpen: (open: boolean, pairId?: string | null) => void;
  setConfirmModal: (open: boolean, title: string, message: string, onConfirm: () => void) => void;
  setActivePairId: (id: string | null) => void;
  setIsDemoActive: (v: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
}

export const useUIStore = create<UIState>((set) => ({
  configModalOpen: false,
  compareModalOpen: false,
  mergeModalOpen: false,
  mergePairId: null,
  confirmModalOpen: false,
  activePairId: null,
  confirmTitle: '',
  confirmMessage: '',
  onConfirm: null,
  isDemoActive: false,
  mobileSidebarOpen: false,
  setConfigModalOpen: (open) => set({ configModalOpen: open }),
  setCompareModalOpen: (open, pairId) => set({ compareModalOpen: open, activePairId: pairId }),
  setMergeModalOpen: (open, pairId) => set({ mergeModalOpen: open, mergePairId: pairId }),
  setConfirmModal: (open, title, message, onConfirm) =>
    set({ confirmModalOpen: open, confirmTitle: title, confirmMessage: message, onConfirm }),
  setActivePairId: (id) => set({ activePairId: id }),
  setIsDemoActive: (v) => set({ isDemoActive: v }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
}));
