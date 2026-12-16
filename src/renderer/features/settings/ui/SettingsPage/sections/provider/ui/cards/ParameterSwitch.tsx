// 中文：Storybook 参数弹窗复用的原生语义开关行。

/** 中文：开关行接收显示文案、当前状态和展示内状态回调。 */
interface ParameterSwitchProps {
  /** 中文：屏幕阅读器和视觉界面共用的开关名称。 */
  label: string;
  /** 中文：展示当前展示的开关状态。 */
  checked: boolean;
  /** 中文：将用户明确的开关操作交给既有设置动作。 */
  onChange: (checked: boolean) => void;
}

/** 中文：用 checkbox switch 表达二元选项，避免按钮伪装开关。 */
export const ParameterSwitch = (props: ParameterSwitchProps) => (
  <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-[color:var(--ui-text-secondary)]">
    <span>{props.label}</span>
    <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
      <input
        type="checkbox"
        role="switch"
        aria-label={props.label}
        aria-checked={props.checked}
        checked={props.checked}
        onChange={event => props.onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        style={{
          backgroundColor: props.checked
            ? 'var(--ui-action)'
            : 'var(--ui-control-track)',
        }}
        className="absolute inset-0 rounded-full transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--ui-action)]"
      />
      <span
        style={{
          transform: props.checked ? 'translateX(16px)' : 'translateX(0)',
        }}
        className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] shadow-sm transition-transform"
      />
    </span>
  </label>
);
