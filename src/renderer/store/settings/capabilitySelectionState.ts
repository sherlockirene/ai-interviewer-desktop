import {
  type CapabilityBinding,
  type CapabilityDomain,
  type CapabilitySelection,
  createCapabilityBinding,
  isCapabilityBindingSelectable,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import type { SettingsState } from './settingsStore.types';

/** 中文：正式能力路由写入 Settings Store 时需要同步的状态增量。 */
export type CapabilityRouteStatePatch = Pick<
  SettingsState,
  | 'capabilityBindingsById'
  | 'capabilitySelectionByDomain'
  | 'capabilitySelectionByTask'
  | 'providerSourceByDomain'
  | 'selectedServiceByDomain'
  | 'selectedModelByDomain'
  | 'availableProvidersByDomain'
>;

/** 中文：能力目录刷新时更新可用集，保留用户选择。 */
export type AvailableProviderStatePatch = Pick<
  SettingsState,
  | 'availableProvidersByDomain'
  | 'capabilitySelectionByDomain'
  | 'capabilitySelectionByTask'
>;

/** 中文：AI 基础路由切换时，任务选择需要一并清理或重绑的状态。 */
type AiTaskRoutePatch = Pick<
  SettingsState,
  'capabilityBindingsById' | 'capabilitySelectionByTask'
>;

/**
 * 中文：基础 AI 路由变化后，统一处理依赖它的任务级模型绑定。
 * Provider 改变时清空任务模型；同 Provider 的来源/凭据变化时保留模型意图，
 * 并把任务绑定重建到新来源与凭据上；任务模型与基础模型相同时恢复继承。
 *
 * @param state 中文：路由变化前的设置快照。
 * @param binding 中文：用户刚刚明确选择且身份完整的新基础 AI Binding。
 */
const createAiTaskRoutePatch = (
  state: SettingsState,
  binding: CapabilityBinding
): AiTaskRoutePatch => {
  const currentSelections = state.capabilitySelectionByTask ?? {};
  if (binding.domain !== 'ai' || Object.keys(currentSelections).length === 0) {
    return {
      capabilityBindingsById: state.capabilityBindingsById,
      capabilitySelectionByTask: currentSelections,
    };
  }

  const previousSelection = state.capabilitySelectionByDomain.ai;
  const bindings = Object.values(state.capabilityBindingsById);
  const previousBinding = previousSelection
    ? resolveCapabilitySelectionBinding(previousSelection, bindings)
    : null;
  if (!previousBinding || previousBinding.providerId !== binding.providerId) {
    return {
      capabilityBindingsById: state.capabilityBindingsById,
      capabilitySelectionByTask: {},
    };
  }

  const executionIdentityUnchanged =
    previousBinding.serviceId === binding.serviceId &&
    previousBinding.source === binding.source &&
    previousBinding.secretsProfileId === binding.secretsProfileId &&
    previousBinding.credentialId === binding.credentialId;
  if (executionIdentityUnchanged) {
    const nextSelections: SettingsState['capabilitySelectionByTask'] = {};
    for (const [taskType, selection] of Object.entries(currentSelections)) {
      const taskBinding = resolveCapabilitySelectionBinding(
        selection,
        bindings
      );
      if (taskBinding?.modelId?.trim() === binding.modelId?.trim()) {
        continue;
      }
      nextSelections[
        taskType as keyof SettingsState['capabilitySelectionByTask']
      ] = selection;
    }
    return {
      capabilityBindingsById: state.capabilityBindingsById,
      capabilitySelectionByTask:
        Object.keys(nextSelections).length ===
        Object.keys(currentSelections).length
          ? currentSelections
          : nextSelections,
    };
  }

  const nextBindings = { ...state.capabilityBindingsById };
  const nextSelections: SettingsState['capabilitySelectionByTask'] = {};
  for (const [taskType, selection] of Object.entries(currentSelections)) {
    const taskBinding = resolveCapabilitySelectionBinding(selection, bindings);
    const taskModel = taskBinding?.modelId?.trim();
    if (!taskBinding || taskBinding.domain !== 'ai' || !taskModel) {
      continue;
    }
    if (taskModel === binding.modelId) {
      continue;
    }

    const targetCatalog =
      binding.source === 'byok' || binding.source === 'server'
        ? getCapabilityModelCatalogForBinding({
            catalogs: state.capabilityModelCatalogs,
            binding,
          })
        : undefined;
    const taskModelIsAvailable =
      targetCatalog === undefined || targetCatalog.includes(taskModel);
    const nextTaskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: binding.providerId,
      serviceId: binding.serviceId,
      source: binding.source,
      secretsProfileId: binding.secretsProfileId,
      credentialId: binding.credentialId,
      modelId: taskModel,
      validation: taskModelIsAvailable ? binding.validation : 'invalid',
      validationReason: taskModelIsAvailable
        ? binding.validationReason
        : 'model_unavailable',
    });
    nextBindings[nextTaskBinding.bindingId] = nextTaskBinding;
    nextSelections[
      taskType as keyof SettingsState['capabilitySelectionByTask']
    ] = {
      domain: 'ai',
      bindingId: nextTaskBinding.bindingId,
      modelId: taskModel,
    };
  }

  return {
    capabilityBindingsById: nextBindings,
    capabilitySelectionByTask: nextSelections,
  };
};

