'use client';

type OpenActivateColor = 'indigo' | 'teal';

interface OpenActivateButtonProps {
  /** Accent color (indigo = Brain A, teal = Brain B). Drives the border/bg/
   *  text/hover Tailwind classes; kept verbatim so existing selectors that
   *  match `indigo-600/20` / `teal-600/20` continue to work. */
  color: OpenActivateColor;
  disabled: boolean;
  pending: boolean;
  onClick: () => void;
}

/** Small "Open & Activate" trigger button shared by both comparison sides. */
export function OpenActivateButton({ color, disabled, pending, onClick }: OpenActivateButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-busy={pending}
      className={`flex items-center gap-1.5 rounded border border-${color}-500/30 bg-${color}-600/20 px-2.5 py-1 text-xs text-${color}-300 transition hover:bg-${color}-600/30 disabled:cursor-not-allowed disabled:opacity-50`}
      title="Open Brain & Activate Thought in TheBrain App"
    >
      {pending ? 'Opening…' : 'Open & Activate'}
    </button>
  );
}
