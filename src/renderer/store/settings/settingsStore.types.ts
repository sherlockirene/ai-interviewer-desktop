// Settings store public types and action contracts.
import type { AiTaskType } from 'lib/ai/types';
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import type { InterfaceFontScale } from 'renderer/shared/ui/theme/interfaceTypography';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
import type {
  AuthAiReserveEstimate,
  AuthAiReservePolicy,
} from 'shared/auth/types';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityCredentialIdentity,
  CapabilityModelCatalogSource,
} from 'shared/capabilities/modelCatalog';
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';
import type { SttTuningPresetResolvedId } from 'shared/stt/sttTuningPresets';
import type {
  AuthenticatedDomainSelection,
  FocusModeSettings,
  ProviderHealthState,
  SettingsLanguagePreference,
  SettingsSnapshot,
} from './settingsStoreDefaults';

// Defines the user-facing formatting strategy for question cleanup.
export type QuestionFormatStrategy = 'basic' | 'structured';
export type EmbeddingProviderId = 'openai' | 'ollama' | 'aliyun';
export type ProviderSource = 'byok' | 'server';
/** 中文：STT 额外支持的本地来源；远程能力仍只允许 BYOK/Server。 */
export type SttProviderSource = ProviderSource | 'local';
export type SttVadEngine = 'energy' | 'silero';
export type { CapabilityDomain } from 'shared/capabilities/capabilitySelection';
import type { CapabilityDomain } from 'shared/capabilities/capabilitySelection';

// Teleprompter panel settings
export type TeleprompterFontSize = 'sm' | 'base' | 'lg';
export type TeleprompterLineHeight = 'compact' | 'comfortable' | 'relaxed';

export interface TeleprompterSettings {
  enabled: boolean;
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll: boolean;
  scrollSpeed: number;
  focusMode: boolean;
  /** 提词器面板宽度百分比 (20-50)，默认 30 */
  panelWidthPercent: number;
  /** 重复滚动：滚到底部后自动回到顶部继续滚动 */
  repeatScroll: boolean;
  /** 重复滚动停留时间（秒），1-10，默认 4 */
  repeatDelay: number;
}

