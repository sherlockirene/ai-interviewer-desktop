import { resolveAiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import type { AiReasoningPreference } from 'lib/ai/types';
// 中文：默认参数摘要和单层弹窗，直接使用全局设置动作，不保存参数副本。
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AuthModelCapability } from 'shared/auth/types';
import { ReasoningPreferenceControl } from './ReasoningPreferenceControl';
import { TokenBudgetControl } from './TokenBudgetControl';

/** 中文：能力卡片给出的默认参数及已有保存动作。 */
export interface DefaultModelParametersControlProps {
  /** 中文：当前选中模型，仅用于能力驱动展示。 */
  profile: AiModelCapabilityProfile;
  /** 中文：与当前来源、凭据、模型对应的完整能力，用于同一公共预算策略。 */
  modelCapability?: AuthModelCapability;
  /** 中文：全局默认思考意图。 */
  reasoning?: AiReasoningPreference;
  /** 中文：全局最大生成额度，不随当前模型切换改写。 */
  maxOutputTokens: number;
  /** 中文：模型名称。 */
  modelId: string;
  /** 中文：保存全局思考意图的原有动作。 */
  onReasoningChange?: (value: AiReasoningPreference) => void;
  /** 中文：保存全局额度的原有动作。 */
  onMaxOutputTokensChange?: (value: number) => void;
}
export const DefaultModelParametersControl = (
  props: DefaultModelParametersControlProps
) => {
  const { t } = useTranslation('settings');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // 中文：只预览当前模型的全局意图，无任务覆盖；任务类型仅决定未展示的延迟等级。
  const policy = resolveAiTaskExecutionPolicy({
    taskType: 'interview-answer',
    providerId: props.profile.providerId,
    modelId: props.modelId,
    modelCapability: props.modelCapability,
    reasoning: props.reasoning,
    defaultMaxOutputTokens: props.maxOutputTokens,
  });
  const text = (/** 中文：参数文案键。 */ key: string) =>
    t(`page.providerSettings.available.taskParameters.${key}`);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-testid="ai-default-parameters-summary"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-[var(--ui-neutral-hover)]"
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0">
          <span className="block text-xs text-foreground">
            {text('defaults')}
          </span>
          <span className="mt-1 block truncate text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-subtle)]">
            {t('page.providerSettings.available.taskParameters.summary', {
              reasoning: text(props.reasoning?.mode ?? 'model_default'),
              tokens: props.maxOutputTokens,
            })}
          </span>
        </span>
        <span className="text-[length:var(--ui-font-size-11px)] text-muted-foreground">{text('edit')}</span>
      </button>
      <Modal
        isOpen={open}
        title={text('defaults')}
        ariaLabel={text('defaults')}
        closeLabel={text('close')}
        onClose={close}
        appearance="native-utility"
        size="compact"
        mountScope="window"
      >
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{props.modelId}</p>
          <ReasoningPreferenceControl
            profile={props.profile}
            policy={policy}
            value={props.reasoning}
            onChange={value => {
              if (value) props.onReasoningChange?.(value);
            }}
          />
          <ReasoningPreferenceControl
            profile={props.profile}
            policy={policy}
            value={props.reasoning}
            advanced
            onChange={value => {
              if (value) props.onReasoningChange?.(value);
            }}
          />
          {policy.diagnostics.generationLimitSupported ? (
            <p className="text-[length:var(--ui-font-size-11px)] text-muted-foreground">
              {t(
                'page.providerSettings.available.taskModelOverrides.effectiveBudget'
              )}
              {' · '}
              {t(
                'page.providerSettings.available.taskModelOverrides.sliderTokens',
                { value: policy.resourcePolicy.maxOutputTokens }
              )}
              {policy.resourcePolicy.maxAnswerTokens !== undefined ? (
                <span>
                  {' · '}
                  {t(
                    'page.providerSettings.available.taskModelOverrides.answerBudget',
                    { value: policy.resourcePolicy.maxAnswerTokens }
                  )}
                </span>
              ) : null}
            </p>
          ) : (
            <output className="block text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-status-warning)]">
              {t(
                'page.providerSettings.available.taskModelOverrides.unsupportedBudget'
              )}
            </output>
          )}
          {policy.resourcePolicy.maxAnswerTokens !== undefined &&
          policy.resourcePolicy.maxAnswerTokens <= 1 ? (
            <output className="block text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-status-warning)]">
              {t(
                'page.providerSettings.available.taskModelOverrides.insufficientAnswerBudget',
                { value: policy.resourcePolicy.maxAnswerTokens }
              )}
            </output>
          ) : null}
          {policy.diagnostics.clamped ? (
            <p className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
              {t(
                'page.providerSettings.available.taskModelOverrides.clampedBudget'
              )}
            </p>
          ) : null}
          <TokenBudgetControl
            id="ai-default-generation-limit"
            label={t(
              'page.providerSettings.available.taskModelOverrides.defaultBudget'
            )}
            range={{ min: 1 }}
            value={props.maxOutputTokens}
            onChange={value => {
              if (value !== undefined) props.onMaxOutputTokensChange?.(value);
            }}
          />
          <button
            type="button"
            onClick={close}
            className="w-full rounded-md bg-[var(--ui-action)] px-3 py-2 text-xs text-[color:var(--ui-action-foreground)] hover:bg-[var(--ui-action-hover)]"
          >
            {text('done')}
          </button>
        </div>
      </Modal>
    </>
  );
};
