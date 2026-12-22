'use client';

import * as React from 'react';
import { LoaderCircle, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

let nextErrorTitleId = 0;

interface ModalErrorBoundaryProps {
  children: React.ReactNode;
  onClose: () => void;
  onReload?: () => void;
}

interface ModalErrorBoundaryState {
  hasError: boolean;
}

/** Error boundary wrapping a lazy-loaded modal so chunk failures do not crash the app. */
export class ModalErrorBoundary extends React.Component<
  ModalErrorBoundaryProps,
  ModalErrorBoundaryState
> {
  private readonly titleId = `modal-error-title-${++nextErrorTitleId}`;

  constructor(props: ModalErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ModalErrorBoundaryState {
    return { hasError: true };
  }

  private handleClose = () => {
    this.setState({ hasError: false });
    this.props.onClose();
  };

  private handleReload = () => {
    if (this.props.onReload) {
      this.props.onReload();
    } else {
      window.location.reload();
    }
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:p-6">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={this.titleId}
          tabIndex={-1}
          className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
          onKeyDown={(e) => {
            if (e.key === 'Escape') this.handleClose();
          }}
        >
          <div className="flex items-center gap-3 text-amber-400">
            <TriangleAlert className="h-6 w-6 shrink-0" />
            <h3 id={this.titleId} className="text-sm font-semibold text-slate-100">
              Failed to load dialog
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            This dialog could not be loaded, often because the app was updated or the network was
            interrupted. Reload the page to fetch the latest version, or close to continue.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" size="sm" onClick={this.handleClose}>
              Close
            </Button>
            <Button size="sm" onClick={this.handleReload}>
              Reload
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

/** Loading indicator shown while a lazy modal chunk is being fetched. */
export function ModalLoadingFallback({ label = 'Loading dialog…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:p-6">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900 px-5 py-4 text-xs text-slate-300 shadow-2xl"
      >
        <LoaderCircle className="h-4 w-4 animate-spin text-indigo-400" />
        <span>{label}</span>
      </div>
    </div>
  );
}
