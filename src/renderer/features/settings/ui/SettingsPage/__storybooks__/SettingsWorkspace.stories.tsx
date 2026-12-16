// 中文：正式设置页的隔离预览；仅使用虚构摘要，不访问凭据存储或外部服务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SettingsPage } from 'renderer/features/settings/ui/SettingsPage';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { STT_TUNING_DEFAULTS } from 'shared/stt/sttTuningConfig';
import { STT_TUNING_PRESETS } from 'shared/stt/sttTuningPresets';
import type { SettingsPageProps } from '../types/SettingsPage.types';
import basic from './SettingsPage.basic.stories';
import { AuthAnonymous } from './SettingsPage.basic.stories';
import provider from './SettingsProviderSection.stories';

/** 中文：正式页面所需的示例投影；本地 Ollama 只提供 BYOK，不模拟生产 Server。 */
const example: SettingsPageProps = {
  ...basic.args,
  ...provider.args,
  availableAiProviders: provider.args.textAvailableProviders,
  onAiModelSelect: provider.args.onAiModelChange,
  onEmbeddingModelSelect: provider.args.onEmbeddingModelChange,
  aiProviderOrigins: { ...provider.args.aiProviderOrigins, ollama: 'byok' },
  aiProviderSourceCapabilities: {
    ...provider.args.aiProviderSourceCapabilities,
    ollama: { byok: true, server: false },
  },
  embeddingProviderSourceCapabilities: {
    ...provider.args.embeddingProviderSourceCapabilities,
    ollama: { byok: true, server: false },
  },
  byokAddFieldValues: {},
  authPanel: AuthAnonymous.args?.authPanel,
  isEmbedded: false,
};

