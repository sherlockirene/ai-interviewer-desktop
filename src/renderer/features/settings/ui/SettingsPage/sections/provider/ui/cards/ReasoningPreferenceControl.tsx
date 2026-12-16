// 中文：思考来源、开关与具名档位共用正式能力声明，不翻译 Provider 协议。
import type { AiReasoningPreference } from 'lib/ai/types';
import type { AiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { ParameterStepSlider } from './ParameterStepSlider';
import { ParameterSwitch } from './ParameterSwitch';
import { TokenBudgetControl } from './TokenBudgetControl';

/** 中文：能力与偏好来自唯一设置投影，控件只提交统一意图。 */
export interface ReasoningPreferenceControlProps {
  /** 中文：当前正式路由的模型能力。 */
  profile: AiModelCapabilityProfile;
  /** 中文：任务缺省表示继承，非空是当前模型的明确偏好。 */
  value?: AiReasoningPreference;
  /** 中文：只读全局偏好，不复制到任务配置。 */
  inherited?: AiReasoningPreference;
  /** 中文：同一公共策略解析的有效状态、强度和预算，控件不重复协商。 */
  policy: AiTaskExecutionPolicy;
  /** 中文：全局不能继承自身，任务可以。 */
  allowInherit?: boolean;
  /** 中文：单独展示实际可执行的思考 Token 预算。 */
  advanced?: boolean;
  /** 中文：调用原有动作，空值表示删除任务覆盖。 */
  onChange: (value: AiReasoningPreference | undefined) => void;
}
export const ReasoningPreferenceControl = (
  props: ReasoningPreferenceControlProps
) => {
  const { t } = useTranslation('settings');
  const sourceGroupId = useId();
  const text = (/** 中文：统一思考参数文案键。 */ key: string) =>
    t(`page.providerSettings.available.taskParameters.${key}`);
  const capability = props.profile.reasoning;
  const storedPreference = props.value ?? props.inherited;
  // 中文：模型默认不携带历史自定义参数；切换档位时也不能重新启用旧预算。
  const preference =
    storedPreference?.mode === 'model_default'
      ? { mode: 'model_default' as const }
      : storedPreference;
  const fixed = capability.state === 'fixed';
  const enabled = props.policy.reasoning?.enabled;
  // 中文：同一能力声明驱动两种控件，显式选择一项时清除互斥的另一项。
  const budgetEffortExclusive = props.profile.constraints.some(
    constraint =>
      constraint.when === 'reasoning.effort' &&
      constraint.incompatibleWith.includes('reasoning.budgetTokens')
  );
  if (capability.state === 'unknown' || capability.state === 'unsupported')
    return props.advanced ? null : (
      <p className="text-xs text-[color:var(--ui-text-subtle)]">{text(capability.state)}</p>
    );
  // 中文：模型默认或任务未覆盖时不把全局自定义预算伪装成当前任务的数值选择。
  const usesModelDefaultBudget =
    props.value?.mode === 'model_default' ||
    (props.allowInherit &&
      !props.value &&
      (!props.inherited || props.inherited.mode === 'model_default'));
  if (props.advanced) {
    const maxBudgetTokens = props.policy.diagnostics.reasoningBudgetMaxTokens;
    if (!enabled || maxBudgetTokens === undefined || maxBudgetTokens < 1)
      return null;
    if (usesModelDefaultBudget) {
      return (
        <output
          data-testid="ai-reasoning-budget-automatic"
          className="block text-xs text-[color:var(--ui-text-subtle)]"
        >
          {text('budget')} · {text('model_default')}
        </output>
      );
    }
    return (
      <TokenBudgetControl
        id="ai-reasoning-budget"
        label={text('budget')}
        value={props.policy.reasoning?.budgetTokens}
        range={{
          min: 1,
          max: maxBudgetTokens,
        }}
        onChange={value => {
          const { effort: _removed, ...withoutEffort } = preference ?? {};
          props.onChange({
            ...(budgetEffortExclusive ? withoutEffort : preference),
            mode: 'enabled',
            budgetTokens: value,
          });
        }}
      />
    );
  }
  const source =
    !props.value && props.allowInherit
      ? 'inherit'
      : props.value?.mode === 'model_default' || !props.value
        ? 'model_default'
        : 'custom';
  const sourceOptions = props.allowInherit
    ? ['inherit', 'model_default', 'custom']
    : ['model_default', 'custom'];
  const efforts = capability.efforts ?? [];
  const effortIndex =
    preference?.effort && props.policy.reasoning?.effort
      ? efforts.indexOf(props.policy.reasoning.effort) + 1
      : 0;
  const budgetControlsEffort =
    budgetEffortExclusive &&
    props.policy.reasoning?.budgetTokens !== undefined &&
    !props.policy.reasoning?.effort;
  const effectiveEffort = budgetControlsEffort
    ? undefined
    : (props.policy.reasoning?.effort ?? capability.defaultEffort);
  const effortText = budgetControlsEffort
    ? text('budgetControlledEffort')
    : effectiveEffort
      ? text(effectiveEffort)
      : text('model_default');
  return (
    <section className="space-y-3 border-t border-[var(--ui-border)] pt-3">
      <fieldset
        aria-label={text('source')}
        className="flex rounded-md bg-[var(--ui-neutral-hover)] p-1"
      >
        {sourceOptions.map(option => (
          <label
            key={option}
            className="relative min-w-0 flex-1 cursor-pointer rounded px-2 py-1.5 text-center text-xs text-muted-foreground hover:text-foreground has-[:checked]:bg-[var(--ui-neutral-hover)] has-[:checked]:text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ui-action)]"
          >
            <input
              type="radio"
              name={sourceGroupId}
              checked={source === option}
              data-testid={`reasoning-mode-${option}`}
              aria-label={text(option)}
              className="sr-only"
              onChange={() =>
                props.onChange(
                  option === 'inherit'
                    ? undefined
                    : option === 'model_default'
                      ? { mode: 'model_default' }
                      : {
                          ...preference,
                          mode: enabled ? 'enabled' : 'disabled',
                        }
                )
              }
            />
            {text(option)}
          </label>
        ))}
      </fieldset>
      {fixed ? (
        <p className="text-xs text-muted-foreground">
          {text(enabled ? 'fixedOn' : 'fixedOff')}
        </p>
      ) : source === 'custom' ? (
        <ParameterSwitch
          label={text('reasoning')}
          checked={enabled === true}
          onChange={checked =>
            props.onChange({
              ...preference,
              mode: checked ? 'enabled' : 'disabled',
            })
          }
        />
      ) : (
        <p className="text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-subtle)]">
          {text(
            enabled === true
              ? 'enabled'
              : enabled === false
                ? 'disabled'
                : 'model_default'
          )}
          {effectiveEffort ? ` · ${text(effectiveEffort)}` : ''}
        </p>
      )}
      {enabled && efforts.length ? (
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{text('effort')}</span>
            <output>{effortText}</output>
          </div>
          <ParameterStepSlider
            label={text('effort')}
            value={Math.max(0, effortIndex)}
            max={efforts.length}
            valueText={effortText}
            getMarkLabel={index =>
              text(
                index === 0
                  ? budgetControlsEffort
                    ? 'budgetControlledEffort'
                    : 'modelDefaultEffort'
                  : efforts[index - 1]
              )
            }
            getMarkCaption={index =>
              text(
                index === 0
                  ? budgetControlsEffort
                    ? 'budgetControlledEffort'
                    : 'model_default'
                  : efforts[index - 1]
              )
            }
            onChange={index => {
              const { effort: _removed, ...retained } = preference ?? {
                mode: 'model_default' as const,
              };
              const { budgetTokens: _budgetRemoved, ...withoutBudget } =
                retained;
              props.onChange(
                index === 0
                  ? retained
                  : {
                      ...(budgetEffortExclusive ? withoutBudget : retained),
                      mode: 'enabled',
                      effort: efforts[index - 1],
                    }
              );
            }}
          />
        </div>
      ) : null}
    </section>
  );
};
