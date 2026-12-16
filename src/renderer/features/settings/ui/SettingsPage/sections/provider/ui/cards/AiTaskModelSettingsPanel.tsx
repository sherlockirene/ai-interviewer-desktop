// 中文：在 Provider 卡片网格外呈现当前 AI Binding 的默认与任务参数。
import { DEFAULT_AI_MAX_OUTPUT_TOKENS } from 'lib/ai/aiTaskParameterConfig';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveBuiltinProviderDisplayName } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { DefaultModelParametersControl } from './DefaultModelParametersControl';
import { TaskModelSettingsSection } from './TaskModelSettingsSection';
import type { AiTaskModelSettingsProps } from './cardShared';

/** 中文：参数区只消费当前活动 Provider 的视图投影和原有设置动作。 */
export type AiTaskModelSettingsPanelProps = AiTaskModelSettingsProps;

/** 中文：参数面板始终跟随当前设置选择，不在组件内保存路由或参数副本。 */
export const AiTaskModelSettingsPanel = (
  props: AiTaskModelSettingsPanelProps
) => {
  const { t } = useTranslation('settings');
  const [isExpanded, setIsExpanded] = useState(false);
  const contentId = useId();
  const providerName =
    props.text.providers[props.providerId] ??
    resolveBuiltinProviderDisplayName(props.providerId);
  const sourceName = t(`badge.${props.source}`, { ns: 'common' });

  return (
    <section
      className="border-t border-[var(--ui-border)] pt-4"
      data-testid="ai-task-model-settings-panel"
      data-provider-id={props.providerId}
      data-source={props.source}
      data-model-id={props.selectedModel}
    >
      <h2 className="text-sm font-semibold text-foreground">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={contentId}
          data-testid="ai-task-model-settings-toggle"
          onClick={() => setIsExpanded(expanded => !expanded)}
          className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-[var(--ui-neutral-hover)]"
        >
          <span className="flex min-w-0 items-center gap-2">
            {isExpanded ? (
              <ChevronDown size={14} aria-hidden className="text-[color:var(--ui-text-subtle)]" />
            ) : (
              <ChevronRight size={14} aria-hidden className="text-[color:var(--ui-text-subtle)]" />
            )}
            <span>
              {t('page.providerSettings.available.taskParameters.title')}
            </span>
            <span className="rounded border border-[var(--ui-border)] px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] font-normal text-[color:var(--ui-text-subtle)]">
              {t('page.providerSettings.available.taskModelOverrides.heading')}
            </span>
          </span>
          <span className="min-w-0 truncate text-xs font-normal text-[color:var(--ui-text-subtle)]">
            {providerName} · {sourceName} · {props.selectedModel}
          </span>
        </button>
      </h2>
      {isExpanded ? (
        <div id={contentId} data-testid="ai-task-model-settings-content">
          <DefaultModelParametersControl
            profile={resolveModelCapabilityProfile({
              providerId: props.providerId,
              model: props.selectedModel,
              modelCapabilities: props.modelCapabilities,
            })}
            modelCapability={props.modelCapabilities?.[props.selectedModel]}
            reasoning={props.aiDefaultReasoning}
            modelId={props.selectedModel}
            maxOutputTokens={
              props.aiDefaultMaxOutputTokens ?? DEFAULT_AI_MAX_OUTPUT_TOKENS
            }
            onReasoningChange={props.onAiDefaultReasoningChange}
            onMaxOutputTokensChange={props.onAiDefaultMaxOutputTokensChange}
          />
          {props.onTaskModelOverrideChange && props.modelOptions.length > 0 ? (
            <TaskModelSettingsSection {...props} />
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
