// Persist config helpers for settings store.
import { createJSONStorage } from 'zustand/middleware';
import type { SettingsSnapshot } from './settingsStoreDefaults';

type AsyncSettingsStorage = {
  getItem: (name: string) => Promise<string | null>;
  setItem: (name: string, value: string) => Promise<void>;
  removeItem: (name: string) => Promise<void>;
};

const createInMemoryStorage = (): AsyncSettingsStorage => {
  const storage = new Map<string, string>();
  return {
    getItem: async (name: string): Promise<string | null> =>
      storage.get(name) ?? null,
    setItem: async (name: string, value: string): Promise<void> => {
      storage.set(name, value);
    },
    removeItem: async (name: string): Promise<void> => {
      storage.delete(name);
    },
  };
};

const fallbackStorage = createInMemoryStorage();

export const resolveSettingsStorage = (): AsyncSettingsStorage => {
  if (typeof window === 'undefined') {
    return fallbackStorage;
  }
  const appStorage = window.App?.settings;
  return appStorage ?? fallbackStorage;
};

export const createSettingsPersistStorage = () =>
  createJSONStorage(resolveSettingsStorage);

const sanitizeProviderConfigs = (
  providerConfigs: SettingsSnapshot['providerConfigs']
): SettingsSnapshot['providerConfigs'] => {
  const sanitized = {} as SettingsSnapshot['providerConfigs'];
  for (const [providerId, config] of Object.entries(providerConfigs ?? {})) {
    sanitized[providerId as keyof SettingsSnapshot['providerConfigs']] = {
      ...(typeof config?.baseUrl === 'string'
        ? { baseUrl: config.baseUrl }
        : {}),
      ...(typeof config?.model === 'string' ? { model: config.model } : {}),
    };
  }
  return sanitized;
};

const sanitizeSelectedModelByDomain = (
  state: SettingsSnapshot
): SettingsSnapshot['selectedModelByDomain'] => ({
  ...state.selectedModelByDomain,
  ai: {
    ...state.selectedModelByDomain.ai,
  },
});

/**
 * 仅持久化非敏感字段，严格遵守 settings persist guardrail。
 */
export const partializeSettingsSnapshot = (state: SettingsSnapshot) => ({
  themePreferences: state.themePreferences,
  /** 中文：字体家族名不含字体文件或二进制数据，可安全随设置持久化。 */
  uiFontFamily: state.uiFontFamily,
  /** 中文：只持久化字号档位标识，不保存临时缩放或页面布局状态。 */
  uiFontScale: state.uiFontScale,
  overlayOpacity: state.overlayOpacity,
  alwaysOnTop: state.alwaysOnTop,
  hotkeyHint: state.hotkeyHint,
  language: state.language,
  selectedAudioDeviceId: state.selectedAudioDeviceId,
  localAudioCaptureEnabled: state.localAudioCaptureEnabled,
  localAudioDeviceId: state.localAudioDeviceId,
  sttAutoCommitSilenceMs: state.sttAutoCommitSilenceMs,
  sttAutoCommitMinChars: state.sttAutoCommitMinChars,
  sttSentenceWindowSec: state.sttSentenceWindowSec,
  sttSentenceTrimLeadingSilence: state.sttSentenceTrimLeadingSilence,
  sttSentenceMinSpeechMs: state.sttSentenceMinSpeechMs,
  sttVadEngine: state.sttVadEngine,
  sttVadCompactEnabled: state.sttVadCompactEnabled,
  sttTuningConfig: state.sttTuningConfig,
  sttTuningPresetSelection: state.sttTuningPresetSelection,
  sttTuningProfileSnapshots: state.sttTuningProfileSnapshots,
  sttTuningCustomSnapshot: state.sttTuningCustomSnapshot,
  questionFormatStrategy: state.questionFormatStrategy,
  domainLastAuthenticatedSelectionByUser:
    state.domainLastAuthenticatedSelectionByUser,
  byokActiveProfileId: state.byokActiveProfileId,
  /** 中文：持久化各 Service 的独立验证状态和非敏感绑定信息。 */
  capabilityBindingsById: state.capabilityBindingsById,
  /** 中文：持久化每个能力域的完整选择，而不是 Provider/Service 分开猜测。 */
  capabilitySelectionByDomain: state.capabilitySelectionByDomain,
  /** 中文：持久化任务级完整 AI Binding，保证每项任务按设置中的精确路由执行。 */
  capabilitySelectionByTask: state.capabilitySelectionByTask,
  capabilityFallbackEnabled: state.capabilityFallbackEnabled,
  capabilityFallbackCloudAllowed: state.capabilityFallbackCloudAllowed,
  providerSourceByDomain: state.providerSourceByDomain,
  aiAvailableProviders: state.aiAvailableProviders,
  aiServerManagedProviders: state.aiServerManagedProviders,
  aiServerDualChannelPricingProviders:
    state.aiServerDualChannelPricingProviders,
  aiServerReserveEstimates: state.aiServerReserveEstimates,
  aiServerReservePolicies: state.aiServerReservePolicies,
  aiModelCapabilitiesBySource: state.aiModelCapabilitiesBySource,
  aiDefaultReasoning: state.aiDefaultReasoning,
  availableProvidersByDomain: state.availableProvidersByDomain,
  serverManagedProvidersByDomain: state.serverManagedProvidersByDomain,
  aiLastValidatedAt: state.aiLastValidatedAt,
  lastValidatedAtByDomain: state.lastValidatedAtByDomain,
  selectedModelByDomain: sanitizeSelectedModelByDomain(state),
  /** 中文：Service 选择只是非敏感路由偏好，可以随设置一起持久化。 */
  selectedServiceByDomain: state.selectedServiceByDomain,
  ttsVoiceByService: state.ttsVoiceByService,
  ttsAutoReadEnabled: state.ttsAutoReadEnabled,
  practiceAutoAnswerEnabled: state.practiceAutoAnswerEnabled,
  aiRequestTimeoutMs: state.aiRequestTimeoutMs,
  aiMaxConcurrentRequests: state.aiMaxConcurrentRequests,
  providerConfigs: sanitizeProviderConfigs(state.providerConfigs),
  rememberAuthSession: state.rememberAuthSession,
  shortTermMemoryEnabled: state.shortTermMemoryEnabled,
  autoQuestionEnabled: state.autoQuestionEnabled,
  autoQuestionSilenceMs: state.autoQuestionSilenceMs,
  longTermMemoryEnabled: state.longTermMemoryEnabled,
  shortTermMemoryCount: state.shortTermMemoryCount,
  longTermMemoryTopK: state.longTermMemoryTopK,
  capabilityModelCatalogs: state.capabilityModelCatalogs,
  tencentAsrAppId: state.tencentAsrAppId,
  systemPrompt: state.systemPrompt,
  sttLastValidatedAt: state.sttLastValidatedAt,
  knowledgeBases: state.knowledgeBases,
  teleprompterSettings: state.teleprompterSettings,
  focusModeSettings: state.focusModeSettings,
  interviewContextEnabled: state.interviewContextEnabled,
  interviewContextAutoExtract: state.interviewContextAutoExtract,
  aiDefaultMaxOutputTokens: state.aiDefaultMaxOutputTokens,
  aiTaskParameterConfig: state.aiTaskParameterConfig,
  dontShowOnStartup: state.dontShowOnStartup,
  usageMode: state.usageMode,
  onboardingVersion: state.onboardingVersion,
  /** 中文：持久化本机接受的许可协议版本，升级后只在版本变化时重新确认。 */
  acceptedEulaVersion: state.acceptedEulaVersion,
});
