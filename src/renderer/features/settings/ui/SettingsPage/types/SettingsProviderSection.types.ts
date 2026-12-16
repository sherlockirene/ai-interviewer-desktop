import type { TtsSettingsViewState } from 'renderer/features/settings/model/ttsSettingsModel';
// Shared types for SettingsProviderSection and provider card rendering helpers.
import type {
  AiTaskParameterConfig,
  AiTaskParameterOverride,
  AiTaskType,
} from 'lib/ai/types';
import type {
  ByokAddFieldBindingKey,
  ByokAddFieldLabelToken,
  ByokAddProviderId,
  ByokCredentialEditTarget,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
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
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';
import type {
  MacosSttAuthorizationStatus,
  SttProviderId,
} from 'shared/stt/types';

export type AvailableText = {
  heading: string;
  description: string;
  sections: {
    text: { title: string; empty: string; typeLabel: string };
    embedding: { title: string; empty: string; typeLabel: string };
    stt: { title: string; empty: string; typeLabel: string };
    tts?: { title: string; empty: string; typeLabel: string };
    ocr: { title: string; empty: string; typeLabel: string };
  };
  selected: string;
  select: string;
  /** 本地内置能力的来源标记。 */
  local: string;
  modelLabel: string;
  modelPlaceholder: string;
  /** 中文：模型目录较长时显示的搜索框提示。 */
  modelSearchPlaceholder: string;
  /** 中文：搜索模型目录没有匹配项时显示的提示。 */
  modelSearchNoResults: string;
  modelRequiredHint: string;
  sttSwitchLockedHint: string;
  remove: string;
  removePending: string;
  removeFailed: string;
  revalidate: string;
  delete: string;
  removeByokHint: string;
  byokKeyLabel: string;
  byokKeyEmpty: string;
  byokKeyCopy: string;
  byokKeyDelete: string;
  profileLabel: string;
  profilePlaceholder: string;
  profileCreate: string;
  profileRename: string;
  profileDelete: string;
  profileSave: string;
  profileCancel: string;
  profileNameInput: string;
  profileDeleteConfirm: string;
  profileErrorMessages: Record<string, string>;
  addByokHeading: string;
  addByokExpand: string;
  addByokCollapse: string;
  addByokDescription: string;
  addByokProviderLabel: string;
  addByokProviderPlaceholder: string;
  addByokProviderOptions: Partial<Record<ByokAddProviderId, string>>;
  addByokLabelInput: string;
  /** BYOK field labels - derived from ByokAddFieldLabelToken */
  addByokLabels: Partial<Record<ByokAddFieldLabelToken, string>>;
  addByokSubmit: string;
  /** 中文：编辑已有凭据时的保存按钮文案。 */
  addByokUpdateSubmit: string;
  /** 中文：退出凭据编辑并清除表单草稿。 */
  addByokEditCancel: string;
  /** 中文：卡片凭据编辑入口和密钥显隐状态文案。 */
  editCredential: string;
  /** 中文：打开编辑器后读取指定凭据时显示的加载状态。 */
  editCredentialLoading: string;
  /** 中文：无法安全读取指定凭据时显示的错误提示。 */
  editCredentialLoadFailed: string;
  showSecret: string;
  hideSecret: string;
  addByokStatusIdle: string;
  addByokStatusValidating: string;
  addByokStatusSuccess: string;
  addByokStatusError: string;
  addByokErrorMessages: Record<string, string>;
  lastValidated: string;
  authStatusLabel: string;
  authStatusRefresh: string;
  authStatusRequestAccess: string;
  authStatusOpenSettings: string;
  authStatusCheck: string;
  authStatusNeedsAccess: string;
  authStatusStateMessages: {
    denied: string;
    restricted: string;
    unknown: string;
  };
  authStatusErrorMessages: Record<string, string>;
  authStatusValues: {
    unknown: string;
    authorized: string;
    denied: string;
    restricted: string;
    not_determined: string;
  };
  invalidReasons: Record<string, string>;
  modelErrorMessages: Record<AppErrorCode, string>;
  providerModelErrorMessages?: Partial<
    Record<string, Partial<Record<AppErrorCode, string>>>
  >;
  taskModelOverrides: {
    heading: string;
    description: string;
    expand: string;
    collapse: string;
    inherit: string;
    custom: string;
    modelSettings: string;
    resourceSettings: string;
    automaticBudget: string;
    customBudget: string;
    contextWindow: string;
    maxGeneration: string;
    defaultBudget: string;
    effectiveBudget: string;
    unsupportedBudget: string;
    clampedBudget: string;
    budgetHelp: string;
    modelCapabilityUnknown: string;
    /** 中文：任务模型不属于当前正式来源目录时展示的恢复提示。 */
    modelUnavailable: string;
    runtimeContextApplied: string;
    clientBudgetOnly: string;
    rows: Record<AiTaskType, string>;
  };
  providers: Partial<Record<AiProviderId, string>>;
  embeddingProviders: Partial<Record<EmbeddingProviderId, string>>;
  sttProviders: Partial<Record<SttProviderId, string>>;
};

export type IncompatibleKnowledgeBase = {
  id: string;
  name: string;
  providerLabel: string;
  providerId: string;
};

export type SettingsProviderSectionProps = {
  /** 中文：独立 TTS 设置状态与动作，复用能力目录和凭据体系。 */
  ttsSettings?: TtsSettingsViewState;
  /** 中文：集中管理的精确删除动作，不回退为当前所选凭据。 */
  onByokCredentialDelete?: (
    target: ByokSecretCredentialReference
  ) => Promise<void>;
  /** 中文：能力域导航目标，仅影响页签展示。 */
  settingsNavigationTarget?: SettingsNavigationTarget | null;
  heading: string;
  description: string;
  text: AvailableText;
  textAvailableProviders: AiProviderId[];
  activeAiProvider: AiProviderId | null;
  /** 中文：OCR 活动态由正式 Binding 派生，不能写死为始终选中。 */
  activeOcrProvider?: OcrProviderId | null;
  aiProviderOrigins?: Partial<Record<AiProviderId, 'byok' | 'server' | null>>;
  aiProviderSourceCapabilities?: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  providerLastValidatedAt: Partial<Record<AiProviderId, number | null>>;
  aiModelOptions: Partial<Record<AiProviderId, string[]>>;
  aiSelectedModels: Partial<Record<AiProviderId, string>>;
  aiTaskModelOverrides?: Partial<Record<AiTaskType, string | null>>;
  /** 中文：任务级自选模型在当前正式来源目录中的不可用状态。 */
  aiTaskModelOverrideUnavailable?: Partial<Record<AiTaskType, boolean>>;
  aiTaskParameterConfig?: AiTaskParameterConfig;
  /** 中文：设置唯一真相源中的全局生成额度。 */
  aiDefaultMaxOutputTokens?: number;
  /** 中文：只读的模型思考意图，用于公共有效预算计算。 */
  aiDefaultReasoning?: import('lib/ai/types').AiReasoningPreference;
  /** 中文：提交全局默认思考意图的唯一设置动作。 */
  onAiDefaultReasoningChange?: (
    value: import('lib/ai/types').AiReasoningPreference
  ) => void;
  /** 中文：全局额度修改仍调用唯一 Store 动作。 */
  onAiDefaultMaxOutputTokensChange?: (value: number) => void;
  /** 各 Provider 已验证模型的能力声明。 */
  /** 中文：按 Provider 和 BYOK/Server 来源隔离的模型能力快照。 */
  aiModelCapabilitiesBySource?: AiModelCapabilitiesBySource;
  aiProviderErrors: Partial<Record<AiProviderId, AppErrorCode | null>>;
  aiProviderHealth?: Partial<Record<AiProviderId, ProviderHealthState>>;
  /** 中文：由安全存储摘要统一提供，供各 Provider 卡片按 ID 展示凭据别名。 */
  byokCredentialSummariesByProvider?: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  aiByokSelectedKeyIds?: Partial<Record<AiProviderId, string>>;
  embeddingByokSelectedKeyIds?: Partial<Record<AiProviderId, string>>;
  incompatibleKnowledgeBases?: IncompatibleKnowledgeBase[];
  byokProfiles?: string[];
  byokActiveProfileId?: string;
  onAiModelChange: (providerId: AiProviderId, value: string) => void;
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
  /** 中文：正在编辑的 STT 安全凭据 ID；新增模式时为空。 */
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
  /** 中文：所有能力卡片通过同一个入口编辑其精确绑定的 BYOK 凭据。 */
  onByokCredentialEdit?: (
    /** 中文：由卡片 Binding 组成的精确编辑目标，不含任何密钥明文。 */
    target: ByokCredentialEditTarget
  ) => Promise<boolean>;
  embeddingAvailableProviders: EmbeddingProviderId[];
  activeEmbeddingProvider: EmbeddingProviderId | null;
  embeddingProviderOrigins?: Partial<
    Record<EmbeddingProviderId, 'byok' | 'server' | null>
  >;
  embeddingProviderSourceCapabilities?: Partial<
    Record<EmbeddingProviderId, { byok: boolean; server: boolean }>
  >;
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
  onEmbeddingModelChange: (
    providerId: EmbeddingProviderId,
    value: string
  ) => void;
  sttAvailableProviders: SttProviderId[];
  /** 中文：设置单例中当前有效的 STT Service 绑定列表。 */
  sttCapabilityBindings?: readonly CapabilityBinding[];
  /** 中文：设置单例中当前冻结的 STT 完整选择。 */
  sttCapabilitySelection?: CapabilitySelection | null;
  sttMacosAuthStatus?: MacosSttAuthorizationStatus | null;
  sttMacosAuthErrorCode?: string | null;
  sttSwitchLocked?: boolean;
  sttLastValidatedAt: Partial<Record<SttProviderId, number | null>>;
  sttProviderHealth?: Partial<Record<SttProviderId, ProviderHealthState>>;
  onAiProviderChange: (value: AiProviderId) => void;
  onAiProviderSourceChange?: (
    providerId: AiProviderId,
    source: 'byok' | 'server'
  ) => void;
  /** 中文：删除当前 Provider 的 BYOK 凭据；异步失败由卡片显示并允许重试。 */
  onAvailableProviderRemove: (providerId: AiProviderId) => void | Promise<void>;
  onAiProviderRevalidate?: (providerId: AiProviderId) => void | Promise<void>;
  onEmbeddingProviderChange: (value: EmbeddingProviderId) => void;
  onEmbeddingProviderRevalidate?: (providerId: EmbeddingProviderId) => void | Promise<void>;
  onEmbeddingProviderSourceChange?: (
    providerId: EmbeddingProviderId,
    source: 'byok' | 'server'
  ) => void;
  /** 中文：用户选择具体 STT Service 时的唯一回调。 */
  onSttServiceChange?: (
    providerId: SttProviderId,
    serviceId: string,
    source?: SttProviderSource,
    bindingId?: string
  ) => void;
  onRequestSttMacosAuthStatus?: () => void;
  /** 中文：移除指定 STT Service 的 BYOK 凭据及绑定。 */
  onSttProviderRemove: (
    providerId: SttProviderId,
    serviceId: string
  ) => void | Promise<void>;
  onSttProviderRevalidate?: (providerId: SttProviderId) => void | Promise<void>;
};
