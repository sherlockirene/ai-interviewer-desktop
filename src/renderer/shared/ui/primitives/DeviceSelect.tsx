// DeviceSelect：macOS 工具风格的自定义设备下拉。
// 相比原生 select，弹层由 React 渲染，可用 open 受控展开，
// 让宣传片/测试能完整呈现"展开 → 选中"的交互过程。
import { Check, ChevronDown } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

export interface DeviceSelectOption {
  id: string;
  label: string;
  /** 中文：冲突项不可选，原因提供给用户。 */
  disabled?: boolean;
  disabledReason?: string;
}

export interface DeviceSelectProps {
  options: DeviceSelectOption[];
  value: string | null;
  onChange: (id: string) => void;
  ariaLabel: string;
  /** 受控展开；未提供时组件内部管理开合。 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  placeholder?: string;
  /**
   * 弹层位置：bottom-start 在触发器下方展开（默认）；
   * top-end 在触发器左上方展开，供底部浮层场景避免遮挡下方内容。
   */
  placement?: 'bottom-start' | 'top-end';
  /** 触发器 data-testid，保持既有锚点兼容。 */
  testId?: string;
  className?: string;
  disabled?: boolean;
}

/** 中文：按当前显示宽度计算溢出距离，聚焦或悬停时展示完整设备名。 */
const setLabelScroll = (button: HTMLElement, active: boolean) => {
  const viewport = button.querySelector<HTMLElement>(
    '[data-device-label-viewport]'
  );
  const text = button.querySelector<HTMLElement>('[data-device-label-text]');
  if (!viewport || !text) return;
  const distance = active
    ? Math.max(0, text.scrollWidth - viewport.clientWidth)
    : 0;
  const reducedMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  text.style.transition =
    distance && !reducedMotion
      ? `transform ${Math.max(1.5, distance / 32)}s linear 0.5s`
      : 'none';
  text.style.transform = distance
    ? `translateX(-${distance}px)`
    : 'translateX(0px)';
};

/** 中文：限制设备名可见宽度，内容宽度用于计算实际溢出。 */
const DeviceLabel = ({ label }: { label: string }) => (
  <span
    data-device-label-viewport
    className="min-w-0 flex-1 overflow-hidden text-left"
  >
    <span
      data-device-label-text
      className="inline-block whitespace-nowrap"
      style={{ transform: 'translateX(0px)' }}
    >
      {label}
    </span>
  </span>
);

export const DeviceSelect: React.FC<DeviceSelectProps> = ({
  options,
  value,
  onChange,
  ariaLabel,
  open,
  onOpenChange,
  placeholder = '',
  placement = 'bottom-start',
  testId,
  className,
  disabled = false,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const selected = options.find(option => option.id === value) ?? null;

  return (
    <div className={`relative min-w-0 ${className ?? ''}`}>
      <button
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={disabled}
        title={selected?.label || placeholder}
        onMouseEnter={event => setLabelScroll(event.currentTarget, true)}
        onMouseLeave={event => setLabelScroll(event.currentTarget, false)}
        onFocus={event => setLabelScroll(event.currentTarget, true)}
        onBlur={event => setLabelScroll(event.currentTarget, false)}
        onClick={() => setOpen(!isOpen)}
        className="flex w-full items-center gap-1.5 rounded-md border border-border/60 bg-muted/20 px-2 py-1 text-xs text-foreground/90 transition-colors hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <DeviceLabel label={selected ? selected.label : placeholder} />
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        // biome-ignore lint/a11y/useSemanticElements: 原生 select 弹层无法受控展开，自定义 listbox 是本组件的目的
        <div
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          className={`absolute z-50 w-full min-w-[180px] overflow-hidden rounded-md border border-border/70 bg-[var(--ui-surface-popover)] py-1 shadow-[var(--ui-panel-shadow)] backdrop-blur-md ${
            placement === 'top-end'
              ? 'bottom-full right-0 mb-1'
              : 'left-0 top-full mt-1'
          }`}
        >
          {options.map(option => {
            const isSelected = option.id === value;
            return (
              <button
                key={option.id}
                type="button"
                // biome-ignore lint/a11y/useSemanticElements: 自定义 listbox 内的可点击选项，需保留按钮语义
                role="option"
                aria-selected={isSelected}
                data-device-option={option.id}
                disabled={option.disabled}
                title={option.disabledReason || option.label}
                onMouseEnter={event =>
                  setLabelScroll(event.currentTarget, true)
                }
                onMouseLeave={event =>
                  setLabelScroll(event.currentTarget, false)
                }
                onFocus={event => setLabelScroll(event.currentTarget, true)}
                onBlur={event => setLabelScroll(event.currentTarget, false)}
                onClick={() => {
                  onChange(option.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--ui-surface-raised)] disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected ? 'text-foreground' : 'text-foreground/80'
                }`}
              >
                <span className="flex h-3 w-3 shrink-0 items-center justify-center">
                  {isSelected && <Check className="h-3 w-3 text-primary" />}
                </span>
                <DeviceLabel label={option.label} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
