'use client';

import * as React from 'react';
import { useConfigStore } from '@/state/configStore';
import { useUIStore } from '@/state/uiStore';
import { showNotification } from '@/lib/toast';
import { Activity, Settings, X } from 'lucide-react';

interface ConfigModalProps {
  open: boolean;
  onClose: () => void;
}

export function ConfigModal({ open, onClose }: ConfigModalProps) {
  if (!open) return null;
  return <ConfigModalForm onClose={onClose} />;
}

function ConfigModalForm({ onClose }: { onClose: () => void }) {
  const { config, setConfig, saveConfig, loadBrains, testApiConnection } = useConfigStore();
  const isDemoActive = useUIStore((state) => state.isDemoActive);
  const [baseUrl, setBaseUrl] = React.useState<string>(config.baseUrl);
  const [apiKey, setApiKey] = React.useState<string>(config.apiKey || '');
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSave = async () => {
    if (isDemoActive) return;
    setIsSaving(true);
    try {
      setConfig({ baseUrl, apiKey }); // must precede loadBrains (store-driven fetch)
      saveConfig();
      try {
        await loadBrains();
        showNotification('Settings Saved', 'Configuration saved and brains refreshed.', 'success');
      } catch {
        // Non-fatal: config is persisted even if brain discovery fails.
        showNotification(
          'Settings Saved',
          'Configuration saved, but brain discovery failed.',
          'error'
        );
      }
      onClose();
    } catch {
      showNotification('Save Failed', 'Invalid configuration.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (isDemoActive) return;
    try {
      await testApiConnection({ baseUrl, apiKey });
      showNotification('Connection Test', 'Successfully reached the API endpoint.', 'success');
    } catch {
      showNotification('Connection Failed', 'Unable to reach the API endpoint.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:p-6">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="config-modal-title"
        tabIndex={-1}
        className="w-full max-w-lg space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 text-indigo-400">
            <Settings className="h-5 w-5" />
            <h3 className="text-sm font-semibold text-slate-100" id="config-modal-title">
              TheBrain 15 Local API Settings
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <span className="mb-1 block font-medium text-slate-300">API Base Endpoint URL</span>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="/api/v2"
              disabled={isDemoActive}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-slate-200 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              Proxied local (recommended): /api/v2 for the current API or /api for v1 on older
              builds. The dev/prod server forwards to THEBRAIN_PROXY_TARGET (default
              localhost:11522).
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              Absolute URLs call TheBrain directly and are blocked by CORS unless the desktop app
              allows your origin.
            </p>
          </div>

          <div>
            <span className="mb-1 block font-medium text-slate-300">Bearer API Key / Token</span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Enter Bearer token if required..."
              disabled={isDemoActive}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-slate-200 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="space-y-1">
            <p className="mt-1 text-[10px] text-slate-500">
              Brains are discovered automatically when you save.
            </p>
          </div>

          {isDemoActive && (
            <p className="mt-1 text-[10px] text-rose-400">
              Demo mode is active — API settings cannot be changed. Exit demo mode to modify
              endpoint settings.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            onClick={handleTest}
            disabled={isDemoActive}
            className="flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Test Endpoint</span>
          </button>

          <button
            onClick={handleSave}
            disabled={isSaving || isDemoActive}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
