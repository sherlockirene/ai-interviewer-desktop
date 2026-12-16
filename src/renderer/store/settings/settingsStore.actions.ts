import {
  normalizeInterfaceFontFamily,
  normalizeInterfaceFontScale,
} from 'renderer/shared/ui/theme/interfaceTypography';
import { normalizeThemePreferences } from 'renderer/shared/ui/theme/themePreferences';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import {
  createCapabilityBinding,
  isCapabilityBindingSelectable,
} from 'shared/capabilities/capabilitySelection';
import {
  getCapabilityModelCatalog,
  getCapabilityModelCatalogForBinding,
  replaceCapabilityModelCatalog,
} from 'shared/capabilities/modelCatalog';
import {
  createTtsVoicePreferenceKey,
  getTtsService,
} from 'shared/tts/providerCapabilities';
import {
  type AiSettingsActions,
  createAiSettingsActions,
} from './actions/aiSettingsActions';
import {
  type CapabilityBindingActions,
  createCapabilityBindingActions,
} from './actions/capabilityBindingActions';
import {
  type EmbeddingSettingsActions,
  createEmbeddingSettingsActions,
} from './actions/embeddingSettingsActions';
import {
  type InterviewContextSettingsActions,
  createInterviewContextSettingsActions,
} from './actions/interviewContextSettingsActions';
import {
  type MemorySettingsActions,
  createMemorySettingsActions,
} from './actions/memorySettingsActions';
import {
  type StreamThrottleSettingsActions,
  createStreamThrottleSettingsActions,
} from './actions/streamThrottleSettingsActions';
import {
  type SttSettingsActions,
  createSttSettingsActions,
} from './actions/sttSettingsActions';
import {
  createAvailableProviderStatePatch,
  createCapabilityRouteStatePatch,
} from './capabilitySelectionState';
import { logCapabilitySelectionChange } from './capabilitySelectionAudit';
import type { SettingsState } from './settingsStore.types';
// Settings store action factory. Keep mutation semantics centralized.
import type {
  AuthenticatedDomainSelection,
  ProviderHealthCode,
  SettingsSnapshot,
} from './settingsStoreDefaults';

/** 中文：目录/模型故障不是凭据验证失败，不应污染能力 Binding 的验证事实。 */
const MODEL_AVAILABILITY_HEALTH_CODES: ReadonlySet<ProviderHealthCode> =
  new Set(['catalog_empty', 'model_missing', 'model_unavailable']);

/** 中文：识别模型目录或模型本身的健康错误，用于恢复模型选择而非重验凭据。 */
const isModelAvailabilityHealthCode = (
  code: string | null | undefined
): code is ProviderHealthCode =>
  code !== null &&
  code !== undefined &&
  MODEL_AVAILABILITY_HEALTH_CODES.has(code as ProviderHealthCode);

export {
  createAiSettingsActions,
  type AiSettingsActions,
} from './actions/aiSettingsActions';
export {
  createSttSettingsActions,
  type SttSettingsActions,
} from './actions/sttSettingsActions';
export {
  createEmbeddingSettingsActions,
  type EmbeddingSettingsActions,
} from './actions/embeddingSettingsActions';
export {
  createMemorySettingsActions,
  type MemorySettingsActions,
} from './actions/memorySettingsActions';
export {
  createInterviewContextSettingsActions,
  type InterviewContextSettingsActions,
} from './actions/interviewContextSettingsActions';
export {
  createStreamThrottleSettingsActions,
  type StreamThrottleSettingsActions,
} from './actions/streamThrottleSettingsActions';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

type BaseSettingsActions = Omit<
  SettingsState,
  | keyof SettingsSnapshot
  | keyof CapabilityBindingActions
  | keyof AiSettingsActions
  | keyof SttSettingsActions
  | keyof EmbeddingSettingsActions
  | keyof MemorySettingsActions
  | keyof InterviewContextSettingsActions
  | keyof StreamThrottleSettingsActions
>;

export type SettingsActions = BaseSettingsActions &
  CapabilityBindingActions &
  AiSettingsActions &
  SttSettingsActions &
  EmbeddingSettingsActions &
  MemorySettingsActions &
  InterviewContextSettingsActions &
  StreamThrottleSettingsActions;

