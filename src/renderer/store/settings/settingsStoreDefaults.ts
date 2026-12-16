import { DEFAULT_AI_MAX_OUTPUT_TOKENS } from 'lib/ai/aiTaskParameterConfig';
import type { StreamThrottleSettings } from 'lib/ai/stream/streamThrottleConfig';
import { DEFAULT_STREAM_THROTTLE_SETTINGS } from 'lib/ai/stream/streamThrottleConfig';
// Defaults and migration helpers for settings store persistence.
import type { AiTaskParameterConfig, AiTaskType } from 'lib/ai/types';
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import { createInterviewKnowledgeBase } from 'lib/memory/knowledgeBase';
import type { InterfaceFontScale } from 'renderer/shared/ui/theme/interfaceTypography';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import { getRendererPlatform } from 'renderer/shared/utils/runtimePlatform';
import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import { DEFAULT_SYSTEM_PROMPT } from 'shared/ai/systemPrompt';
import type { AiProviderId } from 'shared/ai/types';
import type {
  AuthAiReserveEstimate,
  AuthAiReservePolicy,
} from 'shared/auth/types';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityDomain,
  CapabilitySelection,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import type { CapabilityModelCatalogs } from 'shared/capabilities/modelCatalog';
import { DEFAULT_AUTO_QUESTION_SILENCE_MS } from 'shared/stt/automaticQuestionSilence';
import { createDefaultLocalSttBinding } from 'shared/stt/defaultLocalSttBinding';
import {
  STT_PROVIDER_CAPABILITIES,
  getSttInitialServiceId,
} from 'shared/stt/providerCapabilities';
import {
  type SttTuningConfig,
  normalizeSttTuningConfig,
} from 'shared/stt/sttTuningConfig';
import {
  STT_TUNING_PRESETS,
  type SttTuningPresetResolvedId,
} from 'shared/stt/sttTuningPresets';
import {
  buildAiProviderRecord,
  buildProviderCatalog,
  buildProviderStateFromCatalog,
} from './settingsProviderCatalog';
import { createMigrateSettingsSnapshot } from './settingsStoreDefaults.migration';
import type {
  ProviderSource,
  QuestionFormatStrategy,
  SttProviderSource,
  SttVadEngine,
  TeleprompterSettings,
} from './useSettingsStore';
export type SettingsLanguagePreference = 'auto' | 'zh-CN' | 'en';
export type { CapabilityDomain } from 'shared/capabilities/capabilitySelection';

/** 中文：全局设置仅保存 Provider 的非敏感地址和模型，不保存 API Key。 */
export type SettingsProviderRuntimeConfigMap = Partial<
  Record<AiProviderId, { baseUrl?: string; model?: string }>
>;

/** 中文：每个能力域按 Provider 记录用户明确选择的具体 Service。 */
export type SelectedServiceByDomain = Record<
  CapabilityDomain,
  Record<string, string>
>;

/** 中文：由 STT 能力声明生成设置首次 Service，避免执行层自行推断。 */
const INITIAL_STT_SELECTED_SERVICES = Object.fromEntries(
  Object.keys(STT_PROVIDER_CAPABILITIES).flatMap(providerId => {
    const serviceId = getSttInitialServiceId(providerId);
    return serviceId ? [[providerId, serviceId]] : [];
  })
) as Record<string, string>;

/** 中文：首次启动按平台选择本地 STT，Mac 保持原生服务。 */
const DEFAULT_LOCAL_STT_BINDING = createDefaultLocalSttBinding(
  getRendererPlatform()
);

export type AuthenticatedDomainSelection = {
  provider: string | null;
  source: ProviderSource | null;
  model: string | null;
};

export type ProviderHealthCode =
  /** 中文：已收到连接失败证据；不是模型不存在或凭据被拒绝。 */
  | 'service_unreachable'
  /** 中文：目录探测失败但尚不能确定原因，保留目录缓存。 */
  | 'catalog_refresh_failed'
  | 'catalog_empty'
  | 'credentials_missing'
  | 'model_missing'
  | 'model_unavailable'
  | 'server_capability_removed'
  /** 中文：本次实际重新验证失败，与缺少历史验证事实严格区分。 */
  | 'validation_failed'
  | 'validation_required';

