'use client';
import * as React from 'react';

import { Providers } from './providers';
import { AppShell } from './AppShell';
import { ScanPanel } from '@/features/scan/ScanPanel';
import { ResultsList } from '@/features/results/ResultsList';
import { ComparisonModal } from '@/features/compare/ComparisonModal';
import { MergeModal } from '@/features/compare/MergeModal';
import { ConfigModal } from '@/features/config/ConfigModal';
import { ConfirmationModal } from '@/components/ui/confirmation-modal';
import { NavigationQueue } from '@/data/api/thebrain/navigation.js';
import { createTheBrainClient } from '@/data/api/thebrain/client.js';
import { ScanControllerProvider } from '@/features/scan/ScanControllerContext';
import { useUIStore } from '@/state/uiStore';
import { useConfigStore } from '@/state/configStore';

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
  const { config } = useConfigStore();

  // Instantiate the Brain API client once
  const client = React.useMemo(
    () => createTheBrainClient({ baseUrl: config?.baseUrl ?? '', apiKey: config?.apiKey ?? '' }),
    [config?.baseUrl, config?.apiKey]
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
        <ComparisonModal
          open={compareModalOpen}
          onClose={() => setCompareModalOpen(false, null)}
          navQueue={navQueue}
        />
        <MergeModal open={mergeModalOpen} onClose={() => setMergeModalOpen(false)} />
        <ConfigModal open={configModalOpen} onClose={() => setConfigModalOpen(false)} />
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