const createDefaultDomainSelectionState = (): Record<
  'ai' | 'embedding' | 'stt' | 'ocr' | 'tts',
  AuthenticatedDomainSelection
> => ({
  ai: { provider: null, source: null, model: null },
  embedding: { provider: null, source: null, model: null },
  stt: { provider: null, source: null, model: null },
  tts: { provider: null, source: null, model: null },
  ocr: { provider: null, source: null, model: null },
});

// 核心业务：统一封装 settings 的所有写入动作，避免入口文件持续膨胀。
export const createSettingsActions = (set: SettingsSet): SettingsActions => ({
  // Base actions
  setCapabilityFallbackEnabled: value =>
    set({ capabilityFallbackEnabled: value }),
  setCapabilityFallbackCloudAllowed: value =>
    set({ capabilityFallbackCloudAllowed: value }),
  /** 中文：只记录用户明确接受的许可协议版本，不同步到账户或云端。 */
  setAcceptedEulaVersion: version => set({ acceptedEulaVersion: version }),
  setThemePreferences: value =>
    set({ themePreferences: normalizeThemePreferences(value) }),
  /** 中文：字体名只保存为外观偏好，不影响代码和快捷键字体。 */
  setUiFontFamily: value =>
    set({ uiFontFamily: normalizeInterfaceFontFamily(value) }),
  /** 中文：只更新外观字号偏好，不触碰业务字段。 */
  setUiFontScale: value =>
    set({ uiFontScale: normalizeInterfaceFontScale(value) }),
  setLanguage: value => set({ language: value }),
  setOverlayOpacity: value => set({ overlayOpacity: value }),
  setSelectedAudioDeviceId: value => set({ selectedAudioDeviceId: value }),
  setLocalAudioCaptureEnabled: value =>
    set({ localAudioCaptureEnabled: value }),
  setLocalAudioDeviceId: value => set({ localAudioDeviceId: value }),
  setQuestionFormatStrategy: value => set({ questionFormatStrategy: value }),
  setDomainLastAuthenticatedSelectionForUser: (userId, domain, selection) =>
    set(state => {
      const currentUserSelection =
        state.domainLastAuthenticatedSelectionByUser[userId] ??
        createDefaultDomainSelectionState();
      const nextUserSelection = {
        ...currentUserSelection,
        [domain]: selection,
      };
      return {
        domainLastAuthenticatedSelectionByUser: {
          ...state.domainLastAuthenticatedSelectionByUser,
          [userId]: nextUserSelection,
        },
      };
    }),
  setByokActiveProfileId: value => set({ byokActiveProfileId: value }),
  setCapabilitySelection: (
    selection: CapabilitySelection,
    origin = 'unspecified'
  ) =>
    set(state => {
      const binding = state.capabilityBindingsById[selection.bindingId];
      if (
        !binding ||
        binding.domain !== selection.domain ||
        !isCapabilityBindingSelectable(binding)
      ) {
        // 中文：选择必须指向身份完整的绑定；缺失或跨域时拒绝整次写入，避免
        // Provider、Service、来源被拆成半套状态。
        return state;
      }
      const patch = createCapabilityRouteStatePatch(state, {
        ...binding,
        ...(selection.modelId ? { modelId: selection.modelId } : {}),
      });
      const logger =
        typeof window === 'undefined' ? undefined : window.App?.logger;
      const previous = state.capabilitySelectionByDomain[selection.domain];
      const next = patch?.capabilitySelectionByDomain[selection.domain];
      if (logger && next && patch) {
        try {
          logCapabilitySelectionChange(
            (message, data) => logger.info(message, data),
            previous
              ? state.capabilityBindingsById[previous.bindingId]
              : undefined,
            patch.capabilityBindingsById[next.bindingId],
            origin
          );
        } catch {
          /* Diagnostics must not block selection. */
        }
      }
      return patch ?? state;
    }),
  setCapabilityRoute: (binding, origin = 'unspecified') =>
    set(state => {
      const patch = createCapabilityRouteStatePatch(state, binding);
      const previous = state.capabilitySelectionByDomain[binding.domain];
      const next = patch?.capabilitySelectionByDomain[binding.domain];
      const logger =
        typeof window === 'undefined' ? undefined : window.App?.logger;
      if (patch && next && logger) {
        try {
          logCapabilitySelectionChange(
            (message, data) => logger.info(message, data),
            previous
              ? state.capabilityBindingsById[previous.bindingId]
              : undefined,
            patch.capabilityBindingsById[next.bindingId],
            origin
          );
        } catch {
          // Diagnostics must not prevent a user from selecting a capability.
        }
      }
      return patch ?? state;
    }),
  clearCapabilitySelection: (domain, origin = 'unspecified') =>
    set(state => {
      const previous = state.capabilitySelectionByDomain[domain];
      const logger =
        typeof window === 'undefined' ? undefined : window.App?.logger;
      if (logger && previous) {
        try {
          logCapabilitySelectionChange(
            (message, data) => logger.info(message, data),
            state.capabilityBindingsById[previous.bindingId],
            undefined,
            origin
          );
        } catch {
          /* Diagnostics must not block selection. */
        }
      }
      const nextSelection = { ...state.capabilitySelectionByDomain };
      delete nextSelection[domain];
      const nextProviderSourceByDomain = {
        ...state.providerSourceByDomain,
        [domain]: {},
      };
      /** 中文：清空路由时移除该域的来源与 Service 偏好，避免残留影响下一次明确选择。 */
      const nextSelectedServiceByDomain = {
        ...state.selectedServiceByDomain,
        [domain]: {},
      };
      return {
        /** 中文：正式选择是该能力域唯一活动路由状态。 */
        capabilitySelectionByDomain: nextSelection,
        ...(domain === 'ai' ? { capabilitySelectionByTask: {} } : {}),
        providerSourceByDomain: nextProviderSourceByDomain,
        selectedServiceByDomain: nextSelectedServiceByDomain,
      };
    }),
  setDomainProviderSource: (domain, providerId, source, credentialId) =>
    set(state => {
      // 中文：STT 来源由 CapabilityBinding 冻结，禁止旧 Provider/source setter 单独写入。
      if (domain === 'stt') {
        return state;
      }
      const selection = state.capabilitySelectionByDomain[domain];
      const binding = selection
        ? state.capabilityBindingsById[selection.bindingId]
        : undefined;
      if (
        binding?.domain === domain &&
        binding.providerId === providerId &&
        binding.source !== source
      ) {
        if (source !== 'byok' && source !== 'server') {
          return state;
        }
        const selectedCredentialId =
          source === 'byok'
            ? credentialId?.trim() ||
              (binding.source === 'byok' ? binding.credentialId : undefined)
            : undefined;
        if (source === 'byok' && !selectedCredentialId) {
          // 中文：没有明确的 BYOK 凭据时拒绝整次切换，UI 镜像也不能先变化。
          return state;
        }
        let targetModels: string[] | undefined;
        if (source === 'byok') {
          if (!selectedCredentialId) {
            return state;
          }
          targetModels = getCapabilityModelCatalog({
            catalogs: state.capabilityModelCatalogs,
            domain,
            providerId,
            source,
            credential: {
              secretsProfileId: state.byokActiveProfileId.trim() || 'default',
              credentialId: selectedCredentialId,
            },
          });
        } else {
          targetModels = getCapabilityModelCatalog({
            catalogs: state.capabilityModelCatalogs,
            domain,
            providerId,
            source,
          });
        }
        if (binding.modelId && (!targetModels || targetModels.length === 0)) {
          // 中文：目标来源还没有已验证目录时保留原路由，不能借用旧来源模型。
          return state;
        }
        const nextModelId =
          binding.modelId && targetModels?.includes(binding.modelId)
            ? binding.modelId
            : undefined;
        const candidateBinding = createCapabilityBinding({
          domain,
          providerId: binding.providerId,
          serviceId: binding.serviceId,
          source,
          secretsProfileId:
            source === 'byok'
              ? state.byokActiveProfileId.trim() || 'default'
              : undefined,
          credentialId: selectedCredentialId,
          modelId: nextModelId,
          validation: 'unknown',
        });
        const targetBinding =
          state.capabilityBindingsById[candidateBinding.bindingId];
        const destinationWasIndependentlyVerified =
          (source === 'byok' && Boolean(selectedCredentialId)) ||
          (source === 'server' &&
            state.serverManagedProvidersByDomain[domain].includes(providerId));
        const existingTargetIsUnknown = targetBinding?.validation === 'unknown';
        const destinationCanRefreshUnknownBinding =
          existingTargetIsUnknown && destinationWasIndependentlyVerified;
        // 中文：来源切换只读取目标身份自己的验证记录；新 BYOK key 来自已验证密钥列表，
        // 新 Server 路由必须来自服务端能力目录，绝不继承旧来源的状态。
        const nextBinding = createCapabilityBinding({
          domain,
          providerId: binding.providerId,
          serviceId: binding.serviceId,
          source,
          secretsProfileId: candidateBinding.secretsProfileId,
          credentialId: selectedCredentialId,
          modelId: nextModelId,
          validation: destinationCanRefreshUnknownBinding
            ? 'valid'
            : (targetBinding?.validation ??
              (destinationWasIndependentlyVerified ? 'valid' : 'unknown')),
          validationReason: destinationCanRefreshUnknownBinding
            ? undefined
            : targetBinding?.validationReason,
        });
        const nextState = {
          providerSourceByDomain: {
            ...state.providerSourceByDomain,
            [domain]: {
              ...state.providerSourceByDomain[domain],
              [providerId]: source,
            },
          },
        };
        const routePatch = createCapabilityRouteStatePatch(
          { ...state, ...nextState },
          nextBinding
        );
        if (!routePatch) {
          return state;
        }
        return {
          ...nextState,
          ...routePatch,
        };
      }
      const nextState = {
        providerSourceByDomain: {
          ...state.providerSourceByDomain,
          [domain]: {
            ...state.providerSourceByDomain[domain],
            [providerId]: source,
          },
        },
      };
      // 中文：非活动来源变化只更新 Provider 偏好；活动路由必须由完整 Binding 明确提交。
      return nextState;
    }),
  setDomainProviderHealth: (domain, providerId, value) =>
    set(state => {
      const nextDomainState = {
        ...state.providerHealthByDomain[domain],
      };
      if (value === null) {
        delete nextDomainState[providerId];
      } else {
        nextDomainState[providerId] = value;
      }
      const nextState = {
        providerHealthByDomain: {
          ...state.providerHealthByDomain,
          [domain]: nextDomainState,
        },
      };
      const selection = state.capabilitySelectionByDomain[domain];
      const selectedBinding = selection
        ? state.capabilityBindingsById[selection.bindingId]
        : undefined;
      // 中文：Provider 健康只是汇总展示；只有当前正式选择且来源吻合时，才能更新该 Binding。
      // STT 的验证 Runner 已逐个写入 Provider+Service+凭据 Binding，不能再由汇总状态覆盖。
      const shouldUpdateSelectedBinding =
        domain !== 'stt' &&
        selectedBinding?.domain === domain &&
        selectedBinding.providerId === providerId &&
        (value === null || value.source === selectedBinding.source) &&
        !isModelAvailabilityHealthCode(value?.code);
      const nextCapabilityBindings = shouldUpdateSelectedBinding
        ? {
            ...state.capabilityBindingsById,
            [selectedBinding.bindingId]: {
              ...selectedBinding,
              validation: value?.status ?? 'valid',
              ...(value?.code
                ? { validationReason: value.code }
                : { validationReason: undefined }),
            },
          }
        : state.capabilityBindingsById;
      return {
        ...nextState,
        capabilityBindingsById: nextCapabilityBindings,
      };
    }),
  setDomainAvailableProviders: (domain, providers) =>
    set(state => createAvailableProviderStatePatch(state, domain, providers)),
  setDomainServerManagedProviders: (domain, providers) =>
    set(state => ({
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        [domain]: providers,
      },
    })),
  setDomainLastValidatedAt: (domain, providerId, value) =>
    set(state => ({
      lastValidatedAtByDomain: {
        ...state.lastValidatedAtByDomain,
        [domain]: {
          ...state.lastValidatedAtByDomain[domain],
          [providerId]: value,
        },
      },
    })),
  setProviderRuntimeConfigField: (providerId, field, value) =>
    set(state => {
      const nextState = {
        providerConfigs: {
          ...state.providerConfigs,
          [providerId]: {
            ...(state.providerConfigs[providerId] ?? {}),
            [field]: value,
          },
        },
        ...(field === 'model'
          ? {
              selectedModelByDomain: {
                ...state.selectedModelByDomain,
                ai: {
                  ...state.selectedModelByDomain.ai,
                  [providerId]: value,
                },
              },
            }
          : {}),
      };
      if (field !== 'model') {
        return nextState;
      }
      const selection = state.capabilitySelectionByDomain.ai;
      const binding = selection
        ? state.capabilityBindingsById[selection.bindingId]
        : undefined;
      if (
        binding?.domain === 'ai' &&
        binding.providerId === providerId &&
        binding.source !== 'local'
      ) {
        // 中文：AI 模型变化重新生成完整 Binding；Provider 配置只是运行时镜像。
        const nextBinding = createCapabilityBinding({
          domain: 'ai',
          providerId: binding.providerId,
          serviceId: binding.serviceId,
          source: binding.source,
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
          modelId: value,
          validation: binding.validation,
          validationReason: binding.validationReason,
        });
        const routePatch = createCapabilityRouteStatePatch(
          { ...state, ...nextState },
          nextBinding
        );
        if (!routePatch) {
          // 中文：正式路由拒绝时不得只更新旧 Provider 配置或模型镜像。
          return state;
        }
        return {
          ...nextState,
          ...routePatch,
        };
      }
      // 中文：非活动 Provider 的模型配置只更新自身偏好，不创建活动路由。
      return nextState;
    }),
  setOllamaServerBaseUrl: value => set({ ollamaServerBaseUrl: value }),
  setCapabilityModelCatalog: (domain, providerId, source, models, credential) =>
    set(state => {
      if (source === 'byok' && !credential) {
        // 中文：缺少精确凭据身份时拒绝写入，避免不同密钥覆盖同一份目录。
        return state;
      }
      const write =
        source === 'server'
          ? { domain, providerId, source, models }
          : credential
            ? { domain, providerId, source, models, credential }
            : null;
      if (!write) {
        return state;
      }
      return {
        capabilityModelCatalogs: replaceCapabilityModelCatalog(
          state.capabilityModelCatalogs,
          write
        ),
      };
    }),
  setTtsVoice: (providerId, serviceId, voiceId) =>
    set(state => {
      const service = getTtsService(providerId, serviceId);
      if (!service?.voices.some(voice => voice.id === voiceId)) return state;
      return {
        ttsVoiceByService: {
          ...state.ttsVoiceByService,
          [createTtsVoicePreferenceKey(providerId, serviceId)]: voiceId,
        },
      };
    }),
  setDomainSelectedModel: (domain, providerId, model) =>
    set(state => {
      const normalizedModel = model.trim();
      const nextState = {
        selectedModelByDomain: {
          ...state.selectedModelByDomain,
          [domain]: {
            ...state.selectedModelByDomain[domain],
            [providerId]: normalizedModel,
          },
        },
      };
      if (
        domain !== 'ai' &&
        domain !== 'embedding' &&
        domain !== 'ocr' &&
        domain !== 'tts'
      ) {
        return nextState;
      }
      const selection = state.capabilitySelectionByDomain[domain];
      const binding = selection
        ? state.capabilityBindingsById[selection.bindingId]
        : undefined;
      if (
        binding?.domain === domain &&
        binding.providerId === providerId &&
        binding.source !== 'local'
      ) {
        const activeCatalog = getCapabilityModelCatalogForBinding({
          catalogs: state.capabilityModelCatalogs,
          binding,
        });
        if (
          normalizedModel &&
          activeCatalog &&
          !activeCatalog.includes(normalizedModel)
        ) {
          // 中文：已知目录不包含用户所选模型时，拒绝 UI 镜像和正式路由的半更新。
          return state;
        }
        const confirmedInCatalog = Boolean(
          normalizedModel && activeCatalog?.includes(normalizedModel)
        );
        // 中文：模型选择通过完整 Binding 原子更新正式 Selection。
        const candidateBinding = createCapabilityBinding({
          domain,
          providerId: binding.providerId,
          serviceId: binding.serviceId,
          source: binding.source,
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
          modelId: normalizedModel || undefined,
          validation: 'unknown',
        });
        const targetBinding =
          state.capabilityBindingsById[candidateBinding.bindingId];
        const targetHasRecoverableModelError =
          targetBinding?.validation === 'invalid' &&
          isModelAvailabilityHealthCode(targetBinding.validationReason) &&
          confirmedInCatalog;
        const currentHasRecoverableModelError =
          binding.validation === 'invalid' &&
          isModelAvailabilityHealthCode(binding.validationReason) &&
          confirmedInCatalog;
        const recoverModelError =
          targetHasRecoverableModelError ||
          (!targetBinding && currentHasRecoverableModelError);
        const nextBinding = createCapabilityBinding({
          domain,
          providerId: binding.providerId,
          serviceId: binding.serviceId,
          source: binding.source,
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
          modelId: normalizedModel || undefined,
          validation: recoverModelError
            ? 'valid'
            : (targetBinding?.validation ?? binding.validation),
          validationReason: recoverModelError
            ? undefined
            : (targetBinding?.validationReason ?? binding.validationReason),
        });
        const providerHealth = state.providerHealthByDomain[domain][providerId];
        const shouldClearModelHealth =
          confirmedInCatalog &&
          providerHealth?.source === binding.source &&
          isModelAvailabilityHealthCode(providerHealth.code);
        const routePatch = createCapabilityRouteStatePatch(
          { ...state, ...nextState },
          nextBinding
        );
        if (!routePatch) {
          return state;
        }
        if (!shouldClearModelHealth) {
          return { ...nextState, ...routePatch };
        }
        const nextProviderHealth = {
          ...state.providerHealthByDomain[domain],
        };
        delete nextProviderHealth[providerId];
        return {
          ...nextState,
          providerHealthByDomain: {
            ...state.providerHealthByDomain,
            [domain]: nextProviderHealth,
          },
          ...routePatch,
        };
      }
      // 中文：非活动 Provider 的模型变化只更新自身偏好，不创建活动路由。
      return nextState;
    }),
  setSystemPrompt: value => set({ systemPrompt: value }),
  toggleAlwaysOnTop: () => set(state => ({ alwaysOnTop: !state.alwaysOnTop })),
  // Teleprompter actions
  setTeleprompterSetting: (key, value) =>
    set(state => ({
      teleprompterSettings: {
        ...state.teleprompterSettings,
        [key]: value,
      },
    })),
  setTeleprompterSettings: settings =>
    set(state => ({
      teleprompterSettings: {
        ...state.teleprompterSettings,
        ...settings,
      },
    })),
  setFocusModeSettings: settings =>
    set(state => ({
      focusModeSettings: {
        ...state.focusModeSettings,
        ...settings,
        windowBounds: settings.windowBounds
          ? {
              ...state.focusModeSettings.windowBounds,
              ...settings.windowBounds,
            }
          : state.focusModeSettings.windowBounds,
        teleprompterSettings: settings.teleprompterSettings
          ? {
              ...state.focusModeSettings.teleprompterSettings,
              ...settings.teleprompterSettings,
            }
          : state.focusModeSettings.teleprompterSettings,
      },
    })),
  // AI actions (delegated)
  ...createAiSettingsActions(set),
  ...createCapabilityBindingActions(set),
  // STT actions (delegated)
  ...createSttSettingsActions(set),
  // Embedding actions (delegated)
  ...createEmbeddingSettingsActions(set),
  // Memory actions (delegated)
  ...createMemorySettingsActions(set),
  // Interview context actions (delegated)
  ...createInterviewContextSettingsActions(set),
  // Stream throttle actions (delegated)
  ...createStreamThrottleSettingsActions(set),
  // Onboarding actions
  completeOnboarding: (dontShow?: boolean) =>
    set({
      isOnboardingActive: false,
      dontShowOnStartup: dontShow ?? true,
      usageMode: undefined,
    }),
  closeOnboarding: () =>
    set({
      isOnboardingActive: false,
      dontShowOnStartup: true,
      usageMode: undefined,
    }),
  resetOnboarding: () =>
    set((s: any) => ({
      isOnboardingActive: true,
      usageMode: undefined,
      onboardingVersion: (s.onboardingVersion ?? 0) + 1,
    })),
  setUsageMode: mode => set({ usageMode: mode }),
});
