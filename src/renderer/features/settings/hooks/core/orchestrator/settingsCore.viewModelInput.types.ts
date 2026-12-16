// Type definitions for the view-model input composer.
import type { AiTaskParameterConfig, AiTaskType } from 'lib/ai/types';
import type { SettingsPageProps } from 'renderer/features/settings/ui';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type {
  EmbeddingProviderId,
  SettingsLanguagePreference,
} from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { CapabilitySource } from 'shared/capabilities/capabilitySelection';

import type { mapKnowledgeBaseListItems } from '../mappers/settingsCore.configMapping';
import type { buildSettingCoreOrchestration } from './coreOrchestrator';
import type { buildSettingCoreViewModel } from './settingsCore.viewModel';

type BuildCoreViewModelInputResult = Parameters<
  typeof buildSettingCoreViewModel
>[0];
type CoreOrchestrationResult = ReturnType<typeof buildSettingCoreOrchestration>;

export type QuestionFormatInput =
  | SettingsPageProps['questionFormatStrategy']
  | 'default';
export type MacosAuthStatusInput =
  | SettingsPageProps['sttMacosAuthStatus']
  | 'unknown';

export type BuildCoreViewModelInputArgs = {
  /** 中文：设置层按实时业务意图解析出的 STT Service 模式。 */
  sttSessionMode?: SettingsPageProps['sttSessionMode'];
  /** 中文：由正式能力选择派生的 AI Provider；凭据验证状态不参与选中态。 */
  activeAiProvider: SettingsPageProps['activeAiProvider'];
  /** 中文：由正式 AI Binding 冻结的来源，用于校准设置卡片的来源展示。 */
  activeAiSource: CapabilitySource | null;
  /** 中文：由正式 Embedding Binding 冻结的来源，用于校准能力卡片展示。 */
  activeEmbeddingSource: CapabilitySource | null;
  providerValidation: {
    providerState: {
      lastValidatedAt: SettingsPageProps['providerLastValidatedAt'];
      availableProviders: SettingsPageProps['availableAiProviders'];
    };
  };
  sttValidation: {
    sttValidationState: {
      lastValidatedAt: SettingsPageProps['sttLastValidatedAt'];
    };
    macosAuthStatus: MacosAuthStatusInput;
    macosAuthErrorCode: SettingsPageProps['sttMacosAuthErrorCode'];
    handleSttRemove: SettingsPageProps['onSttProviderRemove'];
    refreshMacosAuthStatus: () => Promise<unknown> | undefined;
    requestMacosAuthorization: () => Promise<unknown> | undefined;
  };
  capabilityBindings: {
    aiProviderOrigins: SettingsPageProps['aiProviderOrigins'];
    aiProviderSourceCapabilities: SettingsPageProps['aiProviderSourceCapabilities'];
    handleAvailableProviderRemove: SettingsPageProps['onAvailableProviderRemove'];
    /** 中文：把 UI 凭据选择同步到当前正式 Binding；非活动 Provider 不改当前路由。 */
    bindSelectedCredential?: (
      domain: 'ai' | 'embedding',
      providerId: AiProviderId | EmbeddingProviderId,
      keyId: string
    ) => void;
    byokKeysSummary: {
      /** 中文：凭据摘要读取失败时说明无法读取，而非表示无凭据。 */
      credentialSnapshotError: string | null;
      /** 中文：已接线的精确凭据删除动作，不触发选择动作。 */
      deleteCredential?: SettingsPageProps['onByokCredentialDelete'];
      summaries: NonNullable<
        SettingsPageProps['byokCredentialSummariesByProvider']
      >;
      selectedKeyIdByAiProvider: NonNullable<
        SettingsPageProps['aiByokSelectedKeyIds']
      >;
      selectedKeyIdByEmbeddingProvider: NonNullable<
        SettingsPageProps['embeddingByokSelectedKeyIds']
      >;
      setSelectedKeyId: (
        providerId: AiProviderId | EmbeddingProviderId,
        keyId: string,
        domain: 'ai' | 'embedding'
      ) => void;
      copySelectedKey: (
        providerId: AiProviderId | EmbeddingProviderId,
        domain: 'ai' | 'embedding'
      ) => void | Promise<void>;
      deleteSelectedKey: (
        providerId: AiProviderId | EmbeddingProviderId,
        domain: 'ai' | 'embedding'
      ) => void | Promise<void>;
    };
    byokAddBindings: {
      onByokAddProviderChange: NonNullable<
        SettingsPageProps['onByokAddProviderChange']
      >;
      onByokAddLabelChange: NonNullable<
        SettingsPageProps['onByokAddLabelChange']
      >;
    };
    byokAddFieldValues: NonNullable<SettingsPageProps['byokAddFieldValues']>;
    /** 中文：直接把表单字段变更写入受控草稿，不增加转发函数。 */
    setByokAddFieldValue: NonNullable<
      SettingsPageProps['onByokAddFieldValueChange']
    >;
    byokProfileSwitcher: {
      profiles: NonNullable<SettingsPageProps['byokProfiles']>;
      activeProfileId: SettingsPageProps['byokActiveProfileId'];
      errorMessage: SettingsPageProps['byokProfileError'];
    };
    byokProfileBindings: {
      onByokActiveProfileChange: NonNullable<
        SettingsPageProps['onByokActiveProfileChange']
      >;
      onByokProfileCreate: NonNullable<
        SettingsPageProps['onByokProfileCreate']
      >;
      onByokProfileRename: NonNullable<
        SettingsPageProps['onByokProfileRename']
      >;
      onByokProfileDelete: NonNullable<
        SettingsPageProps['onByokProfileDelete']
      >;
    };
    embeddingProviderOrigins: SettingsPageProps['embeddingProviderOrigins'];
    embeddingProviderSourceCapabilities: SettingsPageProps['embeddingProviderSourceCapabilities'];
    embeddingSourceBindings: {
      onEmbeddingProviderSourceChange: NonNullable<
        SettingsPageProps['onEmbeddingProviderSourceChange']
      >;
    };
    /** 中文：传递给设置页的有效 STT Binding 与冻结选择。 */
    sttCapabilityBindings?: SettingsPageProps['sttCapabilityBindings'];
    sttCapabilitySelection?: SettingsPageProps['sttCapabilitySelection'];
    providerHealth: {
      ai: Partial<Record<AiProviderId, ProviderHealthState>>;
      embedding: Partial<Record<EmbeddingProviderId, ProviderHealthState>>;
      stt: Partial<Record<string, ProviderHealthState>>;
    };
    selectedAiModelErrors?: Partial<Record<AiProviderId, AppErrorCode | null>>;
  };
  derived: {
    aiModelOptions: SettingsPageProps['aiModelOptions'];
    aiSelectedModels: SettingsPageProps['aiSelectedModels'];
    embeddingAvailableProviders: SettingsPageProps['embeddingAvailableProviders'];
    embeddingModelOptions: SettingsPageProps['embeddingModelOptions'];
    embeddingSelectedModels: SettingsPageProps['embeddingSelectedModels'];
  };
  handlers: Pick<
    CoreOrchestrationResult['handlers'],
    | 'handleAiModelSelect'
    | 'handleEmbeddingProviderSelect'
    | 'handleEmbeddingModelSelect'
    | 'handleOverlayOpacityChange'
    | 'handleToggleAlwaysOnTop'
    | 'handleToggleLongTermMemory'
    | 'handleToggleKnowledgeBaseSearch'
    | 'handleRemoveKnowledgeBase'
    | 'handleUpdateKnowledgeBaseName'
    | 'handleImportKnowledgeBaseFiles'
  >;
  values: {
    sttAvailableProviders: SettingsPageProps['sttAvailableProviders'];
    sttAutoCommitSilenceMs: SettingsPageProps['sttAutoCommitSilenceMs'];
    sttAutoCommitMinChars: SettingsPageProps['sttAutoCommitMinChars'];
    sttSentenceWindowSec: NonNullable<
      SettingsPageProps['sttSentenceWindowSec']
    >;
    sttSentenceTrimLeadingSilence: NonNullable<
      SettingsPageProps['sttSentenceTrimLeadingSilence']
    >;
    sttSentenceMinSpeechMs: NonNullable<
      SettingsPageProps['sttSentenceMinSpeechMs']
    >;
    sttVadEngine: NonNullable<SettingsPageProps['sttVadEngine']>;
    sttVadCompactEnabled: NonNullable<
      SettingsPageProps['sttVadCompactEnabled']
    >;
    sttTuningConfig: NonNullable<SettingsPageProps['sttTuningConfig']>;
    sttTuningPresetSelection: NonNullable<
      SettingsPageProps['sttTuningPresetSelection']
    >;
    sttTuningCustomSnapshot: NonNullable<
      SettingsPageProps['sttTuningCustomSnapshot']
    >;
    questionFormatStrategy: QuestionFormatInput;
    overlayOpacity: SettingsPageProps['overlayOpacity'];
    alwaysOnTop: SettingsPageProps['alwaysOnTop'];
    hotkeyHint: SettingsPageProps['hotkeyHint'];
    language: SettingsLanguagePreference;
    /** 从正式设置 Store 读取的外观偏好。 */
    themePreferences?: SettingsPageProps['themePreferences'];
    /** 中文：从唯一设置 Store 读取的系统字体家族偏好。 */
    uiFontFamily?: SettingsPageProps['uiFontFamily'];
    /** 中文：从唯一设置 Store 读取的全局字号档位。 */
    uiFontScale?: SettingsPageProps['uiFontScale'];
    longTermMemoryEnabled: SettingsPageProps['longTermMemoryEnabled'];
    autoSendEnabled: SettingsPageProps['autoSendEnabled'];
    autoQuestionSilenceMs?: SettingsPageProps['autoQuestionSilenceMs'];
    shortTermMemoryEnabled: SettingsPageProps['shortTermMemoryEnabled'];
    shortTermMemoryCount: SettingsPageProps['shortTermMemoryCount'];
    longTermMemoryTopK: SettingsPageProps['longTermMemoryTopK'];
    aiRequestTimeoutMs: SettingsPageProps['aiRequestTimeoutMs'];
    systemPrompt: SettingsPageProps['systemPrompt'];
    aiAvailableProviders: SettingsPageProps['availableAiProviders'];
    /** 中文：由正式 OCR Binding 派生的 Provider 活动态。 */
    activeOcrProvider: SettingsPageProps['activeOcrProvider'];
    aiProviderErrors?: SettingsPageProps['aiProviderErrors'];
    embeddingModelErrorCodes: SettingsPageProps['embeddingProviderErrors'];
    activeEmbeddingProvider: SettingsPageProps['activeEmbeddingProvider'];
    knowledgeBases: Parameters<typeof mapKnowledgeBaseListItems>[0];
    incompatibleKnowledgeBases?: SettingsPageProps['incompatibleKnowledgeBases'];
    ollamaModelErrorCode?: AppErrorCode | null;
    byokAddProvider?: SettingsPageProps['byokAddProvider'];
    byokAddLabel?: SettingsPageProps['byokAddLabel'];
    byokAddStatus?: SettingsPageProps['byokAddStatus'];
    byokAddErrorMessage?: SettingsPageProps['byokAddErrorMessage'];
    /** 中文：正在编辑的安全凭据 ID；为空时表单处于新增状态。 */
    editingCredentialId?: SettingsPageProps['editingCredentialId'];
    interviewContextEnabled?: SettingsPageProps['interviewContextEnabled'];
    interviewContextAutoExtract?: SettingsPageProps['interviewContextAutoExtract'];
    aiTaskModelOverrides?: Partial<Record<AiTaskType, string | null>>;
    /** 中文：当前冻结来源目录中不可用的任务级模型覆盖。 */
    aiTaskModelOverrideUnavailable?: Partial<Record<AiTaskType, boolean>>;
    aiTaskParameterConfig?: AiTaskParameterConfig;
    /** 中文：设置唯一真相源中的全局生成额度。 */
    aiDefaultMaxOutputTokens?: number;
    /** 中文：设置唯一真相源的模型思考意图，只投影到页面，不复制状态。 */
    aiDefaultReasoning?: SettingsPageProps['aiDefaultReasoning'];
    aiModelCapabilitiesBySource?: SettingsPageProps['aiModelCapabilitiesBySource'];
  };
  callbacks: {
    /** 中文：唯一 Store 的默认生成上限动作。 */
    onAiDefaultMaxOutputTokensChange?: (value: number) => void;
    /** 中文：提交全局思考意图的 Store 动作。 */
    onAiDefaultReasoningChange?: (
      value: import('lib/ai/types').AiReasoningPreference
    ) => void;
    onToggleAutoSend: SettingsPageProps['onToggleAutoSend'];
    onAutoQuestionSilenceMsChange?: SettingsPageProps['onAutoQuestionSilenceMsChange'];
    onQuestionFormatStrategyChange: SettingsPageProps['onQuestionFormatStrategyChange'];
    onSttAutoCommitSilenceMsChange: SettingsPageProps['onSttAutoCommitSilenceMsChange'];
    onSttAutoCommitMinCharsChange: SettingsPageProps['onSttAutoCommitMinCharsChange'];
    onSttSentenceWindowSecChange: NonNullable<
      SettingsPageProps['onSttSentenceWindowSecChange']
    >;
    onSttSentenceTrimLeadingSilenceChange: NonNullable<
      SettingsPageProps['onSttSentenceTrimLeadingSilenceChange']
    >;
    onSttSentenceMinSpeechMsChange: NonNullable<
      SettingsPageProps['onSttSentenceMinSpeechMsChange']
    >;
    onSttVadEngineChange: NonNullable<
      SettingsPageProps['onSttVadEngineChange']
    >;
    onSttVadCompactEnabledChange: NonNullable<
      SettingsPageProps['onSttVadCompactEnabledChange']
    >;
    onSttTuningConfigChange: NonNullable<
      SettingsPageProps['onSttTuningConfigChange']
    >;
    onSttTuningPresetSelectionChange: NonNullable<
      SettingsPageProps['onSttTuningPresetSelectionChange']
    >;
    onSttTuningCustomSnapshotChange: NonNullable<
      SettingsPageProps['onSttTuningCustomSnapshotChange']
    >;
    onResetSttTuningConfig: NonNullable<
      SettingsPageProps['onResetSttTuningConfig']
    >;
    onAiRequestTimeoutMsChange: SettingsPageProps['onAiRequestTimeoutMsChange'];
    onToggleShortTermMemory: SettingsPageProps['onToggleShortTermMemory'];
    onShortTermMemoryCountChange: SettingsPageProps['onShortTermMemoryCountChange'];
    onLongTermMemoryTopKChange: SettingsPageProps['onLongTermMemoryTopKChange'];
    onSystemPromptChange: SettingsPageProps['onSystemPromptChange'];
    onAiTaskModelOverrideChange?: NonNullable<
      SettingsPageProps['onAiTaskModelOverrideChange']
    >;
    onAiTaskParameterOverrideChange?: NonNullable<
      SettingsPageProps['onAiTaskParameterOverrideChange']
    >;
    onLanguagePreferenceChange?: NonNullable<
      SettingsPageProps['onLanguagePreferenceChange']
    >;
    /** 主题偏好保存动作，不经 Provider 逻辑转发。 */
    onThemePreferencesChange?: SettingsPageProps['onThemePreferencesChange'];
    /** 中文：界面字体选择直接保存到唯一设置 Store。 */
    onUiFontFamilyChange?: SettingsPageProps['onUiFontFamilyChange'];
    /** 中文：界面字号选择直接保存到唯一设置 Store。 */
    onUiFontScaleChange?: SettingsPageProps['onUiFontScaleChange'];
    onAiProviderChange: SettingsPageProps['onAiProviderChange'];
    /** 中文：设置页选择具体 STT Service 的回调。 */
    onSttServiceChange?: NonNullable<SettingsPageProps['onSttServiceChange']>;
    onAiProviderRevalidate?: NonNullable<
      SettingsPageProps['onAiProviderRevalidate']
    >;
    onAiProviderSourceChange?: (
      /** 中文：用户正在切换来源的 AI Provider。 */
      providerId: AiProviderId,
      /** 中文：设置页选择的目标执行来源。 */
      source: 'byok' | 'server',
      /** 中文：目标为 BYOK 时当前选择的凭据 ID，不包含密钥明文。 */
      credentialId?: string
    ) => void;
    onEmbeddingProviderRevalidate?: NonNullable<
      SettingsPageProps['onEmbeddingProviderRevalidate']
    >;
    onSttProviderRevalidate?: NonNullable<
      SettingsPageProps['onSttProviderRevalidate']
    >;
    /** 中文：所有 BYOK 能力卡片使用同一编辑入口和精确凭据引用。 */
    onByokCredentialEdit?: SettingsPageProps['onByokCredentialEdit'];
    onByokAddSubmit?: SettingsPageProps['onByokAddSubmit'];
    onByokAddCancel?: SettingsPageProps['onByokAddCancel'];
    onToggleInterviewContextEnabled?: SettingsPageProps['onToggleInterviewContextEnabled'];
    onToggleInterviewContextAutoExtract?: SettingsPageProps['onToggleInterviewContextAutoExtract'];
  };
};