export interface SettingsState extends SettingsSnapshot {
  /** 中文：记录本机已确认的许可协议版本；传 null 用于撤销确认状态。 */
  setAcceptedEulaVersion: (version: string | null) => void;
  /** 保存主题偏好；参数只含外观意图，不影响业务设置。 */
  setThemePreferences: (value: ThemePreferences) => void;
  /** 中文：保存界面字体家族；空值恢复系统默认字体。 */
  setUiFontFamily: (value: string | null) => void;
  /** 中文：保存全局界面文字比例偏好，不影响业务状态。 */
  setUiFontScale: (value: InterfaceFontScale) => void;
  setLanguage: (value: SettingsLanguagePreference) => void;
  setOverlayOpacity: (value: number) => void;
  setSelectedAudioDeviceId: (value: string | null) => void;
  setLocalAudioCaptureEnabled: (value: boolean) => void;
  setLocalAudioDeviceId: (value: string | null) => void;
  setSttAutoCommitSilenceMs: (value: number) => void;
  setSttAutoCommitMinChars: (value: number) => void;
  setSttSentenceWindowSec: (value: number) => void;
  setSttSentenceTrimLeadingSilence: (value: boolean) => void;
  setSttSentenceMinSpeechMs: (value: number) => void;
  setSttVadEngine: (value: SttVadEngine) => void;
  setSttVadCompactEnabled: (value: boolean) => void;
  setSttTuningConfig: (value: Partial<SttTuningConfig>) => void;
  setSttTuningPresetSelection: (value: SttTuningPresetResolvedId) => void;
  setSttTuningCustomSnapshot: (value: Partial<SttTuningConfig>) => void;
  resetSttTuningActivePreset: () => void;
  setQuestionFormatStrategy: (value: QuestionFormatStrategy) => void;
  setDomainLastAuthenticatedSelectionForUser: (
    userId: string,
    domain: CapabilityDomain,
    selection: AuthenticatedDomainSelection
  ) => void;
  setByokActiveProfileId: (value: string) => void;
  /** 中文：新增或更新一个已独立验证的 Provider Service 能力绑定。 */
  upsertCapabilityBinding: (binding: CapabilityBinding) => void;
  /** 中文：注销后移除指定来源的 Binding，避免失效 Server 能力继续展示或被选中。 */
  removeCapabilityBindingsBySource: (
    /** 中文：要从全局能力目录移除的来源。 */
    source: CapabilityBinding['source']
  ) => void;
  /** 中文：按账户目录撤销的精确 Binding ID 移除 Server Service。 */
  removeCapabilityBindingsById: (
    /** 中文：应从设置单例和正式选择中一并删除的 Binding ID。 */
    bindingIds: readonly string[]
  ) => void;
  /** 中文：凭据从安全存储删除后，原子清理对应 Binding、模型目录和能力快照。 */
  removeByokCredentialReferences: (
    /** 中文：已删除凭据所属的 Provider。 */
    providerId: AiProviderId,
    /** 中文：被删除凭据的档案和稳定 ID，不包含密钥明文。 */
    credential: CapabilityCredentialIdentity
  ) => void;
  /** 中文：一次性迁移旧凭据引用，并原子更新域选择与 AI 任务选择。 */
  applyCapabilityBindingMigration: (
    /** 中文：已归一为统一凭据身份的 Binding 与重映射 Selection。 */
    migration: import(
      'shared/capabilities/capabilitySelectionMigration'
    ).MigratedCapabilityBindingReferences
  ) => void;
  /** 中文：一次性保存当前能力域的完整 Provider/Service/Source 选择。 */
  setCapabilitySelection: (
    selection: CapabilitySelection,
    origin?: import('./capabilitySelectionAudit').CapabilitySelectionOrigin
  ) => void;
  /** 中文：一次性保存已验证 Binding 及其正式 Selection，禁止拆成多次镜像写入。 */
  setCapabilityRoute: (
    binding: CapabilityBinding,
    origin?: import('./capabilitySelectionAudit').CapabilitySelectionOrigin
  ) => void;
  setCapabilityFallbackEnabled: (value: boolean) => void;
  setCapabilityFallbackCloudAllowed: (value: boolean) => void;
  /** 中文：清除当前能力域的完整能力选择，不触发其他能力域变更。 */
  clearCapabilitySelection: (
    domain: CapabilityDomain,
    origin?: import('./capabilitySelectionAudit').CapabilitySelectionOrigin
  ) => void;
  setDomainProviderSource: (
    domain: CapabilityDomain,
    providerId: string,
    source: SttProviderSource,
    /** 中文：切换活动 AI 路由到 BYOK 时传入设置页当前选中的凭据 ID。 */
    credentialId?: string
  ) => void;
  setDomainProviderHealth: (
    domain: CapabilityDomain,
    providerId: string,
    value: ProviderHealthState | null
  ) => void;
  setAiAvailableProviders: (value: AiProviderId[]) => void;
  setAiServerManagedProviders: (value: AiProviderId[]) => void;
  setAiServerDualChannelPricingProviders: (value: AiProviderId[]) => void;
  setAiServerReserveEstimates: (
    value: Partial<Record<AiProviderId, AuthAiReserveEstimate>>
  ) => void;
  setAiServerReservePolicies: (
    value: Partial<Record<AiProviderId, AuthAiReservePolicy>>
  ) => void;
  setAiModelCapabilitiesBySource: (value: AiModelCapabilitiesBySource) => void;
  /** 中文：只修改全局默认，任务参数由绑定级动作维护。 */
  setAiDefaultReasoning: (
    /** 中文：全局默认思考意图，不携带任务或服务商协议字段。 */
    value: import('lib/ai/types').AiReasoningPreference
  ) => void;
  setDomainAvailableProviders: (
    domain: CapabilityDomain,
    providers: string[]
  ) => void;
  setDomainServerManagedProviders: (
    domain: CapabilityDomain,
    providers: string[]
  ) => void;
  setAiLastValidatedAt: (value: Partial<Record<string, number | null>>) => void;
  setDomainLastValidatedAt: (
    domain: CapabilityDomain,
    providerId: string,
    value: number | null
  ) => void;
  setAiRequestTimeoutMs: (value: number) => void;
  setAiMaxConcurrentRequests: (value: number) => void;
  setRememberAuthSession: (value: boolean) => void;
  /** 中文：持久化是否允许对方问题自动发起 AI。 */
  setAutoQuestionEnabled: (value: boolean) => void;
  /** 中文：更新自动提问等待时间，单位毫秒。 */
  setAutoQuestionSilenceMs: (value: number) => void;
  setShortTermMemoryEnabled: (value: boolean) => void;
  setLongTermMemoryEnabled: (value: boolean) => void;
  setShortTermMemoryCount: (value: number) => void;
  setLongTermMemoryTopK: (value: number) => void;
  setProviderRuntimeConfigField: (
    providerId: AiProviderId,
    field: 'baseUrl' | 'model',
    value: string
  ) => void;
  setOllamaServerBaseUrl: (value: string) => void;
  /** 中文：只替换指定能力域、Provider、来源的模型目录。 */
  setCapabilityModelCatalog: (
    /** 中文：本次目录所属的能力域。 */
    domain: CapabilityDomain,
    /** 中文：目录所属的 Provider。 */
    providerId: string,
    /** 中文：模型目录所属的 BYOK 或 Server 来源。 */
    source: CapabilityModelCatalogSource,
    /** 中文：本次发现的完整模型目录；空数组表示清空该范围。 */
    models: string[],
    /** 中文：BYOK 必须传入目录所属凭据；Server 来源忽略该参数。 */
    credential?: CapabilityCredentialIdentity
  ) => void;
  setTencentAsrAppId: (value: string) => void;
  setTencentAsrSecretId: (value: string) => void;
  setTencentAsrSecretKey: (value: string) => void;
  setEmbeddingModel: (value: string) => void;
  /** 中文：只保存已声明的服务音色，不改变其他能力路由。 */
  setTtsVoice: (providerId: string, serviceId: string, voiceId: string) => void;
  setDomainSelectedModel: (
    domain: CapabilityDomain,
    providerId: string,
    model: string
  ) => void;
  setSystemPrompt: (value: string) => void;
  setSttLastValidatedAt: (
    value: Partial<Record<string, number | null>>
  ) => void;
  setKnowledgeBases: (value: KnowledgeBaseConfig[]) => void;
  addKnowledgeBase: (value: KnowledgeBaseConfig) => void;
  updateKnowledgeBase: (
    id: string,
    patch: Partial<KnowledgeBaseConfig>
  ) => void;
  removeKnowledgeBase: (id: string) => void;
  setKnowledgeBaseSearchEnabled: (id: string, enabled: boolean) => void;
  toggleAlwaysOnTop: () => void;
  // Teleprompter actions
  setTeleprompterSetting: <K extends keyof TeleprompterSettings>(
    key: K,
    value: TeleprompterSettings[K]
  ) => void;
  setTeleprompterSettings: (settings: Partial<TeleprompterSettings>) => void;
  setFocusModeSettings: (settings: Partial<FocusModeSettings>) => void;
  // Interview context actions
  setInterviewContextEnabled: (value: boolean) => void;
  setInterviewContextAutoExtract: (value: boolean) => void;
  setAiTaskCapabilityModel: (
    /** 中文：要设置独立模型的 AI 任务。 */
    taskType: AiTaskType,
    /** 中文：任务选择的模型；传 null 表示继承能力域当前模型。 */
    modelId: string | null
  ) => void;
  /** 设置所有文本任务继承的生成总上限；非法值不修改现有设置。 */
  setAiDefaultMaxOutputTokens: (value: number) => void;
  setAiTaskParameterOverride: (
    /** 中文：参数覆盖所属的正式 Binding，隔离来源与凭据。 */
    bindingId: string,
    /** 资源覆盖所属的模型标识。 */
    modelId: string,
    /** 资源覆盖所属的 AI 任务。 */
    taskType: AiTaskType,
    /** 中文：新任务参数；传入 null 表示全部恢复继承。 */
    value: import('lib/ai/types').AiTaskParameterOverride | null
  ) => void;
  // Stream throttle actions
  updateStreamThrottleSettings: (
    settings: Partial<
      import('lib/ai/stream/streamThrottleConfig').StreamThrottleSettings
    >
  ) => void;
  setStreamThrottleEnabled: (enabled: boolean) => void;
  setStreamThrottleContentInterval: (interval: number) => void;
  setStreamThrottleReasoningInterval: (interval: number) => void;
  completeOnboarding: (dontShow?: boolean) => void;
  closeOnboarding: () => void;
  resetOnboarding: () => void;
  setUsageMode: (mode: 'server' | 'byok' | 'skipped') => void;
}