export type ProviderHealthState = {
  status: 'valid' | 'invalid';
  code: ProviderHealthCode | null;
  /** 中文：产生健康状态的来源；STT 本地能力不属于 BYOK/Server。 */
  source: ProviderSource | SttProviderSource | null;
  canRevalidate: boolean;
  canDelete: boolean;
};

export type FocusModeWindowBounds = {
  width: number;
  height: number;
  x?: number;
  y?: number;
};

export type FocusModeSettings = {
  windowBounds: FocusModeWindowBounds;
  overlayOpacity: number;
  teleprompterSettings: TeleprompterSettings;
};

// v14：0.25→0.325（×1.3），聚焦窗口加宽让操作按钮一行放得下。
export const DEFAULT_FOCUS_MODE_WIDTH_RATIO = 0.325;
export const DEFAULT_FOCUS_MODE_HEIGHT_RATIO = 0.9;
const FALLBACK_FOCUS_MODE_WINDOW_WIDTH = 546;
const FALLBACK_FOCUS_MODE_WINDOW_HEIGHT = 720;

export const getDefaultFocusModeWindowBounds = (): FocusModeWindowBounds => {
  const screenWidth =
    typeof window !== 'undefined' ? window.screen?.availWidth : undefined;
  const screenHeight =
    typeof window !== 'undefined' ? window.screen?.availHeight : undefined;

  return {
    width:
      typeof screenWidth === 'number' && screenWidth > 0
        ? Math.round(screenWidth * DEFAULT_FOCUS_MODE_WIDTH_RATIO)
        : FALLBACK_FOCUS_MODE_WINDOW_WIDTH,
    height:
      typeof screenHeight === 'number' && screenHeight > 0
        ? Math.round(screenHeight * DEFAULT_FOCUS_MODE_HEIGHT_RATIO)
        : FALLBACK_FOCUS_MODE_WINDOW_HEIGHT,
  };
};

export type AuthenticatedDomainSelectionByUser = Record<
  string,
  Record<CapabilityDomain, AuthenticatedDomainSelection>
>;

