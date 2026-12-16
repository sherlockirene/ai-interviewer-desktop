/** 中文：卡片与任务详情共用的原生工具型按钮，仅负责外观和可访问交互。 */
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import './utilityActionButton.css';

export interface UtilityActionButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 中文：统一动作优先级，不根据业务动作名称推断。 */
  variant: 'primary' | 'secondary' | 'quiet';
  /** 中文：卡片常规尺寸或状态栏紧凑尺寸。 */
  size?: 'regular' | 'compact';
  /** 中文：展示侧提供的语义图标。 */
  icon?: ReactNode;
  /** 中文：字段邻近动作只显示图标，调用方必须提供可访问名称。 */
  iconOnly?: boolean;
  /** 中文：正在执行的操作禁止重复点击，状态仍由调用方管理。 */
  pending?: boolean;
  /** 中文：需要恢复焦点的菜单入口引用。 */
  buttonRef?: Ref<HTMLButtonElement>;
}
export function UtilityActionButton({
  variant,
  size = 'regular',
  icon,
  iconOnly,
  pending,
  disabled,
  className = '',
  children,
  buttonRef,
  ...attributes
}: UtilityActionButtonProps) {
  return (
    <button
      {...attributes}
      ref={buttonRef}
      type="button"
      className={`utility-action utility-action--${variant} utility-action--${size} ${className}`}
      data-icon-only={iconOnly || undefined}
      aria-busy={pending || attributes['aria-busy']}
      disabled={disabled || pending}
    >
      {icon ? (
        <span className="utility-action__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {!iconOnly ? children : null}
    </button>
  );
}
