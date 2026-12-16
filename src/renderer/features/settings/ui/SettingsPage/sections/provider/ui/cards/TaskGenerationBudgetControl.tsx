// 中文：生成与上下文额度的业务意图展示，公共策略负责约束，既有动作负责保存。
import {
  isAiTokenBudgetValid,
  normalizeAiTaskParameterOverride,
} from 'lib/ai/aiTaskParameterConfig';
import {
  resolveAiTaskBudgetRanges,
  resolveAiTaskExecutionPolicy,
} from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import type { AiTaskParameterOverride, AiTaskType } from 'lib/ai/types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AuthModelCapability } from 'shared/auth/types';
import { ParameterSwitch } from './ParameterSwitch';
import { TokenBudgetControl } from './TokenBudgetControl';

/** 中文：现有设置多语言投影，控件不创建业务文案或请求配置。 */
export interface TaskGenerationBudgetText {
  resourceSettings: string;
  automaticBudget: string;
  customBudget: string;
  maxGeneration: string;
  contextWindow: string;
  modelCapabilityUnknown: string;
  effectiveBudget: string;
  budgetHelp: string;
  unsupportedBudget: string;
  defaultBudget: string;
  clampedBudget: string;
}
/** 中文：当前任务的正式配置投影与唯一保存动作。 */
export interface TaskGenerationBudgetControlProps {
  /** 中文：当前任务，不承担路由选择。 */
  taskType: AiTaskType;
  /** 中文：当前提供方和绑定模型。 */
  providerId: string;
  /** 中文：参数覆盖的正式绑定身份。 */
  bindingId?: string;
  /** 中文：模型 ID。 */
  modelId: string;
  /** 中文：设置 Store 中的全局生成额度。 */
  defaultMaxOutputTokens: number;
  /** 中文：绑定/模型/任务的稀疏覆盖。 */
  override?: AiTaskParameterOverride;
  /** 中文：来源和凭据隔离的实际模型能力。 */
  modelCapability?: AuthModelCapability;
  /** 中文：全局思考偏好，与冻结时的解析规则相同。 */
  reasoning?: import('lib/ai/types').AiReasoningPreference;
  /** 中文：现有参数文案。 */
  text: TaskGenerationBudgetText;
  /** 中文：单层弹窗中的生成区/窗口区，独立 Story 默认全部显示。 */
  section?: 'generation' | 'advanced';
  /** 中文：唯一设置动作，空值删除覆盖。 */
  onChange: (value: AiTaskParameterOverride | null) => void;
}
export const TaskGenerationBudgetControl = (
  props: TaskGenerationBudgetControlProps
) => {
  const { t } = useTranslation('settings');
  const [modeError, setModeError] = useState(false);
  const text = (/** 中文：统一额度文案键。 */ key: string, value?: number) =>
    t(`page.providerSettings.available.taskModelOverrides.${key}`, { value });
  const paramText = (/** 中文：紧凑参数文案键。 */ key: string) =>
    t(`page.providerSettings.available.taskParameters.${key}`);
  const policy = resolveAiTaskExecutionPolicy({
    ...props,
    bindingId: props.bindingId ?? 'preview',
    resourceConfig: props.override
      ? {
          [props.bindingId ?? 'preview']: {
            [props.modelId]: { [props.taskType]: props.override },
          },
        }
      : {},
  });
  const change = (
    /** 中文：合并后的任务意图，保留不相关字段。 */ value: AiTaskParameterOverride
  ) => {
    setModeError(false);
    props.onChange(normalizeAiTaskParameterOverride(value) ?? null);
  };
  const ranges = resolveAiTaskBudgetRanges({
    modelCapability: props.modelCapability,
    maxOutputTokens:
      policy.resourcePolicy.maxOutputTokens ?? props.defaultMaxOutputTokens,
    contextWindowTokens: props.override?.contextWindowTokens,
  });
  const generationKnown =
    props.modelCapability?.maxOutputTokens !== undefined &&
    ranges.generation.max !== undefined &&
    policy.diagnostics.generationLimitSupported;
  const windowKnown = ranges.contextWindow.max !== undefined;
  const inherited = props.override?.maxOutputTokens === undefined;
  const capacity = (
    /** 中文：模型声明值，不从其他字段推测。 */ value?: number
  ) =>
    value === undefined ? text('unknownCapacity') : text('sliderTokens', value);
  // 中文：正常状态只显示结果；只有能力未知或发生裁剪时才展开诊断信息。
  const showCapacityDiagnostics =
    policy.diagnostics.clamped ||
    !policy.diagnostics.modelCapabilityKnown ||
    props.modelCapability?.maxOutputTokens === undefined;
  return (
    <section className="space-y-2.5 border-t border-[var(--ui-border)] pt-3">
      {props.section !== 'advanced' ? (
        <>
          {props.section === undefined && showCapacityDiagnostics ? (
            <p
              data-ai-model-context-capacity
              className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]"
            >
              {text(
                'modelContextCapacity',
                props.modelCapability?.contextWindowTokens
              )}
            </p>
          ) : null}
          {showCapacityDiagnostics &&
          props.modelCapability?.maxOutputTokens !== undefined ? (
            <p
              data-ai-model-output-capacity
              className="text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-subtle)]"
            >
              {t(
                'page.providerSettings.available.taskModelOverrides.modelOutputCapacity',
                { value: capacity(props.modelCapability?.maxOutputTokens) }
              )}
            </p>
          ) : null}
          {generationKnown ? (
            <>
              <ParameterSwitch
                label={paramText('inheritGeneration')}
                checked={inherited}
                onChange={automatic => {
                  const next = Math.min(
                    props.defaultMaxOutputTokens,
                    resolveAiTaskBudgetRanges({
                      modelCapability: props.modelCapability,
                      maxOutputTokens: props.defaultMaxOutputTokens,
                    }).generation.max ?? Number.POSITIVE_INFINITY
                  );
                  if (!isAiTokenBudgetValid(next, ranges.generation)) {
                    setModeError(true);
                    return;
                  }
                  if (automatic) {
                    const { maxOutputTokens: _removed, ...retained } =
                      props.override ?? {};
                    change(retained);
                  } else change({ ...props.override, maxOutputTokens: next });
                }}
              />
              {!inherited ? (
                <TokenBudgetControl
                  label={props.text.maxGeneration}
                  field="maxOutputTokens"
                  range={ranges.generation}
                  value={props.override?.maxOutputTokens}
                  onChange={value =>
                    change({ ...props.override, maxOutputTokens: value })
                  }
                />
              ) : null}
            </>
          ) : policy.diagnostics.generationLimitSupported ? (
            <p className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
              {text(
                policy.diagnostics.generationLimitSupported
                  ? 'outputLimitUnknownExecutable'
                  : 'outputLimitUnknown'
              )}
            </p>
          ) : null}
          {!generationKnown && !windowKnown && props.override ? (
            <button
              type="button"
              className="text-[length:var(--ui-font-size-11px)] text-muted-foreground underline"
              onClick={() => {
                const {
                  maxOutputTokens: _output,
                  contextWindowTokens: _window,
                  ...retained
                } = props.override ?? {};
                change(retained);
              }}
            >
              {props.text.automaticBudget}
            </button>
          ) : null}
          {policy.diagnostics.generationLimitSupported ? (
            <p
              data-ai-task-resource-capability={
                policy.diagnostics.modelCapabilityKnown ? 'known' : 'unknown'
              }
              className="text-[length:var(--ui-font-size-11px)] text-muted-foreground"
            >
              {`${props.text.effectiveBudget} · ${t(
                'page.providerSettings.available.taskModelOverrides.sliderTokens',
                { value: policy.resourcePolicy.maxOutputTokens }
              )}${policy.diagnostics.clamped ? ` · ${props.text.budgetHelp}` : ''}`}
              {policy.resourcePolicy.maxAnswerTokens !== undefined ? (
                <span data-ai-task-answer-budget>
                  {' · '}
                  {text('answerBudget', policy.resourcePolicy.maxAnswerTokens)}
                </span>
              ) : null}
            </p>
          ) : (
            <output className="block text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-status-warning)]">
              {props.text.unsupportedBudget}
            </output>
          )}
          {policy.diagnostics.clamped ? (
            <p className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
              {props.text.clampedBudget}
            </p>
          ) : null}
          {policy.resourcePolicy.maxAnswerTokens !== undefined &&
          policy.resourcePolicy.maxAnswerTokens <= 1 ? (
            <output className="block text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-status-warning)]">
              {text(
                'insufficientAnswerBudget',
                policy.resourcePolicy.maxAnswerTokens
              )}
            </output>
          ) : null}
          {props.section === undefined ? (
            <button
              type="button"
              className="text-[length:var(--ui-font-size-11px)] text-muted-foreground underline"
              onClick={() => {
                const target = document.getElementById(
                  'ai-default-generation-limit'
                );
                target?.scrollIntoView({ block: 'center' });
                target?.focus({ preventScroll: true });
              }}
            >
              {props.text.defaultBudget}
            </button>
          ) : null}
        </>
      ) : null}
      {windowKnown && props.section !== 'generation' ? (
        <>
          <ParameterSwitch
            label={paramText('customWindow')}
            checked={props.override?.contextWindowTokens !== undefined}
            onChange={checked => {
              if (!checked) {
                const { contextWindowTokens: _removed, ...retained } =
                  props.override ?? {};
                change(retained);
                return;
              }
              const value = policy.resourcePolicy.contextWindowLimitTokens;
              if (
                value === undefined ||
                !isAiTokenBudgetValid(value, ranges.contextWindow)
              ) {
                setModeError(true);
                return;
              }
              change({ ...props.override, contextWindowTokens: value });
            }}
          />
          <p
            data-ai-task-window-effective
            className="text-[length:var(--ui-font-size-11px)] text-muted-foreground"
          >
            {text(
              props.override?.contextWindowTokens === undefined
                ? 'automaticWindowLimit'
                : 'configuredWindowLimit',
              policy.resourcePolicy.contextWindowLimitTokens
            )}
          </p>
          {props.override?.contextWindowTokens !== undefined ? (
            <TokenBudgetControl
              label={paramText('customWindow')}
              kind="context"
              field="contextWindowTokens"
              range={ranges.contextWindow}
              value={props.override.contextWindowTokens}
              onChange={value =>
                change({ ...props.override, contextWindowTokens: value })
              }
            />
          ) : null}
          {props.override?.contextWindowTokens !== undefined ||
          !policy.diagnostics.modelCapabilityKnown ? (
            <p className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
              {text(
                policy.diagnostics.runtimeContextWindowConfigurable
                  ? 'runtimeContextMemoryHelp'
                  : 'clientBudgetOnly'
              )}
            </p>
          ) : null}
        </>
      ) : null}
      {modeError ? (
        <p role="alert" className="text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-status-warning)]">
          {text('windowConflict')}
        </p>
      ) : null}
    </section>
  );
};