export type SettingsSnapshot = {
  /** 用户外观与操作主题色偏好；不包含系统当前明暗。 */
  themePreferences: ThemePreferences;
  /** 中文：界面字体家族；空值表示使用系统默认字体。 */
  uiFontFamily: string | null;
  /** 中文：全局界面文字比例；不改变根字号与 rem 间距标尺。 */
  uiFontScale: InterfaceFontScale;
  language: SettingsLanguagePreference;
  overlayOpacity: number;
  alwaysOnTop: boolean;
  hotkeyHint: string;
  selectedAudioDeviceId: string | null;
  /** 是否在 STT Start 时伴随捕获己方音频；只表示 armed 配置。 */
  localAudioCaptureEnabled: boolean;
  /** 己方音频设备 ID；必须与 selectedAudioDeviceId 分开选择。 */
  localAudioDeviceId: string | null;
  sttAutoCommitSilenceMs: number;
  sttAutoCommitMinChars: number;
  sttSentenceWindowSec: number;
  sttSentenceTrimLeadingSilence: boolean;
  sttSentenceMinSpeechMs: number;
  sttVadEngine: SttVadEngine;
  sttVadCompactEnabled: boolean;
  /** 中文：按服务保存非敏感音色偏好，与正式能力选择解耦。 */
  ttsVoiceByService: Record<string, string>;
  /** 复习/考试答案揭晓前自动朗读，用户可随时关闭。 */
  ttsAutoReadEnabled: boolean;
  /** 复习题朗读结束后自动开始语音作答。 */
  practiceAutoAnswerEnabled: boolean;
  sttTuningConfig: SttTuningConfig;
  sttTuningPresetSelection: SttTuningPresetResolvedId;
  sttTuningProfileSnapshots: Record<SttTuningPresetResolvedId, SttTuningConfig>;
  sttTuningCustomSnapshot: SttTuningConfig;
  questionFormatStrategy: QuestionFormatStrategy;
  domainLastAuthenticatedSelectionByUser: AuthenticatedDomainSelectionByUser;
  byokActiveProfileId: string;
  /** 中文：按完整 Provider + Service + Source 记录的独立能力绑定。 */
  capabilityBindingsById: Record<string, CapabilityBinding>;
  /** 中文：每个能力域当前唯一的完整能力选择；缺失表示尚未选择。 */
  capabilitySelectionByDomain: Partial<
    Record<CapabilityDomain, CapabilitySelection>
  >;
  /** 中文：按 AI 任务保存完整 Binding；缺省任务继承 AI 能力域的正式选择。 */
  capabilitySelectionByTask: Partial<Record<AiTaskType, CapabilitySelection>>;
  /** Whether healthy backup services can be selected automatically. */
  capabilityFallbackEnabled: boolean;
  /** Explicit permission to send data from a local route to a remote backup. */
  capabilityFallbackCloudAllowed: boolean;
  /** 中文：各能力域的 Provider 来源；STT 单独允许 local。 */
  providerSourceByDomain: {
    ai: Record<string, ProviderSource>;
    embedding: Record<string, ProviderSource>;
    stt: Record<string, SttProviderSource>;
    ocr: Record<string, CapabilitySource>;
    tts: Record<string, CapabilitySource>;
  };
  providerHealthByDomain: Record<
    CapabilityDomain,
    Record<string, ProviderHealthState>
  >;
  aiAvailableProviders: AiProviderId[];
  aiServerManagedProviders: AiProviderId[];
  aiServerDualChannelPricingProviders: AiProviderId[];
  aiServerReserveEstimates: Partial<
    Record<AiProviderId, AuthAiReserveEstimate>
  >;
  aiServerReservePolicies: Partial<Record<AiProviderId, AuthAiReservePolicy>>;
  /** 中文：按 Provider 和 BYOK/Server 来源隔离的模型能力快照。 */
  aiModelCapabilitiesBySource: AiModelCapabilitiesBySource;
  aiDefaultReasoning: import('lib/ai/types').AiReasoningPreference;
  availableProvidersByDomain: Record<CapabilityDomain, string[]>;
  serverManagedProvidersByDomain: Record<CapabilityDomain, string[]>;
  aiLastValidatedAt: Partial<Record<string, number | null>>;
  lastValidatedAtByDomain: Record<
    CapabilityDomain,
    Record<string, number | null>
  >;
  selectedModelByDomain: Record<CapabilityDomain, Record<string, string>>;
  /** 中文：设置页选择的 Provider 下具体 Service，空值表示交给业务意图解析。 */
  selectedServiceByDomain: SelectedServiceByDomain;
  aiRequestTimeoutMs: number;
  aiMaxConcurrentRequests: number;
  rememberAuthSession: boolean;
  /** 中文：对方音频定稿后是否自动发起 AI 问答；旧版默认关闭。 */
  autoQuestionEnabled: boolean;
  /** 中文：对方停止说话后自动提问的等待时间，单位毫秒。 */
  autoQuestionSilenceMs: number;
  shortTermMemoryEnabled: boolean;
  longTermMemoryEnabled: boolean;
  shortTermMemoryCount: number;
  longTermMemoryTopK: number;
  /** 中文：仅保存 Provider 非敏感配置；凭据必须走安全凭据仓库。 */
  providerConfigs: SettingsProviderRuntimeConfigMap;
  ollamaServerBaseUrl: string;
  /** 中文：Tencent 实时/一句话共享的公开 AppID；SecretId/SecretKey 仍由凭证仓库存储。 */
  tencentAsrAppId: string;
  tencentAsrSecretId: string;
  tencentAsrSecretKey: string;
  systemPrompt: string;
  sttLastValidatedAt: Partial<Record<string, number | null>>;
  /** 中文：按能力域、Provider、来源隔离的模型目录。 */
  capabilityModelCatalogs: CapabilityModelCatalogs;
  knowledgeBases: KnowledgeBaseConfig[];
  teleprompterSettings: TeleprompterSettings;
  focusModeSettings: FocusModeSettings;
  // Interview context settings
  interviewContextEnabled: boolean;
  interviewContextAutoExtract: boolean;
  /** 按 Provider、模型和任务保存的非实时 AI 资源覆盖。 */
  /** 所有文本 AI 任务继承的生成总上限，包含思考与最终回答。 */
  aiDefaultMaxOutputTokens: number;
  aiTaskParameterConfig: AiTaskParameterConfig;
  // Stream throttle settings
  streamThrottleSettings: StreamThrottleSettings;
  // Onboarding
  isOnboardingActive: boolean;
  dontShowOnStartup: boolean;
  usageMode: 'server' | 'byok' | 'skipped' | null;
  onboardingVersion: number;
  /** 中文：本机已接受的桌面许可协议版本；新版本协议必须重新确认。 */
  acceptedEulaVersion: string | null;
};

