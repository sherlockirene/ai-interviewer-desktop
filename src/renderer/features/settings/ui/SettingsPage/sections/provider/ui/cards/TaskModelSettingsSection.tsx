import { DEFAULT_AI_MAX_OUTPUT_TOKENS } from 'lib/ai/aiTaskParameterConfig';
import type { AiTaskType } from 'lib/ai/types';
import { ChevronDown, ChevronRight } from 'lucide-react';
// 中文：按场景组织正式任务设置，复用已有模型/参数保存动作，不维护配置副本。
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { CapabilityModelSelector } from './CapabilityModelSelector';
import { TaskModelParametersControl } from './TaskModelParametersControl';
import type { AiTaskModelSettingsProps } from './cardShared';

/** 中文：只消费能力卡片已有展示投影和保存回调，不增加设置身份。 */
export type TaskModelSettingsSectionProps = Pick<
  AiTaskModelSettingsProps,
  | 'providerId'
  | 'source'
  | 'selectedByokSecretsProfileId'
  | 'selectedByokKeyId'
  | 'selectedModel'
  | 'modelOptions'
  | 'modelCapabilities'
  | 'taskModelOverrides'
  | 'taskModelOverrideUnavailable'
  | 'aiTaskParameterConfig'
  | 'aiDefaultMaxOutputTokens'
  | 'aiDefaultReasoning'
  | 'onTaskModelOverrideChange'
  | 'onTaskResourceOverrideChange'
  | 'text'
>;

/** 中文：完整覆盖十二种任务的稳定场景分组，仅影响显示顺序。 */
const GROUPS: { key: string; tasks: AiTaskType[] }[] = [
  { key: 'interview', tasks: ['interview-answer'] },
  {
    key: 'documents',
    tasks: ['interview-context-resume', 'interview-context-job'],
  },
  {
    key: 'review',
    tasks: [
      'replay-card-review',
      'replay-session-review',
      'review-plan-generation',
      'review-plan-diagnosis',
      'review-plan-adjustment',
    ],
  },
  {
    key: 'simulation',
    tasks: [
      'interviewer-candidate-assessment',
      'interviewer-next-question-suggestion',
      'interviewer-first-question',
      'mock-interview-question',
      'interviewer-session-review',
    ],
  },
];