/**
 * 中文：更新某能力域可用 Provider 列表，保留用户选择和任务级路由。
 * 执行层仍须检查当前目录，不能把保存的选择视为可用证明。
 *
 * @param state 中文：当前 Settings Store 快照。
 * @param domain 中文：本次刷新的能力域。
 * @param providers 中文：刷新后的完整可用 Provider 列表。
 */
export const createAvailableProviderStatePatch = (
  state: SettingsState,
  domain: CapabilityDomain,
  providers: string[]
): AvailableProviderStatePatch => {
  return {
    availableProvidersByDomain: {
      ...state.availableProvidersByDomain,
      [domain]: providers,
    },
    capabilitySelectionByDomain: state.capabilitySelectionByDomain,
    capabilitySelectionByTask: state.capabilitySelectionByTask,
  };
};

/**
 * 中文：把完整身份的 Binding 原子写成当前能力域的 Selection；模型服务健康异常不阻止记录意图。
 *
 * Provider、Service、来源、凭据和模型必须从同一个 Binding 进入状态，
 * 旧字段只在这里生成展示/迁移镜像，不能再由多个动作分别拼接正式路由。
 *
 * @param state 中文：当前 Settings Store 快照。
 * @param binding 中文：设置层确认身份完整的能力绑定；执行层仍独立检查其健康。
 */
export const createCapabilityRouteStatePatch = (
  state: SettingsState,
  binding: CapabilityBinding
): CapabilityRouteStatePatch | null => {
  if (!isCapabilityBindingSelectable(binding)) {
    return null;
  }
  if (
    (binding.domain === 'ai' || binding.domain === 'embedding') &&
    binding.modelId &&
    binding.source !== 'local'
  ) {
    const catalog = getCapabilityModelCatalogForBinding({
      catalogs: state.capabilityModelCatalogs,
      binding,
    });
    if (
      binding.validation === 'valid' &&
      catalog &&
      !catalog.includes(binding.modelId)
    ) {
      // 中文：目录一旦已知，正式路由只能冻结该 Provider+来源目录中的模型。
      return null;
    }
  }

  const selection: CapabilitySelection = {
    domain: binding.domain,
    bindingId: binding.bindingId,
    ...(binding.modelId ? { modelId: binding.modelId } : {}),
  };
  const availableProviders =
    state.availableProvidersByDomain[binding.domain] ?? [];
  const nextAvailableProviders = availableProviders.includes(binding.providerId)
    ? availableProviders
    : [...availableProviders, binding.providerId];
  const selectedModelsForDomain = {
    ...state.selectedModelByDomain[binding.domain],
  };
  if (binding.modelId) {
    selectedModelsForDomain[binding.providerId] = binding.modelId;
  } else {
    // 中文：Binding 没有模型时同步清除旧镜像，避免后续从旧来源复用模型。
    delete selectedModelsForDomain[binding.providerId];
  }
  const nextSelectedModelByDomain = {
    ...state.selectedModelByDomain,
    [binding.domain]: selectedModelsForDomain,
  };

  const isStt = binding.domain === 'stt';
  const aiTaskRoutePatch = createAiTaskRoutePatch(state, binding);
  return {
    capabilityBindingsById: {
      ...aiTaskRoutePatch.capabilityBindingsById,
      [binding.bindingId]: binding,
    },
    capabilitySelectionByTask: aiTaskRoutePatch.capabilitySelectionByTask,
    capabilitySelectionByDomain: {
      ...state.capabilitySelectionByDomain,
      [binding.domain]: selection,
    },
    providerSourceByDomain: {
      ...state.providerSourceByDomain,
      [binding.domain]: isStt
        ? {
            [binding.providerId]: binding.source,
          }
        : {
            ...state.providerSourceByDomain[binding.domain],
            [binding.providerId]: binding.source,
          },
    },
    selectedServiceByDomain: {
      ...state.selectedServiceByDomain,
      [binding.domain]: isStt
        ? {
            [binding.providerId]: binding.serviceId,
          }
        : {
            ...state.selectedServiceByDomain[binding.domain],
            [binding.providerId]: binding.serviceId,
          },
    },
    selectedModelByDomain: nextSelectedModelByDomain,
    availableProvidersByDomain: {
      ...state.availableProvidersByDomain,
      [binding.domain]: nextAvailableProviders,
    },
  };
};
