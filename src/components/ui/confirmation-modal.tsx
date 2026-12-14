'use client';

import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ConfirmationModalProps {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({
  open,
  title,
  message,
  onConfirm,
  onCancel,
}: ConfirmationModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:p-6">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        tabIndex={-1}
        className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel();
        }}
      >
        <div className="flex items-center gap-3 text-amber-400">
          <TriangleAlert className="h-6 w-6" />
          <h3 id="confirm-modal-title" className="text-sm font-semibold text-slate-100">
            {title}
          </h3>
        </div>
        <p id="confirm-modal-msg" className="text-xs leading-relaxed text-slate-300">
          {message}
        </p>
        <div className="flex justify-end gap-3 pt-2">
          <Button
            id="confirm-modal-cancel"
            variant="secondary"
            size="sm"
            onClick={onCancel}
            className="px-3.5 py-1.5 text-xs"
          >
            Cancel
          </Button>
          <Button
            id="confirm-modal-ok"
            variant="destructive"
            size="sm"
            onClick={onConfirm}
            className="px-3.5 py-1.5 text-xs font-medium"
          >
            Confirm
          </Button>
        </div>
      </div>
    </div>
  );
}