export const TaskModelSettingsSection = (
  props: TaskModelSettingsSectionProps
) => {
  const { t } = useTranslation('settings');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const text = (
    /** 中文：紧凑任务设置的本地化键。 */ key: string,
    values?: Record<string, string | number>
  ) => t(`page.providerSettings.available.taskLayout.${key}`, values);
  const rows = GROUPS.flatMap(group =>
    group.tasks.map(taskType => {
      const modelOverride = props.taskModelOverrides?.[taskType] ?? null;
      const model = modelOverride ?? props.selectedModel;
      const bindingId = createCapabilityBinding({
        domain: 'ai',
        providerId: props.providerId,
        serviceId: 'llm',
        source: props.source,
        modelId: model,
        ...(props.source === 'byok'
          ? {
              secretsProfileId: props.selectedByokSecretsProfileId,
              credentialId: props.selectedByokKeyId,
            }
          : {}),
        validation: 'valid',
      }).bindingId;
      const override =
        props.aiTaskParameterConfig?.[bindingId]?.[model]?.[taskType];
      return {
        taskType,
        group: group.key,
        model,
        bindingId,
        override,
        modelOverride,
        customized: Boolean(
          modelOverride || (override && Object.keys(override).length)
        ),
      };
    })
  );
  return (
    <section
      className="mt-3 border-t border-[var(--ui-border)] pt-3"
      data-testid="task-model-settings"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium text-foreground">{text('heading')}</h2>
        <span className="text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-subtle)]">{text('help')}</span>
      </div>
      {GROUPS.map(group => {
        const tasks = rows.filter(row => row.group === group.key);
        const inherited = tasks.filter(row => !row.customized).length;
        const isExpanded = expanded.has(group.key);
        const title = text(group.key);
        return (
          <section key={group.key} className="border-t border-[var(--ui-border)] py-2">
            <h3 className="text-[length:var(--ui-font-size-13px)] font-semibold text-foreground">
              <button
                type="button"
                disabled={!inherited}
                aria-expanded={isExpanded}
                data-task-scene={group.key}
                aria-label={text('toggle', {
                  title,
                  action: text(isExpanded ? 'collapse' : 'expand'),
                })}
                onClick={() =>
                  setExpanded(current => {
                    const next = new Set(current);
                    if (next.has(group.key)) next.delete(group.key);
                    else next.add(group.key);
                    return next;
                  })
                }
                className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-[var(--ui-neutral-hover)] disabled:cursor-default"
              >
                <span className="flex items-center gap-2">
                  {isExpanded ? (
                    <ChevronDown
                      size={14}
                      aria-hidden
                      className="text-[color:var(--ui-text-subtle)]"
                    />
                  ) : (
                    <ChevronRight
                      size={14}
                      aria-hidden
                      className="text-[color:var(--ui-text-subtle)]"
                    />
                  )}
                  {title}
                </span>
                {inherited ? (
                  <span className="text-[length:var(--ui-font-size-11px)] font-normal text-[color:var(--ui-text-subtle)]">
                    {text('count', { count: inherited })}
                  </span>
                ) : null}
              </button>
            </h3>
            <div className="space-y-1" style={{ paddingLeft: 40 }}>
              {tasks
                .filter(row => row.customized || isExpanded)
                .map(row => {
                  const label =
                    props.text.taskModelOverrides.rows[row.taskType];
                  const unavailable = Boolean(
                    row.modelOverride &&
                      props.taskModelOverrideUnavailable?.[row.taskType]
                  );
                  return (
                    <div
                      key={row.taskType}
                      data-ai-task-type={row.taskType}
                      className="group flex items-center gap-2"
                    >
                      <TaskModelParametersControl
                        taskType={row.taskType}
                        providerId={props.providerId}
                        modelId={row.model}
                        bindingId={row.bindingId}
                        defaultMaxOutputTokens={
                          props.aiDefaultMaxOutputTokens ??
                          DEFAULT_AI_MAX_OUTPUT_TOKENS
                        }
                        modelCapability={props.modelCapabilities?.[row.model]}
                        override={row.override}
                        reasoning={props.aiDefaultReasoning}
                        text={props.text.taskModelOverrides}
                        taskLabel={label}
                        customized={row.customized}
                        modelSelection={
                          <div data-ai-task-model="true">
                            <CapabilityModelSelector
                              label={props.text.modelLabel}
                              placeholder={
                                props.text.taskModelOverrides.inherit
                              }
                              searchPlaceholder={
                                props.text.modelSearchPlaceholder
                              }
                              noResults={props.text.modelSearchNoResults}
                              selectedLabel={props.text.selected}
                              modelOptions={props.modelOptions}
                              selectedModel={row.modelOverride ?? ''}
                              selectedModelUnavailable={unavailable}
                              onModelChange={model =>
                                props.onTaskModelOverrideChange?.(
                                  row.taskType,
                                  model || null
                                )
                              }
                            />
                            {unavailable ? (
                              <p
                                className="mt-1 text-xs text-[color:var(--ui-status-warning)]"
                                data-testid="task-model-unavailable-hint"
                              >
                                {props.text.taskModelOverrides.modelUnavailable}
                              </p>
                            ) : null}
                          </div>
                        }
                        onChange={value =>
                          props.onTaskResourceOverrideChange?.(
                            row.bindingId,
                            row.model,
                            row.taskType,
                            value
                          )
                        }
                      />
                      {row.customized ? (
                        <button
                          type="button"
                          aria-label={text('resetTask', { task: label })}
                          onClick={() => {
                            props.onTaskResourceOverrideChange?.(
                              row.bindingId,
                              row.model,
                              row.taskType,
                              null
                            );
                            props.onTaskModelOverrideChange?.(
                              row.taskType,
                              null
                            );
                          }}
                          className="shrink-0 rounded-md px-2 py-1 text-[length:var(--ui-font-size-10px)] text-muted-foreground opacity-55 hover:bg-[var(--ui-neutral-hover)] group-hover:opacity-100 focus:opacity-100"
                        >
                          {text('reset')}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
            </div>
          </section>
        );
      })}
    </section>
  );
};
