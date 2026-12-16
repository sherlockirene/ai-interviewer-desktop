/** 中文：纯 OCR 设置投影，声明决定卡片，正式 Binding 决定选中态。 */
import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import { resolveOcrCapabilityRoute } from 'renderer/application/runtime/factories/ocrCapabilityRoute';
import {
  createCapabilityBinding,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import {
  OCR_SERVICE_CAPABILITIES,
  type OcrServiceCapability,
} from 'shared/ocr/providerCapabilities';
import type {
  LocalModelSnapshot,
  LocalModelsState,
} from 'shared/localModels/types';
/** 中文：OCR 卡片不包含 Provider 实例、路径或用户凭据。 */
export interface OcrSettingsCard {
  /** 中文：Provider/Service 卡片稳定身份。 */ key: string;
  /** 中文：Provider 注册身份。 */ providerId: string;
  /** 中文：声明展示名。 */ name: string;
  /** 中文：卡片使用的统一资源快照。 */ snapshot?: LocalModelSnapshot;
  /** 中文：正式选择是否指向当前卡片。 */ selected: boolean;
  /** 中文：是否可以形成可执行冻结路由。 */ canSelect: boolean;
}
/** 中文：展示与选择操作共用的数据输入。 */
export interface OcrSettingsInput {
  /** 中文：唯一设置 Store 的捕获快照。 */ settings: SettingsSnapshot;
  /** 中文：主进程唯一 Local 资源快照。 */ localModels: LocalModelsState;
  /** 中文：真实注册的 Provider 集合。 */ runtimeAvailableProviders: readonly string[];
  /** 中文：扩展声明，生产默认内置声明。 */ services?: readonly OcrServiceCapability[];
}
/** 中文：只有资源与原生适配器就绪时才返回候选 Binding；不改正式选择。 */
export const buildOcrSettingsState = (input: OcrSettingsInput) => {
  const bindings: Record<string, CapabilityBinding | null> = {};
  const cards = (input.services ?? OCR_SERVICE_CAPABILITIES)
    .filter(service => service.sources.includes('local'))
    .map(service => {
      const key = JSON.stringify([service.providerId, service.serviceId]);
      const binding = createCapabilityBinding({
        domain: 'ocr',
        providerId: service.providerId,
        serviceId: service.serviceId,
        source: 'local',
        modelId: service.fixedModel,
        validation: 'valid',
      });
      const resolution = resolveOcrCapabilityRoute({
        capabilityBinding: binding,
        capabilitySelection: {
          domain: 'ocr',
          bindingId: binding.bindingId,
          modelId: binding.modelId,
        },
        runtimeAvailableProviders: input.runtimeAvailableProviders,
        localModels: input.localModels,
        services: input.services,
      });
      const canSelect = resolution.status === 'available';
      bindings[key] = canSelect ? binding : null;
      return {
        key,
        providerId: service.providerId,
        name: service.displayName,
        snapshot: input.localModels.models.find(
          item => item.model.id === service.resource?.modelId
        ),
        selected:
          input.settings.capabilitySelectionByDomain.ocr?.bindingId ===
          binding.bindingId,
        canSelect,
      } satisfies OcrSettingsCard;
    });
  return { cards, bindings };
};
