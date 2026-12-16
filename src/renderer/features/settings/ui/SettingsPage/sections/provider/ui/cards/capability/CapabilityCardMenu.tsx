/** 中文：低频动作统一收在底部菜单，回调保留卡片的精确目标。 */
import { MoreHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';
import { CapabilityCardAction } from './CapabilityCardAction';
import type { CardAction } from './capabilityCardTypes';

export interface CapabilityCardMenuProps {
  /** 中文：当前可见的操作，不重新推导移除或删除策略。 */
  actions: readonly CardAction[];
  /** 中文：更多按钮的本地化名称。 */
  label: string;
  /** 中文：转交精确动作身份。 */
  onAction: (actionId: string) => void;
}

export function CapabilityCardMenu({
  actions,
  label,
  onAction,
}: CapabilityCardMenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!actions.length) return null;
  return (
    <div
      className="capability-menu"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <UtilityActionButton
        className="capability-action capability-action--quiet"
        data-compact
        variant="quiet"
        iconOnly
        icon={<MoreHorizontal size={17} strokeWidth={1.8} />}
        buttonRef={trigger}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      />
      {open ? (
        <div className="capability-menu__panel" role="menu" aria-label={label}>
          {actions.map(action => (
            <CapabilityCardAction
              key={action.id}
              action={action}
              menuItem
              onAction={id => {
                onAction(id);
                setOpen(false);
                trigger.current?.focus();
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
