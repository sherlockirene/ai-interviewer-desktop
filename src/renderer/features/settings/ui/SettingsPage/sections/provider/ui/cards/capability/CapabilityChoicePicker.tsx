// 中文：能力卡片选项复用公共自定义选择器，保留完整字段意图。
import { useEffect, useRef, useState } from 'react';
import { DeviceSelect } from 'renderer/shared/ui/primitives/DeviceSelect';
import type { CardChoiceField } from './capabilityCardTypes';

/** 中文：提供卡片字段的键盘与弹层关闭行为。 */
export function CapabilityChoicePicker({
  field,
  onChange,
}: { field: CardChoiceField; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div
      ref={root}
      className="capability-choice-picker"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          setOpen(false);
          root.current
            ?.querySelector<HTMLButtonElement>('button[aria-haspopup]')
            ?.focus();
        } else if (
          open &&
          (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        ) {
          const options = Array.from(
            root.current?.querySelectorAll<HTMLButtonElement>(
              '[role="option"]:not(:disabled)'
            ) ?? []
          );
          if (!options.length) return;
          event.preventDefault();
          const current = options.indexOf(
            document.activeElement as HTMLButtonElement
          );
          const step = event.key === 'ArrowDown' ? 1 : -1;
          options[
            current < 0
              ? step > 0
                ? 0
                : options.length - 1
              : (current + step + options.length) % options.length
          ]?.focus();
        }
      }}
    >
      <DeviceSelect
        ariaLabel={field.label}
        options={field.options.map(option => ({
          id: option.value,
          label: option.label,
        }))}
        value={field.value}
        disabled={field.disabled}
        onChange={onChange}
        open={open}
        onOpenChange={setOpen}
      />
    </div>
  );
}
