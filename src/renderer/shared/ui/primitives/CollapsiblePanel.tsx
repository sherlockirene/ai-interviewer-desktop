import type React from 'react';

export interface CollapsiblePanelProps {
  title: string;
  /** Controlled open state - component is fully controlled, no internal state */
  isOpen: boolean;
  /** Callback when toggle button is clicked */
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
}

export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  title,
  isOpen,
  onToggle,
  children,
  className,
}) => {
  const panelClassName = ['space-y-2', className].filter(Boolean).join(' ');

  return (
    <div className={panelClassName} data-collapsible-panel>
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between px-0 py-1.5 text-left text-[var(--ui-text-primary)] transition-colors hover:text-[var(--ui-text-primary)]"
      >
        <span className="font-medium text-[var(--ui-text-primary)]">
          {title}
        </span>
        <span
          className={`text-[var(--ui-text-secondary)] transition-transform ${isOpen ? 'rotate-180' : ''}`}
        >
          ▼
        </span>
      </button>

      {isOpen && (
        <div className="text-[var(--ui-text-primary)]">{children}</div>
      )}
    </div>
  );
};