// Helper to build AI domain provider state.
const buildAiProviderState = <T>(defaultValue: T): Record<string, T> =>
  buildAiProviderRecord(() => defaultValue);

// Helper to build AI domain provider state from a factory.
const buildAiProviderStateFromFactory = <T>(
  factory: (providerId: string) => T
): Record<string, T> => buildAiProviderRecord(factory);

/** 中文：默认设置使用共享 Provider 目录生成 OCR 状态，避免目录和默认值漂移。 */
const DEFAULT_PROVIDER_CATALOG = buildProviderCatalog();
const buildOcrProviderState = <T>(
  /** 中文：为每个已注册 OCR Provider 创建默认状态。 */
  factory: (providerId: string) => T
): Record<string, T> =>
  buildProviderStateFromCatalog(DEFAULT_PROVIDER_CATALOG, 'ocr', factory);

export const DEFAULT_TELEPROMPTER_SETTINGS: TeleprompterSettings = {
  enabled: false,
  width: 280,
  fontSize: 'base',
  lineHeight: 'comfortable',
  autoScroll: true,
  scrollSpeed: 5,
  focusMode: false,
  panelWidthPercent: 30,
  repeatScroll: false,
  repeatDelay: 4,
};

export const DEFAULT_SETTINGS: SettingsSnapshot = {
  themePreferences: { mode: 'dark', accent: 'mint' },
  uiFontFamily: null,
  uiFontScale: 100,
  language: 'zh-CN',
  overlayOpacity: 100,
  alwaysOnTop: false,
  hotkeyHint: 'Shift + Cmd + O',
  selectedAudioDeviceId: 'system',
  localAudioCaptureEnabled: false,
  localAudioDeviceId: null,
  sttAutoCommitSilenceMs: 900,
  sttAutoCommitMinChars: 6,
  sttSentenceWindowSec: 60,
  sttSentenceTrimLeadingSilence: true,
  sttSentenceMinSpeechMs: 300,
  sttVadEngine: 'energy',
  sttVadCompactEnabled: true,
  ttsVoiceByService: {},
  ttsAutoReadEnabled: true,
  practiceAutoAnswerEnabled: false,
  sttTuningConfig: normalizeSttTuningConfig(),
  sttTuningPresetSelection: 'balanced',
  sttTuningProfileSnapshots: {
    balanced: normalizeSttTuningConfig(STT_TUNING_PRESETS.balanced),
    'noisy-room': normalizeSttTuningConfig(STT_TUNING_PRESETS['noisy-room']),
    'soft-voice': normalizeSttTuningConfig(STT_TUNING_PRESETS['soft-voice']),
    'low-latency': normalizeSttTuningConfig(STT_TUNING_PRESETS['low-latency']),
    custom: normalizeSttTuningConfig(),
  },
  sttTuningCustomSnapshot: normalizeSttTuningConfig(),
  questionFormatStrategy: 'basic',
  domainLastAuthenticatedSelectionByUser: {},
  byokActiveProfileId: 'default',
  capabilityFallbackEnabled: true,
  capabilityFallbackCloudAllowed: true,
  /** 中文：默认包含当前平台的本地 STT 完整绑定。 */
  capabilityBindingsById: {
    [DEFAULT_LOCAL_STT_BINDING.bindingId]: DEFAULT_LOCAL_STT_BINDING,
  },
  /** 中文：默认选择当前平台的本地 STT，执行层不再从 Provider 名称猜 Service。 */
  capabilitySelectionByDomain: {
    stt: {
      /** 中文：选择所属的能力域。 */
      domain: 'stt',
      /** 中文：指向当前平台默认的本地 STT 绑定。 */
      bindingId: DEFAULT_LOCAL_STT_BINDING.bindingId,
    },
  },
  /** 中文：默认没有任务级覆盖；任务执行直接继承 AI 能力域正式绑定。 */
  capabilitySelectionByTask: {},
  providerSourceByDomain: {
    ai: buildAiProviderState('byok'),
    embedding: {
      openai: 'byok',
      ollama: 'byok',
      aliyun: 'byok',
    },
    stt: {
      /** 中文：macOS 原生能力是本地来源，不进入计费链。 */
      macos: 'local',
      /** 中文：随包发布的 sherpa-onnx 能力是本地来源，不进入计费链。 */
      'local-sherpa-onnx': 'local',
      openai: 'byok',
      /** 中文：Tencent 来源由验证/Server 目录同步明确写入，默认不冒充 Server。 */
      'tencent-asr': 'byok',
    },
    tts: {},
    ocr: {},
  },
  providerHealthByDomain: {
    ai: {},
    embedding: {},
    stt: {},
    tts: {},
    ocr: {},
  },
  aiAvailableProviders: [],
  aiServerManagedProviders: [],
  aiServerDualChannelPricingProviders: [],
  aiServerReserveEstimates: {},
  aiServerReservePolicies: {},
  aiModelCapabilitiesBySource: {},
  aiDefaultReasoning: { mode: 'model_default' },
  availableProvidersByDomain: {
    ai: [],
    embedding: [],
    stt: [],
    tts: [],
    ocr: DEFAULT_PROVIDER_CATALOG.ocr,
  },
  serverManagedProvidersByDomain: {
    ai: [],
    embedding: [],
    stt: [],
    tts: [],
    ocr: [],
  },
  aiLastValidatedAt: buildAiProviderState<number | null>(null),
  lastValidatedAtByDomain: {
    ai: buildAiProviderState<number | null>(null),
    embedding: {
      openai: null,
      ollama: null,
      aliyun: null,
    },
    stt: {
      macos: null,
      'local-sherpa-onnx': null,
      openai: null,
      'tencent-asr': null,
    },
    tts: {},
    ocr: buildOcrProviderState(() => null),
  },
  selectedModelByDomain: {
    ai: buildAiProviderStateFromFactory(providerId => {
      const modelDefaults: Record<string, string> = {
        openai: '',
        claude: 'claude-3-5-sonnet-20240620',
        ollama: '',
      };
      return modelDefaults[providerId] ?? '';
    }),
    embedding: {
      openai: '',
      ollama: '',
      aliyun: '',
    },
    stt: {},
    tts: {},
    ocr: buildOcrProviderState(() => ''),
  },
  selectedServiceByDomain: {
    ai: {},
    embedding: {},
    stt: INITIAL_STT_SELECTED_SERVICES,
    tts: {},
    ocr: {},
  },
  providerConfigs: {
    openai: {
      baseUrl: 'https://api.openai.com/v1',
      model: '',
    },
    ollama: {
      baseUrl: 'http://localhost:11434',
      model: '',
    },
  },
  ollamaServerBaseUrl: '',
  capabilityModelCatalogs: {},
  tencentAsrAppId: '',
  tencentAsrSecretId: '',
  tencentAsrSecretKey: '',
  shortTermMemoryEnabled: false,
  autoQuestionEnabled: false,
  autoQuestionSilenceMs: DEFAULT_AUTO_QUESTION_SILENCE_MS,
  longTermMemoryEnabled: false,
  shortTermMemoryCount: 3,
  longTermMemoryTopK: 5,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  sttLastValidatedAt: {
    macos: null,
    openai: null,
    'tencent-asr': null,
  },
  aiRequestTimeoutMs: 60_000,
  aiMaxConcurrentRequests: 4,
  rememberAuthSession: true,
  knowledgeBases: [createInterviewKnowledgeBase()],
  teleprompterSettings: {
    ...DEFAULT_TELEPROMPTER_SETTINGS,
  },
  focusModeSettings: {
    windowBounds: getDefaultFocusModeWindowBounds(),
    overlayOpacity: 100,
    teleprompterSettings: {
      ...DEFAULT_TELEPROMPTER_SETTINGS,
    },
  },
  interviewContextEnabled: true,
  interviewContextAutoExtract: true,
  aiDefaultMaxOutputTokens: DEFAULT_AI_MAX_OUTPUT_TOKENS,
  aiTaskParameterConfig: {},
  streamThrottleSettings: DEFAULT_STREAM_THROTTLE_SETTINGS,
  isOnboardingActive: false,
  dontShowOnStartup: false,
  usageMode: null,
  onboardingVersion: 0,
  acceptedEulaVersion: null,
};

export const migrateSettingsSnapshot =
  createMigrateSettingsSnapshot(DEFAULT_SETTINGS);
