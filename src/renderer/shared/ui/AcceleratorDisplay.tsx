import * as React from 'react';

interface AcceleratorDisplayProps {
  parts: string[];
  platform?: string;
}

const keycapClass = [
  'inline-flex items-center justify-center',
  'h-[18px] min-w-[18px] px-[3px]',
  'rounded-[3px] border border-current/20',
  'bg-muted/15',
  'text-[length:var(--ui-font-size-11px)] font-mono font-medium leading-none',
].join(' ');

const toDisplayItems = (parts: string[]): Array<{ key: string; part: string }> => {
  const counts = new Map<string, number>();
  return parts.map(part => {
    const count = (counts.get(part) ?? 0) + 1;
    counts.set(part, count);
    return {
      key: `${part}-${count}`,
      part,
    };
  });
};

export const AcceleratorDisplay: React.FC<AcceleratorDisplayProps> = ({
  parts,
  platform = 'darwin',
}) => {
  if (!parts || parts.length === 0) return null;

  const isMac = platform === 'darwin';
  const displayItems = toDisplayItems(parts);

  return (
    <span className="inline-flex items-center gap-px align-middle">
      {displayItems.map(({ key, part }, i) => (
        <React.Fragment key={key}>
          {i > 0 && !isMac ? (
            <span className="text-[length:var(--ui-font-size-9px)] text-muted-foreground/60">+</span>
          ) : null}
          <kbd className={keycapClass}>{part}</kbd>
        </React.Fragment>
      ))}
    </span>
  );
};
