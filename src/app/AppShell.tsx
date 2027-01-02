'use client';

import * as React from 'react';
import { BrainCircuit, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUIStore } from '@/state/uiStore';
import { useScanStore } from '@/state/scanStore';

export function AppShell({ children }: { children: React.ReactNode }) {
  const mobileSidebarOpen = useUIStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const isScanning = useScanStore((state) => state.isScanning);
  const progress = useScanStore((state) => state.progress);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-950 font-sans text-slate-200 antialiased">
      <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/80 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Button
            asChild
            size="icon"
            variant="ghost"
            className="h-10 w-10 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none lg:hidden"
          >
            <button
              id="scan-panel-toggle"
              aria-expanded={mobileSidebarOpen}
              aria-controls="scan-panel"
              aria-label={
                mobileSidebarOpen
                  ? `Close scan settings${isScanning ? ', scan in progress ' + progress + '%' : ''}`
                  : `Open scan settings${isScanning ? ', scan in progress ' + progress + '%' : ''}`
              }
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            >
              {mobileSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </Button>
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-600/20 font-bold text-indigo-400">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div className="min-w-0 truncate">
              <h1 className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-100">
                <span className="min-w-0 truncate">TheBrain 15 Deduplicator</span>
                <span className="hidden rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 font-mono text-xs text-indigo-400 sm:inline-flex">
                  v2.0
                </span>
              </h1>
              <p className="hidden text-xs text-slate-400 sm:block">
                Cross-Brain Thought Alignment & Duplicate Resolution
              </p>
            </div>
          </div>
        </div>
      </header>
      {isScanning && (
        <div
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Scan progress"
          className="fixed inset-x-0 top-16 z-[21] h-1 shrink-0 lg:hidden"
        >
          <div
            className="h-full bg-indigo-500 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      <main className="flex flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
