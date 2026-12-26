'use client';

interface ThoughtRelationsProps {
  parents: Array<{ name: string }>;
  children: Array<{ name: string }>;
  jumps: Array<{ name: string }>;
  siblings: Array<{ name: string }>;
}

/** Renders a duplicate thought's related thoughts (parents/children/jumps/siblings). */
export function ThoughtRelations({ parents, children, jumps, siblings }: ThoughtRelationsProps) {
  const renderItems = (title: string, items: Array<{ name: string }>, color: string) => {
    if (!items || items.length === 0) return '';
    return items.map((item, index) => (
      <div
        key={`${title}-${index}`}
        className="my-1 flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/80 p-1.5"
      >
        <span className="text-xs font-medium text-slate-200">{item.name}</span>
        <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${color}`}>{title}</span>
      </div>
    ));
  };

  const hasRelations =
    parents.length > 0 || children.length > 0 || jumps.length > 0 || siblings.length > 0;
  if (!hasRelations) {
    return (
      <p className="text-xs text-slate-500 italic">
        No related thoughts (parents, children, jumps, or siblings).
      </p>
    );
  }

  return (
    <div className="space-y-1.5 text-xs">
      {renderItems(
        'Parent',
        parents,
        'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
      )}
      {renderItems('Child', children, 'bg-teal-500/20 text-teal-300 border border-teal-500/30')}
      {renderItems('Jump', jumps, 'bg-purple-500/20 text-purple-300 border border-purple-500/30')}
      {renderItems(
        'Sibling',
        siblings,
        'bg-amber-500/20 text-amber-300 border border-amber-500/30'
      )}
    </div>
  );
}
