'use client';
import * as React from 'react';

import { Providers } from './providers';
import { AppShell } from './AppShell';
import { ScanPanel } from '@/features/scan/ScanPanel';
import { ResultsList } from '@/features/results/ResultsList';
import { ConfirmationModal } from '@/components/ui/confirmation-modal';
import { NavigationQueue } from '@/data/api/thebrain/navigation/index.js';
import { createTheBrainClientForMode } from '@/data/api/thebrain/index.js';
import { ScanControllerProvider } from '@/features/scan/ScanControllerContext';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';
import { ModalErrorBoundary, ModalLoadingFallback } from './ModalErrorBoundary';

const ComparisonModal = React.lazy(() =>
  import('@/features/compare/ComparisonModal').then((m) => ({ default: m.ComparisonModal }))
);
const MergeModal = React.lazy(() =>
  import('@/features/compare/MergeModal').then((m) => ({ default: m.MergeModal }))
);
const ConfigModal = React.lazy(() =>
  import('@/features/config/ConfigModal').then((m) => ({ default: m.ConfigModal }))
);

function renderLazyModal(
  open: boolean,
  onClose: () => void,
  loadingLabel: string,
  node: React.ReactNode
) {
  if (!open) return null;
  return (
    <ModalErrorBoundary onClose={onClose}>
      <React.Suspense fallback={<ModalLoadingFallback label={loadingLabel} />}>
        {node}
      </React.Suspense>
    </ModalErrorBoundary>
  );
}

export function App() {
  const {
    compareModalOpen,
    setCompareModalOpen,
    mergeModalOpen,
    setMergeModalOpen,
    configModalOpen,
    setConfigModalOpen,
    confirmModalOpen,
    confirmTitle,
    confirmMessage,
    onConfirm,
    setConfirmModal,
  } = useUIStore();
  const baseUrl = useConfigStore((state) => state.config.baseUrl);
  const apiKey = useConfigStore((state) => state.config.apiKey);
  const isDemoActive = useUIStore((state) => state.isDemoActive);

  // Instantiate the Brain API client once. Rebuilt when demo toggles or the
  // configured endpoint/key changes so navigation routes through
  // DEMO_BASE_URL while demo is active.
  const client = React.useMemo(
    () =>
      createTheBrainClientForMode({
        config: { baseUrl, apiKey },
        isDemoActive,
      }),
    [baseUrl, apiKey, isDemoActive]
  );

  const { getAppState, openBrain, activateThought } = client;

  // Instantiate the NavigationQueue once with the client endpoints
  const navQueue = React.useMemo(
    () => new NavigationQueue({ getAppState, openBrain, activateThought }),
    [getAppState, openBrain, activateThought]
  );

  return (
    <Providers>
      <AppShell>
        <ScanControllerProvider>
          <ScanPanel />
          <ResultsList />
        </ScanControllerProvider>
        {renderLazyModal(
          compareModalOpen,
          () => setCompareModalOpen(false, null),
          'Loading comparison…',
          <ComparisonModal
            open={compareModalOpen}
            onClose={() => setCompareModalOpen(false, null)}
            navQueue={navQueue}
          />
        )}
        {renderLazyModal(
          mergeModalOpen,
          () => setMergeModalOpen(false),
          'Loading merge confirmation…',
          <MergeModal open={mergeModalOpen} onClose={() => setMergeModalOpen(false)} />
        )}
        {renderLazyModal(
          configModalOpen,
          () => setConfigModalOpen(false),
          'Loading settings…',
          <ConfigModal open={configModalOpen} onClose={() => setConfigModalOpen(false)} />
        )}
        <ConfirmationModal
          open={confirmModalOpen}
          title={confirmTitle}
          message={confirmMessage}
          onConfirm={onConfirm ?? (() => {})}
          onCancel={() => setConfirmModal(false, '', '', () => {})}
        />
      </AppShell>
    </Providers>
  );
}
