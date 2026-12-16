// 中文：少量可点击 Token 档位，范围来自公共策略；不保存草稿或业务配置。
import {
  type AiTokenBudgetRange,
  isAiTokenBudgetValid,
} from 'lib/ai/aiTaskParameterConfig';
import { useTranslation } from 'react-i18next';
import { ParameterStepSlider } from './ParameterStepSlider';

/** 中文：按用途区分常用档位，不把快捷值当作服务商能力。 */
const PRESETS = {
  output: [2048, 4096, 8192, 16384, 32768, 65536],
  context: [8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576],
};
export interface TokenBudgetControlProps {
  /** 中文：可访问名称。 */
  label: string;
  /** 中文：设置中的准确值；不会因档位列表变化而改写。 */
  value?: number;
  /** 中文：公共策略给出的合法范围，未知上限不伪造滑块。 */
  range: AiTokenBudgetRange;
  /** 中文：额度用途决定常用档位。 */
  kind?: 'output' | 'context';
  /** 中文：同页定位与默认设置标识。 */
  id?: string;
  /** 中文：任务资源字段标识，仅用于观察。 */
  field?: string;
  /** 中文：提交明确合法的用户选择，业务状态仍归设置 Store。 */
  onChange: (value: number | undefined) => void;
}

export const TokenBudgetControl = (props: TokenBudgetControlProps) => {
  const { t } = useTranslation('settings');
  const text = (/** 中文：额度文案键。 */ key: string, value?: number) =>
    t(`page.providerSettings.available.taskModelOverrides.${key}`, { value });
  const global = props.id === 'ai-default-generation-limit';
  const bounded =
    props.range.max !== undefined && props.range.max >= props.range.min;
  const steps =
    global || bounded
      ? PRESETS[props.kind ?? 'output'].filter(value =>
          isAiTokenBudgetValid(value, props.range)
        )
      : [];
  if (
    bounded &&
    props.range.max !== undefined &&
    !steps.includes(props.range.max)
  )
    steps.push(props.range.max);
  // 中文：旧设置合法但不在档位中时增加临时节点；打开控件不能静默取整。
  if (
    steps.length &&
    props.value !== undefined &&
    isAiTokenBudgetValid(props.value, props.range) &&
    !steps.includes(props.value)
  )
    steps.push(props.value);
  steps.sort((a, b) => a - b);
  while (steps.length > 8) {
    const index = steps.findIndex(
      (value, index) =>
        index > 0 && index < steps.length - 1 && value !== props.value
    );
    if (index < 0) break;
    steps.splice(index, 1);
  }
  const selected = Math.max(0, steps.indexOf(props.value ?? steps[0]));
  const caption = (
    /** 中文：节点准确值的紧凑显示，不改变请求值。 */ value: number
  ) =>
    value >= 1048576
      ? `${Number((value / 1048576).toFixed(1))}M`
      : value >= 1024
        ? `${Number((value / 1024).toFixed(1))}K`
        : String(value);
  return (
    <div
      id={props.id}
      tabIndex={props.id ? -1 : undefined}
      className="space-y-2"
      data-ai-task-resource-field={props.field}
      data-ai-default-generation-limit={global || undefined}
    >
      <div className="flex items-center justify-between gap-3 text-xs text-[color:var(--ui-text-secondary)]">
        <span>{props.label}</span>
        <output className="text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-primary)]">
          {props.value === undefined
            ? text('automaticBudget')
            : text('sliderTokens', props.value)}
        </output>
      </div>
      {steps.length ? (
        <ParameterStepSlider
          label={props.label}
          max={steps.length - 1}
          value={selected}
          valueText={String(props.value ?? steps[0])}
          getMarkLabel={index => String(steps[index])}
          getMarkCaption={index => caption(steps[index])}
          onChange={index => {
            const value = steps[index];
            if (
              value !== props.value &&
              isAiTokenBudgetValid(value, props.range)
            )
              props.onChange(value);
          }}
        />
      ) : (
        <p className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
          {text(
            props.range.max !== undefined && !bounded
              ? 'budgetUnavailable'
              : 'unknownCapacity'
          )}
        </p>
      )}
      {global ? (
        <p className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
          {text('globalPresetHelp')}
        </p>
      ) : null}
    </div>
  );
};
