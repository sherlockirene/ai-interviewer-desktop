/** 中文：设置卡片和状态栏共用的本地模型操作按钮。 */
import type { ReactNode } from 'react';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';

/** 中文：下载、暂停、取消和删除在不同容器中保持相同的视觉层级。 */
export type LocalModelActionButtonVariant = 'primary' | 'secondary' | 'quiet';

/** 中文：动作身份用于稳定测试、自动化和无障碍检查。 */
export type LocalModelActionButtonAction =
  | 'download'
  | 'resume'
  | 'pause'
  | 'cancel'
  | 'retry'
  | 'delete';

export interface LocalModelActionButtonProps {
  /** 中文：当前模型操作的稳定身份。 */
  action: LocalModelActionButtonAction;
  /** 中文：按钮内显示的本地化操作文案。 */
  label: string;
  /** 中文：可选的更完整读屏名称，用于区分多个模型任务。 */
  ariaLabel?: string;
  /** 中文：主操作、次操作或不强调的取消操作。 */
  variant: LocalModelActionButtonVariant;
  /** 中文：常规卡片尺寸或状态栏详情中的紧凑尺寸。 */
  size: 'regular' | 'compact';
  /** 中文：与操作含义一致的可选图标。 */
  icon?: ReactNode;
  /** 中文：阻止当前运行环境不支持的模型操作。 */
  disabled?: boolean;
  /** 中文：只提交部署动作意图，模型管理由上层共享客户端处理。 */
  onClick: () => void;
}

/** 中文：共享主题色、焦点态和动作层级，避免卡片与任务栏各自造样式。 */
export function LocalModelActionButton({
  action,
  label,
  ariaLabel,
  variant,
  size,
  icon,
  disabled = false,
  onClick,
}: LocalModelActionButtonProps) {
  return (
    <UtilityActionButton
      variant={variant}
      size={size}
      icon={icon}
      data-destructive={action === 'delete' || undefined}
      aria-label={ariaLabel}
      className={`local-model-action local-model-action--${variant} local-model-action--${size}`}
      data-local-model-action={action}
      disabled={disabled}
      onClick={onClick}
    >
      <span>{label}</span>
    </UtilityActionButton>
  );
}
