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
      className={ACCENT_CLASSES[color]}
      title="Open Brain & Activate Thought in TheBrain App"
    >
      {pending ? 'Opening…' : 'Open & Activate'}
    </button>
  );
}

/** Static, complete Tailwind tokens so the scanner emits each color's
 *  border/bg/text/hover classes. Dynamic interpolation (e.g. `bg-${color}-600/20`)
 *  is invisible to Tailwind's extractor and was dropping the teal rules in
 *  production CSS; keep these exact strings, including
 *  `disabled:cursor-not-allowed disabled:opacity-50`. Test selectors rely on
 *  the `indigo-600/20` / `teal-600/20` tokens, not the disabled modifiers. */
const ACCENT_CLASSES: Record<OpenActivateColor, string> = {
  indigo:
    'flex items-center gap-1.5 rounded border border-indigo-500/30 bg-indigo-600/20 px-2.5 py-1 text-xs text-indigo-300 transition hover:bg-indigo-600/30 disabled:cursor-not-allowed disabled:opacity-50',
  teal: 'flex items-center gap-1.5 rounded border border-teal-500/30 bg-teal-600/20 px-2.5 py-1 text-xs text-teal-300 transition hover:bg-teal-600/30 disabled:cursor-not-allowed disabled:opacity-50',
};
