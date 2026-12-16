/** 中文：所有信息模块共用的操作按钮，只报告动作身份。 */
import {
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';
import type { CardAction } from './capabilityCardTypes';
import { useCapabilityPending } from './useCapabilityCardActions';

const ICONS = {
  copy: Copy,
  download: Download,
  external: ExternalLink,
  pause: Pause,
  edit: Pencil,
  play: Play,
  refresh: RefreshCw,
  stop: Square,
  trash: Trash2,
};

export interface CapabilityCardActionProps {
  /** 中文：已经过业务策略筛选的操作。 */
  action: CardAction;
  /** 中文：字段旁的紧凑操作以图标显示，保留可访问名称。 */
  compact?: boolean;
  /** 中文：是否作为底部菜单项显示。 */
  menuItem?: boolean;
  /** 中文：上报原动作，不解析 Provider 或字段含义。 */
  onAction: (actionId: string) => void;
}

export function CapabilityCardAction({
  action,
  compact,
  menuItem,
  onAction,
}: CapabilityCardActionProps) {
  const pending = useCapabilityPending().has(action.id) || action.pending;
  const Icon = pending
    ? LoaderCircle
    : action.icon
      ? ICONS[action.icon]
      : undefined;
  return (
    <UtilityActionButton
      variant={action.variant}
      pending={pending}
      iconOnly={compact && Boolean(Icon)}
      icon={Icon ? <Icon size={14} strokeWidth={1.8} /> : undefined}
      role={menuItem ? 'menuitem' : undefined}
      className={`capability-action capability-action--${action.variant}`}
      data-destructive={action.destructive || undefined}
      data-testid={action.testId}
      data-action-id={action.id}
      data-compact={compact || undefined}
      aria-label={action.label}
      title={compact ? action.label : undefined}
      aria-busy={pending || undefined}
      disabled={action.disabled || pending}
      onClick={() => onAction(action.id)}
    >
      {!compact || !Icon ? <span>{action.label}</span> : null}
    </UtilityActionButton>
  );
}
