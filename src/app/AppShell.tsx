'use client';

import * as React from 'react';
import { BrainCircuit } from 'lucide-react';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-950 font-sans text-slate-200 antialiased">
      <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-600/20 font-bold text-indigo-400">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <h1 className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-100">
              TheBrain 15 Deduplicator
              <span className="rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 font-mono text-xs text-indigo-400">
                v2.0
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              Cross-Brain Thought Alignment & Duplicate Resolution
            </p>
          </div>
        </div>
      </header>
      <main className="flex flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