/** 中文：预览只更新内存展示值，实际业务仍由正式 SettingsPage 的动作接线负责。 */
export function WorkspaceStory(props: SettingsPageProps) {
  const [values, setValues] = useState(props);
  return (
    <ThemeScope preferences={values.themePreferences}>
      <SettingsPage
        {...values}
        // 中文：展示插槽随父级交互更新，不作为可编辑设置快照保存。
        authPanel={props.authPanel}
        onThemePreferencesChange={themePreferences =>
          setValues(current => ({ ...current, themePreferences }))
        }
        // 中文：新增凭据演示由 Story 所有者控制，不冻结动态字段与验证状态。
        byokAddProvider={props.byokAddProvider}
        byokAddLabel={props.byokAddLabel}
        byokAddFieldValues={props.byokAddFieldValues}
        byokAddStatus={props.byokAddStatus}
        byokAddErrorMessage={props.byokAddErrorMessage}
        onOverlayOpacityChange={overlayOpacity =>
          setValues(current => ({ ...current, overlayOpacity }))
        }
        onLanguagePreferenceChange={languagePreference =>
          setValues(current => ({ ...current, languagePreference }))
        }
        onToggleAlwaysOnTop={() =>
          setValues(current => ({
            ...current,
            alwaysOnTop: !current.alwaysOnTop,
          }))
        }
        onSttAutoCommitSilenceMsChange={sttAutoCommitSilenceMs =>
          setValues(current => ({ ...current, sttAutoCommitSilenceMs }))
        }
        onSttAutoCommitMinCharsChange={sttAutoCommitMinChars =>
          setValues(current => ({ ...current, sttAutoCommitMinChars }))
        }
        onSttSentenceWindowSecChange={sttSentenceWindowSec =>
          setValues(current => ({ ...current, sttSentenceWindowSec }))
        }
        onSttSentenceMinSpeechMsChange={sttSentenceMinSpeechMs =>
          setValues(current => ({ ...current, sttSentenceMinSpeechMs }))
        }
        onSttSentenceTrimLeadingSilenceChange={sttSentenceTrimLeadingSilence =>
          setValues(current => ({ ...current, sttSentenceTrimLeadingSilence }))
        }
        onSttVadEngineChange={sttVadEngine =>
          setValues(current => ({ ...current, sttVadEngine }))
        }
        onSttVadCompactEnabledChange={sttVadCompactEnabled =>
          setValues(current => ({ ...current, sttVadCompactEnabled }))
        }
        onSttTuningConfigChange={patch =>
          setValues(current => ({
            ...current,
            sttTuningConfig: {
              ...STT_TUNING_DEFAULTS,
              ...current.sttTuningConfig,
              ...patch,
            },
          }))
        }
        onSttTuningCustomSnapshotChange={patch =>
          setValues(current => ({
            ...current,
            sttTuningCustomSnapshot: {
              ...STT_TUNING_DEFAULTS,
              ...current.sttTuningCustomSnapshot,
              ...patch,
            },
          }))
        }
        onSttTuningPresetSelectionChange={sttTuningPresetSelection =>
          setValues(current => ({
            ...current,
            sttTuningPresetSelection,
            sttTuningConfig:
              sttTuningPresetSelection === 'custom'
                ? (current.sttTuningCustomSnapshot ?? STT_TUNING_DEFAULTS)
                : STT_TUNING_PRESETS[sttTuningPresetSelection],
          }))
        }
        onResetSttTuningConfig={() =>
          setValues(current => ({
            ...current,
            sttTuningConfig: STT_TUNING_DEFAULTS,
            sttTuningPresetSelection: 'balanced',
          }))
        }
        onAiRequestTimeoutMsChange={aiRequestTimeoutMs =>
          setValues(current => ({ ...current, aiRequestTimeoutMs }))
        }
        onQuestionFormatStrategyChange={questionFormatStrategy =>
          setValues(current => ({ ...current, questionFormatStrategy }))
        }
        onToggleShortTermMemory={() =>
          setValues(current => ({
            ...current,
            shortTermMemoryEnabled: !current.shortTermMemoryEnabled,
          }))
        }
        onToggleInterviewContextEnabled={() =>
          setValues(current => ({
            ...current,
            interviewContextEnabled: !current.interviewContextEnabled,
          }))
        }
        onToggleLongTermMemory={() =>
          setValues(current => ({
            ...current,
            longTermMemoryEnabled: !current.longTermMemoryEnabled,
          }))
        }
        onToggleAutoSend={() =>
          setValues(current => ({
            ...current,
            autoSendEnabled: !current.autoSendEnabled,
          }))
        }
        onShortTermMemoryCountChange={shortTermMemoryCount =>
          setValues(current => ({ ...current, shortTermMemoryCount }))
        }
        onLongTermMemoryTopKChange={longTermMemoryTopK =>
          setValues(current => ({ ...current, longTermMemoryTopK }))
        }
        onSystemPromptChange={systemPrompt =>
          setValues(current => ({ ...current, systemPrompt }))
        }
        onToggleKnowledgeBaseSearch={(id, searchEnabled) =>
          setValues(current => ({
            ...current,
            knowledgeBases: current.knowledgeBases.map(base =>
              base.id === id ? { ...base, searchEnabled } : base
            ),
          }))
        }
        onUpdateKnowledgeBaseName={(id, name) =>
          setValues(current => ({
            ...current,
            knowledgeBases: current.knowledgeBases.map(base =>
              base.id === id ? { ...base, name } : base
            ),
          }))
        }
        onRemoveKnowledgeBase={id =>
          setValues(current => ({
            ...current,
            knowledgeBases: current.knowledgeBases.filter(
              base => base.id !== id
            ),
          }))
        }
        // 中文：此静态预览不运行导入服务，不能伪造已完成的知识资料。
        onImportKnowledgeBaseFiles={() => undefined}
        onAiProviderChange={activeAiProvider =>
          setValues(current => ({ ...current, activeAiProvider }))
        }
        onAiModelSelect={(providerId, modelId) =>
          setValues(current => ({
            ...current,
            aiSelectedModels: {
              ...current.aiSelectedModels,
              [providerId]: modelId,
            },
          }))
        }
        onEmbeddingProviderChange={activeEmbeddingProvider =>
          setValues(current => ({ ...current, activeEmbeddingProvider }))
        }
        onEmbeddingModelSelect={(providerId, modelId) =>
          setValues(current => ({
            ...current,
            embeddingSelectedModels: {
              ...current.embeddingSelectedModels,
              [providerId]: modelId,
            },
          }))
        }
        onByokCredentialDelete={async target => {
          setValues(current => ({
            ...current,
            byokCredentialSummariesByProvider: {
              ...current.byokCredentialSummariesByProvider,
              [target.providerId]: current.byokCredentialSummariesByProvider?.[
                target.providerId
              ]?.filter(item => item.credentialId !== target.credentialId),
            },
          }));
        }}
      />
    </ThemeScope>
  );
}

const meta = {
  title: 'Components/SettingsPage/Workspace',
  component: SettingsPage,
  decorators: basic.decorators,
  parameters: { layout: 'fullscreen' },
  args: example,
  render: args => <WorkspaceStory {...args} />,
} satisfies Meta<typeof SettingsPage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const General: Story = {};
export const AiServices: Story = { args: { initialSectionId: 'provider' } };
export const Voice: Story = { args: { initialSectionId: 'behavior' } };
export const Memory: Story = { args: { initialSectionId: 'knowledge-base' } };
export const Account: Story = { args: { initialSectionId: 'account' } };
/** 整个正式设置组件的主题验收入口，切换只更新色表，不复制页面。 */
export const LightWorkspace: Story = {
  args: { themePreferences: { mode: 'light', accent: 'mint' } },
};
export const DarkWorkspace: Story = {
  args: { themePreferences: { mode: 'dark', accent: 'mint' } },
};
