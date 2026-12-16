import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityRouteStatePatch } from '../capabilitySelectionState';
// Embedding provider related settings actions
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

export type EmbeddingSettingsActions = {
  setEmbeddingModel: (
    /** 中文：当前正式 Embedding Binding 要选择的目录模型 ID。 */
    value: string
  ) => void;
};

export const createEmbeddingSettingsActions = (
  set: SettingsSet
): EmbeddingSettingsActions => ({
  setEmbeddingModel: value =>
    set(state => {
      const selection = state.capabilitySelectionByDomain.embedding;
      const binding = selection
        ? state.capabilityBindingsById[selection.bindingId]
        : undefined;
      if (binding?.domain !== 'embedding') {
        // 中文：模型编辑只更新正式活动 Binding；旧 Provider 镜像不能推测路由。
        return state;
      }
      const activeProvider = binding.providerId;
      const nextState = {
        selectedModelByDomain: {
          ...state.selectedModelByDomain,
          embedding: {
            ...state.selectedModelByDomain.embedding,
            [activeProvider]: value,
          },
        },
      };
      // 中文：Embedding 模型变化通过完整 Binding 原子更新正式路由。
      const nextBinding = createCapabilityBinding({
        domain: 'embedding',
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
      return routePatch
        ? {
            ...nextState,
            ...routePatch,
          }
        : state;
    }),
});
