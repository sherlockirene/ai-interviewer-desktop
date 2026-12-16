import {
  normalizeAiTaskParameterOverride,
  normalizeAiReasoningPreference,
  normalizeAiTokenLimit,
} from 'lib/ai/aiTaskParameterConfig';
// AI provider related settings actions
import type { AiTaskType } from 'lib/ai/types';
import {
  createCapabilityBinding,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import { filterProviderIdsByDomain } from 'shared/providers';
import { createAvailableProviderStatePatch } from '../capabilitySelectionState';
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

const areAiLastValidatedAtEqual = (
  left: Partial<Record<string, number | null>>,
  right: Partial<Record<string, number | null>>
) => {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if ((left[key] ?? null) !== (right[key] ?? null)) {
      return false;
    }
  }
  return true;
};

export type AiSettingsActions = {
  setAiDefaultMaxOutputTokens: (
    /** 用户设置的生成总上限，包含思考与最终回答。 */
    value: number
  ) => void;
  setAiAvailableProviders: (
    value: SettingsState['aiAvailableProviders']
  ) => void;
  setAiServerManagedProviders: (
    value: SettingsState['aiServerManagedProviders']
  ) => void;
  setAiServerDualChannelPricingProviders: (
    value: SettingsState['aiServerDualChannelPricingProviders']
  ) => void;
  setAiServerReserveEstimates: (
    value: SettingsState['aiServerReserveEstimates']
  ) => void;
  setAiServerReservePolicies: (
    value: SettingsState['aiServerReservePolicies']
  ) => void;
  setAiModelCapabilitiesBySource: (
    value: SettingsState['aiModelCapabilitiesBySource']
  ) => void;
  /** 中文：全局默认思考偏好；任务覆盖不由此动作修改。 */
  setAiDefaultReasoning: (
    /** 中文：全局默认思考业务意图，具体可执行范围由当前模型能力解析。 */
    value: import('lib/ai/types').AiReasoningPreference
  ) => void;
  setAiLastValidatedAt: (value: Partial<Record<string, number | null>>) => void;
  setAiRequestTimeoutMs: (value: number) => void;
  setAiMaxConcurrentRequests: (value: number) => void;
  setAiTaskCapabilityModel: (
    /** 中文：要设置独立模型的 AI 任务。 */
    taskType: AiTaskType,
    /** 中文：任务选择的模型；传 null 表示继承能力域当前模型。 */
    modelId: string | null
  ) => void;
  setAiTaskParameterOverride: (
    /** 中文：任务参数所属的正式 Binding，隔离来源与凭据。 */
    bindingId: string,
    /** 资源覆盖所属的模型标识。 */
    modelId: string,
    /** 资源覆盖所属的 AI 任务。 */
    taskType: AiTaskType,
    /** 中文：新任务参数；传入 null 表示全部恢复继承。 */
    value: import('lib/ai/types').AiTaskParameterOverride | null
  ) => void;
};

