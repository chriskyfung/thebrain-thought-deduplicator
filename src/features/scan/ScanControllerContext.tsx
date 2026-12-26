'use client';

import * as React from 'react';
import type { DiscoveryMode } from '@/domain/discovery/discovery.js';
import { useScanRun } from './useScanRun.js';
import { useDemoMode } from './useDemoMode.js';
import { useConfigStore } from '@/state/configStore';
import { useScanStore } from '@/state/scanStore';

interface ScanControllerValue {
  mode: DiscoveryMode;
  setMode: (v: DiscoveryMode) => void;
  query: string;
  setQuery: (v: string) => void;
  maxResults: number;
  setMaxResults: (v: number) => void;
  bfsDepth: number;
  setBfsDepth: (v: number) => void;
  sweepCharset: string;
  setSweepCharset: (v: string) => void;
  sweepDelay: number;
  setSweepDelay: (v: number) => void;
  sweepMaxResults: number;
  setSweepMaxResults: (v: number) => void;
  batchCharset: string;
  setBatchCharset: (v: string) => void;
  isDemoActive: boolean;
  isDemoStarting: boolean;
  toggleDemoMode: () => void;
  startDemoMode: () => Promise<void>;
  isScanning: boolean;
  progress: number;
  progressMsg: string;
  handleScan: () => void;
  handleCancel: () => void;
}

const ScanControllerContext = React.createContext<ScanControllerValue | null>(null);

export function useScanController() {
  const ctx = React.useContext(ScanControllerContext);
  if (!ctx) throw new Error('useScanController must be used within a ScanControllerProvider');
  return ctx;
}

export function ScanControllerProvider({ children }: { children: React.ReactNode }) {
  const {
    setBrain,
    setAvailableBrains,
    loadBrains,
    restoreConfig,
    startApiPolling,
    stopApiPolling,
  } = useConfigStore();

  const [mode, setMode] = React.useState<DiscoveryMode>('keyword');
  const [query, setQuery] = React.useState('');
  const [maxResults, setMaxResults] = React.useState(100);
  const [bfsDepth, setBfsDepth] = React.useState(2);
  const [sweepCharset, setSweepCharset] = React.useState('abcdefghijklmnopqrstuvwxyz0123456789');
  const [sweepDelay, setSweepDelay] = React.useState(0);
  const [sweepMaxResults, setSweepMaxResults] = React.useState(100);
  const [batchCharset, setBatchCharset] = React.useState('aeioust');

  const [isDemoActive, setIsDemoActive] = React.useState(false);

  const form = {
    mode,
    query,
    maxResults,
    bfsDepth,
    sweepCharset,
    sweepDelay,
    sweepMaxResults,
    batchCharset,
    isDemoActive: () => isDemoActive,
  };

  const { scan: triggerScan, handleScan, handleCancel } = useScanRun(form);

  const { isDemoStarting, toggleDemoMode, startDemoMode } = useDemoMode({
    isDemoActive,
    setIsDemoActive,
    scan: triggerScan,
    setBrain,
    setAvailableBrains,
    loadBrains,
    restoreConfig,
    startApiPolling,
    stopApiPolling,
  });

  const isScanning = useScanStore((state) => state.isScanning);
  const progress = useScanStore((state) => state.progress);
  const progressMsg = useScanStore((state) => state.progressMsg);

  const value: ScanControllerValue = {
    mode,
    setMode,
    query,
    setQuery,
    maxResults,
    setMaxResults,
    bfsDepth,
    setBfsDepth,
    sweepCharset,
    setSweepCharset,
    sweepDelay,
    setSweepDelay,
    sweepMaxResults,
    setSweepMaxResults,
    batchCharset,
    setBatchCharset,
    isDemoActive,
    isDemoStarting,
    toggleDemoMode,
    startDemoMode,
    isScanning,
    progress,
    progressMsg,
    handleScan,
    handleCancel,
  };

  return <ScanControllerContext.Provider value={value}>{children}</ScanControllerContext.Provider>;
}
