'use client';

import type { Attachment } from '@/domain/thought/thought.js';

interface ThoughtAttachmentsProps {
  attachments: Attachment[];
}

/** Renders a duplicate thought's attached files. */
export function ThoughtAttachments({ attachments }: ThoughtAttachmentsProps) {
  if (!attachments || attachments.length === 0) {
    return <p className="text-slate-500 italic">No attached files.</p>;
  }
  return (
    <div className="space-y-1 text-xs">
      {attachments.map((att, index) => (
        <div
          key={`att-${index}`}
          className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/80 p-1.5"
        >
          <span className="flex items-center gap-1.5 truncate font-mono text-slate-300">
            {att.name}
          </span>
          <span className="font-mono text-[10px] text-slate-500">{att.size || 'Size N/A'}</span>
        </div>
      ))}
    </div>
  );
}