export const createAiSettingsActions = (
  set: SettingsSet
): AiSettingsActions => ({
  setAiDefaultMaxOutputTokens: value => {
    const normalized = normalizeAiTokenLimit(value);
    if (normalized !== undefined) {
      set({ aiDefaultMaxOutputTokens: normalized });
    }
  },
  setAiAvailableProviders: value =>
    set(state => ({
      aiAvailableProviders: value,
      ...createAvailableProviderStatePatch(state, 'ai', value),
    })),
  setAiServerManagedProviders: value =>
    set(state => ({
      aiServerManagedProviders: value,
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        ai: value,
        embedding: filterProviderIdsByDomain('embedding', value),
      },
    })),
  setAiServerDualChannelPricingProviders: value =>
    set({
      aiServerDualChannelPricingProviders: value,
    }),
  setAiServerReserveEstimates: value =>
    set({
      aiServerReserveEstimates: value,
    }),
  setAiServerReservePolicies: value =>
    set({
      aiServerReservePolicies: value,
    }),
  setAiModelCapabilitiesBySource: value =>
    set({
      aiModelCapabilitiesBySource: value,
    }),
  setAiDefaultReasoning: value => {
    const normalized = normalizeAiReasoningPreference(value);
    if (normalized) set({ aiDefaultReasoning: normalized });
  },
  setAiLastValidatedAt: value =>
    set(state => {
      if (areAiLastValidatedAtEqual(state.aiLastValidatedAt, value)) {
        return state;
      }
      return {
        aiLastValidatedAt: value,
        lastValidatedAtByDomain: {
          ...state.lastValidatedAtByDomain,
          ai: {
            ...state.lastValidatedAtByDomain.ai,
            ...value,
          } as Record<string, number | null>,
          embedding: filterProviderIdsByDomain(
            'embedding',
            Object.keys({
              ...state.lastValidatedAtByDomain.embedding,
              ...state.lastValidatedAtByDomain.ai,
              ...value,
            })
          ).reduce<Record<string, number | null>>((nextState, providerId) => {
            nextState[providerId] =
              value[providerId] ??
              state.lastValidatedAtByDomain.embedding[providerId] ??
              state.lastValidatedAtByDomain.ai[providerId] ??
              null;
            return nextState;
          }, {}),
        },
      };
    }),
  setAiRequestTimeoutMs: value => set({ aiRequestTimeoutMs: value }),
  setAiMaxConcurrentRequests: value => set({ aiMaxConcurrentRequests: value }),
  setAiTaskCapabilityModel: (taskType, modelId) =>
    set(state => {
      const normalizedModel = modelId?.trim() || null;
      const taskSelections = { ...state.capabilitySelectionByTask };
      if (!normalizedModel) {
        if (!(taskType in taskSelections)) {
          return state;
        }
        delete taskSelections[taskType];
        return { capabilitySelectionByTask: taskSelections };
      }

      const baseSelection = state.capabilitySelectionByDomain.ai;
      const baseBinding = baseSelection
        ? resolveCapabilitySelectionBinding(
            baseSelection,
            Object.values(state.capabilityBindingsById)
          )
        : null;
      if (
        !baseBinding ||
        (baseBinding.source !== 'byok' && baseBinding.source !== 'server')
      ) {
        return state;
      }

      const availableModels = getCapabilityModelCatalogForBinding({
        catalogs: state.capabilityModelCatalogs,
        binding: baseBinding,
      });
      if (
        availableModels !== undefined &&
        !availableModels.includes(normalizedModel)
      ) {
        return state;
      }
      if (normalizedModel === baseBinding.modelId) {
        if (!(taskType in taskSelections)) {
          return state;
        }
        delete taskSelections[taskType];
        return { capabilitySelectionByTask: taskSelections };
      }

      const taskBinding = createCapabilityBinding({
        domain: 'ai',
        providerId: baseBinding.providerId,
        serviceId: baseBinding.serviceId,
        source: baseBinding.source,
        secretsProfileId: baseBinding.secretsProfileId,
        credentialId: baseBinding.credentialId,
        modelId: normalizedModel,
        validation: baseBinding.validation,
        validationReason: baseBinding.validationReason,
      });
      taskSelections[taskType] = {
        domain: 'ai',
        bindingId: taskBinding.bindingId,
        modelId: normalizedModel,
      };
      return {
        capabilityBindingsById: {
          ...state.capabilityBindingsById,
          [taskBinding.bindingId]: taskBinding,
        },
        capabilitySelectionByTask: taskSelections,
      };
    }),
  setAiTaskParameterOverride: (bindingId, modelId, taskType, value) =>
    set(state => {
      const normalizedBindingId = bindingId.trim();
      const normalizedModelId = modelId.trim();
      if (
        !normalizedBindingId ||
        !normalizedModelId ||
        state.capabilityBindingsById[normalizedBindingId]?.domain !== 'ai'
      ) {
        return state;
      }
      const normalizedOverride = normalizeAiTaskParameterOverride(value);
      const bindingConfig = {
        ...(state.aiTaskParameterConfig[normalizedBindingId] ?? {}),
      };
      const modelConfig = {
        ...(bindingConfig[normalizedModelId] ?? {}),
      };
      if (normalizedOverride) {
        modelConfig[taskType] = normalizedOverride;
      } else {
        delete modelConfig[taskType];
      }
      if (Object.keys(modelConfig).length > 0) {
        bindingConfig[normalizedModelId] = modelConfig;
      } else {
        delete bindingConfig[normalizedModelId];
      }
      const aiTaskParameterConfig = { ...state.aiTaskParameterConfig };
      if (Object.keys(bindingConfig).length > 0) {
        aiTaskParameterConfig[normalizedBindingId] = bindingConfig;
      } else {
        delete aiTaskParameterConfig[normalizedBindingId];
      }
      return { aiTaskParameterConfig };
    }),
});
