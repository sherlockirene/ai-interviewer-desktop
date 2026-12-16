import {
  resolveAiTaskBudgetRanges,
  resolveAiTaskExecutionPolicy,
} from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
// 中文：任务参数摘要与编辑弹层；所有有效值仍由公共策略解析，不保存本地参数副本。
import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import {
  ReasoningPreferenceControl,
  type ReasoningPreferenceControlProps,
} from './ReasoningPreferenceControl';
import {
  TaskGenerationBudgetControl,
  type TaskGenerationBudgetControlProps,
} from './TaskGenerationBudgetControl';

export type TaskModelParametersControlProps =
  TaskGenerationBudgetControlProps & {
    /** 中文：模型能力读取的展示状态，失败也不篡改已保存设置。 */
    capabilityState?: 'ready' | 'loading' | 'error';
    /** 中文：正式任务行名称；提供后整行作为编辑入口。 */
    taskLabel?: string;
    /** 中文：任务是否有模型或参数例外，仅决定状态展示。 */
    customized?: boolean;
    /** 中文：既有模型选择控件，在同一参数弹窗中展示。 */
    modelSelection?: ReactNode;
  };
export const TaskModelParametersControl = (
  props: TaskModelParametersControlProps
) => {
  const { t } = useTranslation('settings');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const text = (/** 中文：统一参数文案键。 */ key: string) =>
    t(`page.providerSettings.available.taskParameters.${key}`);
  const profile = resolveModelCapabilityProfile({
    providerId: props.providerId,
    model: props.modelId,
    modelCapabilities: props.modelCapability
      ? { [props.modelId]: props.modelCapability }
      : undefined,
  });
  const policy = resolveAiTaskExecutionPolicy({
    ...props,
    resourceConfig: props.override
      ? {
          [props.bindingId ?? 'preview']: {
            [props.modelId]: { [props.taskType]: props.override },
          },
        }
      : {},
    bindingId: props.bindingId ?? 'preview',
  });
  // 中文：互斥预算生效时不把模型默认档位冒充实际档位。
  const budgetControlsEffort =
    policy.reasoning?.budgetTokens !== undefined &&
    !policy.reasoning?.effort &&
    profile.constraints.some(
      constraint =>
        constraint.when === 'reasoning.effort' &&
        constraint.incompatibleWith.includes('reasoning.budgetTokens')
    );
  const effectiveEffort =
    policy.reasoning?.enabled && !budgetControlsEffort
      ? (policy.reasoning.effort ?? profile.reasoning.defaultEffort)
      : undefined;
  // 中文：只有实际可配置的窗口或已开启思考预算才展示高级入口。
  const ranges = resolveAiTaskBudgetRanges({
    modelCapability: props.modelCapability,
    maxOutputTokens:
      policy.resourcePolicy.maxOutputTokens ?? props.defaultMaxOutputTokens,
    contextWindowTokens: props.override?.contextWindowTokens,
  });
  const hasAdvancedParameters =
    ranges.contextWindow.max !== undefined ||
    ((profile.reasoning.state === 'supported' ||
      profile.reasoning.state === 'fixed') &&
      (policy.reasoning?.enabled ?? profile.reasoning.defaultEnabled) ===
        true &&
      profile.reasoning.maxBudgetTokens !== undefined);
  const status =
    profile.reasoning.state === 'unknown' ||
    profile.reasoning.state === 'unsupported'
      ? text(profile.reasoning.state)
      : budgetControlsEffort
        ? text('budgetControlledEffort')
        : profile.reasoning.state === 'fixed'
          ? `${text(policy.reasoning?.enabled ? 'fixedOn' : 'fixedOff')}${effectiveEffort ? ` · ${text(effectiveEffort)}` : ''}`
          : effectiveEffort
            ? text(effectiveEffort)
            : text(policy.reasoning?.enabled ? 'enabled' : 'disabled');
  const changeReasoning: ReasoningPreferenceControlProps['onChange'] =
    value => {
      const { reasoning: _removed, ...retained } = props.override ?? {};
      props.onChange({ ...retained, ...(value ? { reasoning: value } : {}) });
    };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-testid="ai-task-parameters-summary"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          props.taskLabel
            ? t('page.providerSettings.available.taskLayout.editTask', {
                task: props.taskLabel,
              })
            : undefined
        }
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-xs text-foreground hover:bg-[var(--ui-neutral-hover)]"
      >
        <span className="min-w-0">
          <span className="block">{props.taskLabel ?? text('title')}</span>
          <span className="mt-1 block truncate text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-subtle)]">
            {props.taskLabel ? `${props.modelId} · ` : ''}
            {t('page.providerSettings.available.taskParameters.summary', {
              reasoning: props.override?.reasoning
                ? status
                : `${text('inherit')} · ${status}`,
              tokens: policy.resourcePolicy.maxOutputTokens,
            })}
          </span>
        </span>
        {props.taskLabel ? (
          <span className="shrink-0 rounded bg-[var(--ui-neutral-hover)] px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] text-muted-foreground">
            {t(
              `page.providerSettings.available.taskLayout.${props.customized ? 'customized' : 'inherited'}`
            )}
          </span>
        ) : null}
      </button>
      <Modal
        isOpen={open}
        title={props.taskLabel ?? text('title')}
        ariaLabel={props.taskLabel ?? text('title')}
        closeLabel={text('close')}
        onClose={close}
        appearance="native-utility"
        size="compact"
        mountScope="window"
      >
        <div className="space-y-4">
          {props.modelSelection}
          {!props.modelSelection ? (
            <p className="truncate text-xs text-muted-foreground">
              {props.modelId}
            </p>
          ) : null}
          {props.capabilityState && props.capabilityState !== 'ready' ? (
            <output className="block text-xs text-muted-foreground">
              {text(props.capabilityState)}
            </output>
          ) : null}
          <ReasoningPreferenceControl
            profile={profile}
            policy={policy}
            value={props.override?.reasoning}
            inherited={props.reasoning}
            allowInherit
            onChange={changeReasoning}
          />
          <TaskGenerationBudgetControl {...props} section="generation" />
          {(props.override?.reasoning ||
            props.reasoning?.mode !== 'model_default') &&
          policy.diagnostics.omitted.some(
            field => field === 'reasoning' || field.startsWith('reasoning.')
          ) ? (
            <output
              data-testid="ai-task-parameters-unapplied"
              className="block text-xs text-[color:var(--ui-status-warning)]"
            >
              {text('unapplied')}
            </output>
          ) : null}
          {hasAdvancedParameters ? (
            <div className="space-y-3 border-t border-[var(--ui-border)] pt-3">
              <ReasoningPreferenceControl
                profile={profile}
                policy={policy}
                value={props.override?.reasoning}
                inherited={props.reasoning}
                allowInherit
                advanced
                onChange={changeReasoning}
              />
              <TaskGenerationBudgetControl {...props} section="advanced" />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => props.onChange(null)}
            className="text-xs text-muted-foreground underline hover:text-foreground"
          >
            {text('reset')}
          </button>
        </div>
      </Modal>
    </>
  );
};
