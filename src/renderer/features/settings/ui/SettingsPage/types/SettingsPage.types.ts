// Types for SettingsPage props and callback contracts.
import type {
  AiTaskParameterConfig,
  AiTaskParameterOverride,
  AiTaskType,
} from 'lib/ai/types';
import type { ReactNode } from 'react';
import type { KnowledgeDocumentImportControl } from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import type { TtsSettingsViewState } from 'renderer/features/settings/model/ttsSettingsModel';
import type { InterfaceFontScale } from 'renderer/shared/ui/theme/interfaceTypography';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';

import type {
  ByokAddFieldBindingKey,
  ByokAddProviderId,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type {
  QuestionFormatStrategy,
  SettingsLanguagePreference,
  SttVadEngine,
} from 'renderer/store/settings/useSettingsStore';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { SttProviderSource } from 'renderer/store/settings/useSettingsStore';
import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import type { OcrProviderId } from 'shared/ocr/capabilityRoute';
import type {
  ByokSecretCredentialReference,
  ByokSecretCredentialSummary,
} from 'shared/secrets/types';
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';
import type { SttTuningPresetResolvedId } from 'shared/stt/sttTuningPresets';
import type {
  MacosSttAuthorizationStatus,
  SttProviderId,
  SttSessionMode,
} from 'shared/stt/types';

import type { KnowledgeBaseListItem } from '../sections/common/ui/SettingsKnowledgeBaseSection';
import type { IncompatibleKnowledgeBase } from './SettingsProviderSection.types';

export interface SettingsPageProps {
  /** 中文：由外层公共工具栏提供标题和返回按钮时隐藏页面内标题。 */
  hidePageHeader?: boolean;
  /** 中文：独立 TTS 设置状态与动作，复用能力目录和凭据体系。 */
  ttsSettings?: TtsSettingsViewState;
  /** 中文：正式容器提供的右侧通知入口；隔离预览可不提供。 */
  notificationControl?: ReactNode;
  /** 中文：集中管理删除明确凭据，不改变当前所选 Provider/source。 */
  onByokCredentialDelete?: (
    target: ByokSecretCredentialReference
  ) => Promise<void>;
  /** 中文：页面首次展示的分类，仅控制布局；通知定位可覆盖，不改变能力绑定。 */
  initialSectionId?:
    | 'general'
    | 'provider'
    | 'behavior'
    | 'knowledge-base'
    | 'shortcut'
    | 'diagnostics'
    | 'account';
  /** 中文：通知带来的暂态导航目标，不会变更任何能力设置。 */
  settingsNavigationTarget?: SettingsNavigationTarget | null;
  /** 中文：目标应用后由外层清除暂态导航状态。 */
  onSettingsNavigationTargetApplied?: () => void;
  authPanel?: ReactNode;
  longTermMemoryEnabled: boolean;
  autoSendEnabled: boolean;
  /** 中文：对方停止说话后自动提问等待的毫秒数。 */
  autoQuestionSilenceMs?: number;
  activeAiProvider: AiProviderId | null;
  /** 中文：OCR 固定卡片的活动态来自正式 OCR Selection/Binding。 */
  activeOcrProvider?: OcrProviderId | null;
  availableAiProviders: AiProviderId[];
  aiProviderOrigins?: Partial<Record<AiProviderId, 'byok' | 'server' | null>>;
  aiProviderSourceCapabilities?: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  embeddingProviderOrigins?: Partial<
    Record<EmbeddingProviderId, 'byok' | 'server' | null>
  >;
  embeddingProviderSourceCapabilities?: Partial<
    Record<EmbeddingProviderId, { byok: boolean; server: boolean }>
  >;
  providerLastValidatedAt: Partial<Record<AiProviderId, number | null>>;
  /** 中文：设置核心按实时业务意图解析出的当前 STT Service 模式。 */
  sttSessionMode?: SttSessionMode;
  sttAvailableProviders: SttProviderId[];
  /** 中文：设置单例中当前有效的 STT Service 绑定列表。 */
  sttCapabilityBindings?: readonly CapabilityBinding[];
  /** 中文：设置单例中当前冻结的 STT 完整选择。 */
  sttCapabilitySelection?: CapabilitySelection | null;
  sttLastValidatedAt: Partial<Record<SttProviderId, number | null>>;
  sttProviderHealth?: Partial<Record<SttProviderId, ProviderHealthState>>;
  sttSwitchLocked?: boolean;
  sttMacosAuthStatus?: MacosSttAuthorizationStatus | null;
  sttMacosAuthErrorCode?: string | null;
  sttAutoCommitSilenceMs: number;
  sttAutoCommitMinChars: number;
  sttSentenceWindowSec?: number;
  sttSentenceTrimLeadingSilence?: boolean;
  sttSentenceMinSpeechMs?: number;
  sttVadEngine?: SttVadEngine;
  sttVadCompactEnabled?: boolean;
  sttTuningConfig?: SttTuningConfig;
  sttTuningPresetSelection?: SttTuningPresetResolvedId;
  sttTuningCustomSnapshot?: SttTuningConfig;
  questionFormatStrategy: QuestionFormatStrategy;
  overlayOpacity: number;
  alwaysOnTop: boolean;
  hotkeyHint: string;
  languagePreference?: SettingsLanguagePreference;
  /** 用户选择的外观和操作主题色。 */
  themePreferences?: ThemePreferences;
  /** 只保存公开 UI 偏好，不改变业务设置。 */
  onThemePreferencesChange?: (value: ThemePreferences) => void;
  /** 中文：当前界面字体家族；空值代表系统默认字体。 */
  uiFontFamily?: string | null;
  /** 中文：保存用户选择的系统字体家族；空值恢复系统默认。 */
  onUiFontFamilyChange?: (value: string | null) => void;
  /** 中文：当前全局界面文字比例偏好；不影响业务数据与状态。 */
  uiFontScale?: InterfaceFontScale;
  /** 中文：保存全局界面字号档位。 */
  onUiFontScaleChange?: (value: InterfaceFontScale) => void;
  shortTermMemoryEnabled: boolean;
  shortTermMemoryCount: number;
  longTermMemoryTopK: number;
  knowledgeBases: KnowledgeBaseListItem[];
  // Interview context props (optional for backward compatibility)
  interviewContextEnabled?: boolean;
  onToggleInterviewContextEnabled?: () => void;
  interviewContextAutoExtract?: boolean;
  onToggleInterviewContextAutoExtract?: () => void;
  onToggleLongTermMemory: () => void;
  onToggleAutoSend: () => void;
  /** 中文：保存自动提问等待时间。 */
  onAutoQuestionSilenceMsChange?: (value: number) => void;
  onAiProviderChange: (value: AiProviderId) => void;
  onAiProviderSourceChange?: (
    providerId: AiProviderId,
    source: 'byok' | 'server'
  ) => void;
  /** 中文：选择 Provider 下具体 STT Service 的回调。 */
  onSttServiceChange?: (
    providerId: SttProviderId,
    serviceId: string,
    source?: SttProviderSource,
    bindingId?: string
  ) => void;
  /** 中文：所有 BYOK 能力卡片共用凭据编辑入口，目标来自卡片精确 Binding。 */
  onByokCredentialEdit?: (
    /** 中文：能力域和精确凭据引用；不包含明文秘密。 */
    target: ByokCredentialEditTarget
  ) => Promise<boolean>;
  /** 中文：移除指定 STT Service 的 BYOK 凭据及绑定。 */
  onSttProviderRemove: (
    providerId: SttProviderId,
    serviceId: string
  ) => void | Promise<void>;
  onSttProviderRevalidate?: (providerId: SttProviderId) => void | Promise<void>;
  onRefreshSttMacosAuthStatus?: () => void;
  onRequestSttMacosAuthStatus?: () => void;
  onSttAutoCommitSilenceMsChange: (value: number) => void;
  onSttAutoCommitMinCharsChange: (value: number) => void;
  onSttSentenceWindowSecChange?: (value: number) => void;
  onSttSentenceTrimLeadingSilenceChange?: (value: boolean) => void;
  onSttSentenceMinSpeechMsChange?: (value: number) => void;
  onSttVadEngineChange?: (value: SttVadEngine) => void;
  onSttVadCompactEnabledChange?: (value: boolean) => void;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
  onSttTuningPresetSelectionChange?: (value: SttTuningPresetResolvedId) => void;
  onSttTuningCustomSnapshotChange?: (value: Partial<SttTuningConfig>) => void;
  onResetSttTuningConfig?: () => void;
  onQuestionFormatStrategyChange: (value: QuestionFormatStrategy) => void;
  aiModelOptions: Partial<Record<AiProviderId, string[]>>;
  aiSelectedModels: Partial<Record<AiProviderId, string>>;
  aiTaskModelOverrides?: Partial<Record<AiTaskType, string | null>>;
  /** 中文：任务级模型是否因当前 Provider/source 目录变化而不可用。 */
  aiTaskModelOverrideUnavailable?: Partial<Record<AiTaskType, boolean>>;
  aiTaskParameterConfig?: AiTaskParameterConfig;
  /** 中文：设置唯一真相源中的全局生成额度。 */
  aiDefaultMaxOutputTokens?: number;
  /** 中文：唯一设置快照中的模型思考意图，预算展示不得另建状态。 */
  aiDefaultReasoning?: import('lib/ai/types').AiReasoningPreference;
  /** 中文：提交全局默认思考意图的唯一设置动作。 */
  onAiDefaultReasoningChange?: (
    value: import('lib/ai/types').AiReasoningPreference
  ) => void;
  /** 中文：全局额度修改仍调用唯一 Store 动作。 */
  onAiDefaultMaxOutputTokensChange?: (value: number) => void;
  /** 各 Provider 已验证模型的能力声明，用于展示真实自动预算。 */
  /** 中文：按 Provider 和 BYOK/Server 来源隔离的模型能力快照。 */
  aiModelCapabilitiesBySource?: AiModelCapabilitiesBySource;
  aiProviderErrors: Partial<Record<AiProviderId, AppErrorCode | null>>;
  aiProviderHealth?: Partial<Record<AiProviderId, ProviderHealthState>>;
  /** 中文：所有 Provider 共用安全存储返回的非敏感凭据摘要。 */
  byokCredentialSummariesByProvider?: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  aiByokSelectedKeyIds?: Partial<Record<AiProviderId, string>>;
  embeddingByokSelectedKeyIds?: Partial<Record<AiProviderId, string>>;
  byokProfiles?: string[];
  byokActiveProfileId?: string;
  onAiModelSelect: (providerId: AiProviderId, value: string) => void;
  onAiTaskModelOverrideChange?: (
    taskType: AiTaskType,
    value: string | null
  ) => void;
  onAiTaskParameterOverrideChange?: (
    providerId: string,
    modelId: string,
    taskType: AiTaskType,
    value: AiTaskParameterOverride | null
  ) => void;
  onByokActiveProfileChange?: (profileId: string) => void | Promise<void>;
  onByokProfileCreate?: (profileId: string) => void | Promise<void>;
  onByokProfileRename?: (
    currentProfileId: string,
    nextProfileId: string
  ) => void | Promise<void>;
  onByokProfileDelete?: (profileId: string) => void | Promise<void>;
  byokProfileError?: string | null;
  onAiByokKeySelect?: (providerId: AiProviderId, keyId: string) => void;
  onAiByokKeyCopy?: (providerId: AiProviderId) => void | Promise<void>;
  onAiByokKeyDelete?: (providerId: AiProviderId) => void | Promise<void>;
  onEmbeddingByokKeySelect?: (
    providerId: EmbeddingProviderId,
    keyId: string
  ) => void;
  onEmbeddingByokKeyCopy?: (
    providerId: EmbeddingProviderId
  ) => void | Promise<void>;
  onEmbeddingByokKeyDelete?: (
    providerId: EmbeddingProviderId
  ) => void | Promise<void>;
  byokAddProvider?: ByokAddProviderId;
  byokAddLabel?: string;
  byokAddFieldValues?: Partial<Record<ByokAddFieldBindingKey, string>>;
  byokAddStatus?: 'idle' | 'validating' | 'success' | 'error';
  byokAddErrorMessage?: string | null;
  /** 中文：正在编辑的安全凭据档案 ID；新增模式时为空。 */
  editingCredentialId?: string | null;
  onByokAddProviderChange?: (value: ByokAddProviderId) => void;
  onByokAddLabelChange?: (value: string) => void;
  onByokAddFieldValueChange?: (
    bindingKey: ByokAddFieldBindingKey,
    value: string
  ) => void;
  onByokAddSubmit?: () => void | Promise<void>;
  /** 中文：放弃 BYOK 凭据编辑并清除未提交的明文草稿。 */
  onByokAddCancel?: () => void;
  embeddingAvailableProviders: EmbeddingProviderId[];
  activeEmbeddingProvider: EmbeddingProviderId | null;
  embeddingProviderLastValidatedAt: Partial<
    Record<EmbeddingProviderId, number | null>
  >;
  embeddingModelOptions: Partial<Record<EmbeddingProviderId, string[]>>;
  embeddingSelectedModels: Partial<Record<EmbeddingProviderId, string>>;
  embeddingProviderErrors: Partial<
    Record<EmbeddingProviderId, AppErrorCode | null>
  >;
  embeddingProviderHealth?: Partial<
    Record<EmbeddingProviderId, ProviderHealthState>
  >;
  incompatibleKnowledgeBases?: IncompatibleKnowledgeBase[];
  onEmbeddingModelSelect: (
    providerId: EmbeddingProviderId,
    value: string
  ) => void;
  onEmbeddingProviderChange: (value: EmbeddingProviderId) => void;
  onEmbeddingProviderRevalidate?: (providerId: EmbeddingProviderId) => void | Promise<void>;
  onEmbeddingProviderSourceChange?: (
    providerId: EmbeddingProviderId,
    source: 'byok' | 'server'
  ) => void;
  onAvailableProviderRemove: (providerId: AiProviderId) => void;
  onAiProviderRevalidate?: (providerId: AiProviderId) => void | Promise<void>;
  onOverlayOpacityChange: (value: number) => void;
  onToggleAlwaysOnTop: () => void;
  onLanguagePreferenceChange?: (value: SettingsLanguagePreference) => void;
  aiRequestTimeoutMs: number;
  onAiRequestTimeoutMsChange: (value: number) => void;
  onToggleShortTermMemory: () => void;
  onShortTermMemoryCountChange: (value: number) => void;
  onLongTermMemoryTopKChange: (value: number) => void;
  onToggleKnowledgeBaseSearch: (id: string, enabled: boolean) => void;
  /** 中文：按当前设置知识库身份删除该库。 */
  onRemoveKnowledgeBase: (id: string) => void;
  /** 中文：更新当前知识库名称。 */
  onUpdateKnowledgeBaseName: (id: string, name: string) => void;
  /** 中文：将同一批文件导入同一个新库或指定已有库。 */
  onImportKnowledgeBaseFiles: (input: {
    /** 中文：新建库时使用的名称；追加到已有库时忽略。 */
    name: string;
    /** 中文：一次拖放或选择收集的文件清单。 */
    files: File[];
    /** 中文：可选的已有知识库身份。 */
    targetKnowledgeBaseId?: string;
  }) => void;
  /** 中文：正式设置容器提供共享解析、预览和索引状态。 */
  knowledgeImport?: KnowledgeDocumentImportControl;
  systemPrompt: string;
  onSystemPromptChange: (value: string) => void;
  isEmbedded?: boolean;
}
