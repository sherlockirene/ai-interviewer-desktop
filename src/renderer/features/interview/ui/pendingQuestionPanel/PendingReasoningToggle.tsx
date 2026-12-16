// 紧凑思考状态按钮：只呈现能力投影，不读取模型、设置或执行请求。
import { Brain, LockKeyhole } from 'lucide-react';
import { useId } from 'react';

export interface PendingReasoningToggleProps {
  label: string;
  compactLabel: string;
  fixedLabel?: string;
  supported: boolean;
  enabled: boolean;
  fixed: boolean;
  hint?: string;
  onToggle?: () => void;
}

/** 固定状态只禁用操作，不降低已开启状态的主题色可读性。 */
export const PendingReasoningToggle = ({
  label,
  compactLabel,
  fixedLabel,
  supported,
  enabled,
  fixed,
  hint,
  onToggle,
}: PendingReasoningToggleProps) => {
  const active = supported && enabled;
  const accessibleLabel = fixed ? (fixedLabel ?? label) : label;
  const disabled = fixed || !supported;
  const tooltipText = hint ?? (fixed ? accessibleLabel : undefined);
  const tooltipId = useId();

  return (
    <span
      className="group relative inline-flex shrink-0"
      data-testid="ai-reasoning-toggle-tooltip-trigger"
      tabIndex={disabled && tooltipText ? 0 : undefined}
      role={disabled && tooltipText ? 'group' : undefined}
      aria-label={disabled && tooltipText ? accessibleLabel : undefined}
      aria-describedby={tooltipText ? tooltipId : undefined}
    >
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        aria-label={accessibleLabel}
        aria-pressed={supported ? enabled : undefined}
        aria-describedby={tooltipText ? tooltipId : undefined}
        data-testid="ai-reasoning-toggle"
        className={[
          'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[length:var(--ui-font-size-11px)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)]',
          active
            ? 'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)]'
            : 'text-[color:var(--ui-text-primary)]',
          !supported
            ? 'cursor-not-allowed opacity-40'
            : fixed
              ? 'cursor-default'
              : active
                ? 'hover:bg-[var(--ui-action-hover)]'
                : 'hover:bg-muted/50',
        ].join(' ')}
      >
        <Brain size={12} aria-hidden="true" />
        <span>{compactLabel}</span>
        {fixed ? (
          <span
            data-reasoning-lock=""
            aria-hidden="true"
            className="inline-flex shrink-0"
          >
            <LockKeyhole size={10} />
          </span>
        ) : null}
      </button>
      {tooltipText ? (
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-1.5 w-max max-w-64 -translate-x-1/2 whitespace-normal rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-popover)] px-2.5 py-1.5 text-center text-[length:var(--ui-font-size-10px)] leading-4 text-[color:var(--ui-text-primary)] opacity-0 shadow-[var(--ui-panel-shadow)] transition-[opacity,visibility] duration-150 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
        >
          {tooltipText}
        </span>
      ) : null}
    </span>
  );
};
