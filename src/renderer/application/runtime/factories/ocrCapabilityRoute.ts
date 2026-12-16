import { isLocalModelAvailable } from 'shared/localModels/availability';
import type { LocalModelsState } from 'shared/localModels/types';
import {
  OCR_SERVICE_CAPABILITIES,
  type OcrServiceCapability,
} from 'shared/ocr/providerCapabilities';
import { getLocalModelsRuntime } from '../bootstrap/localModelsRuntime';
// Renderer 设置边界生成 OCR 路由；OCR 执行对象不再读取设置 Store。
import {
  resolveBuiltinAiProviderManifest,
  resolveNonAiProviderManifest,
} from 'shared/providers';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  type AiCapabilityRouteResolution,
  createAiCapabilityRouteResolution,
  freezeAiCapabilityRoute,
} from 'shared/ai/capabilityRoute';
import type { AppError } from 'shared/appError';
import {
  isCapabilityBindingUsable,
  isCapabilitySelectionUsable,
  type CapabilityBinding,
  type CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import {
  type OcrCapabilityRoute,
  type OcrProviderId,
  createOcrCapabilitySelectionKey,
  isOcrCapabilitySourceSupported,
} from 'shared/ocr/capabilityRoute';
import { getRuntimeCapabilityAvailabilitySnapshot } from './capabilityAvailability';

/** 中文：解析 OCR 路由所需的最小设置快照。 */
export type OcrCapabilitySettingsSnapshot = {
  /** 中文：主进程唯一资源状态；本地服务只有数据与运行库均就绪才可路由。 */
  localModels?: LocalModelsState;
  /** 中文：本次捕获的 OCR 服务声明，扩展时同样走公共就绪校验。 */
  services?: readonly OcrServiceCapability[];
  /** 中文：扩展服务的来源声明；未传入时使用共享 Manifest。 */
  providerSources?: Readonly<
    Record<string, readonly OcrCapabilityRoute['source'][]>
  >;
  /** 中文：选定 Provider 的冻结地址，不含凭据。 */
  providerBaseUrl?: string;
  /** 中文：设置页当前唯一的完整 OCR 能力选择。 */
  capabilitySelection: CapabilitySelection | null;
  /** 中文：Selection 指向的 OCR Service Binding；缺失即不可执行。 */
  capabilityBinding: CapabilityBinding | null;
  /** 中文：设置同步后确认可用的 OCR Provider 集合。 */
  availableProviders?: readonly string[];
  /** 中文：Preload Registry 真实注册的 OCR Provider 集合快照；缺失即不可执行。 */
  runtimeAvailableProviders: readonly string[];
};

const OCR_ROUTE_NOT_CONFIGURED: AppError = {
  /** 中文：设置边界无法形成可执行 OCR 路由时的稳定错误码。 */
  code: 'provider_not_configured',
};

const OCR_SOURCE_NOT_SUPPORTED: AppError = {
  /** 中文：当前 Provider 没有声明所选来源，不能通过全局放开绕过。 */
  code: 'provider_not_configured',
  /** 中文：让设置层、运行时和通知层区分“来源未实现”与普通未配置。 */
  reason: 'ocr_source_not_supported',
};

/**
 * 中文：从显式设置快照生成 OCR 能力路由。
 *
 * 此函数不读取 Store、不访问 window、不发起 IO；它只负责设置选择结果。
 */
export const resolveOcrCapabilityRoute = (
  /** 中文：设置层捕获的最小 OCR 选择快照。 */
  settings: OcrCapabilitySettingsSnapshot
): AiCapabilityRouteResolution<OcrCapabilityRoute, AppError> => {
  const selection = settings.capabilitySelection;
  const binding = settings.capabilityBinding;
  if (
    !selection ||
    !binding ||
    binding.domain !== 'ocr' ||
    !isCapabilityBindingUsable(binding) ||
    !isCapabilitySelectionUsable(selection, [binding])
  ) {
    return createAiCapabilityRouteResolution(null, OCR_ROUTE_NOT_CONFIGURED);
  }

  const providerId = binding.providerId as OcrProviderId;

  if (
    settings.availableProviders &&
    !settings.availableProviders.includes(providerId)
  ) {
    return createAiCapabilityRouteResolution(null, OCR_ROUTE_NOT_CONFIGURED);
  }
  if (
    !Array.isArray(settings.runtimeAvailableProviders) ||
    !settings.runtimeAvailableProviders.includes(providerId)
  ) {
    return createAiCapabilityRouteResolution(null, OCR_ROUTE_NOT_CONFIGURED);
  }

  const source = binding.source;
  const sources =
    settings.providerSources?.[providerId] ??
    resolveBuiltinAiProviderManifest(providerId)?.ocrSources ??
    resolveNonAiProviderManifest(providerId)?.ocrSources;
  if (!isOcrCapabilitySourceSupported(source, sources)) {
    return createAiCapabilityRouteResolution(null, OCR_SOURCE_NOT_SUPPORTED);
  }
  const model = selection.modelId ?? binding.modelId ?? null;
  const services = (settings.services ?? OCR_SERVICE_CAPABILITIES).filter(
    service => service.providerId === providerId
  );
  const service = services.find(
    service => service.serviceId === binding.serviceId
  );
  if (
    services.length &&
    (!service || (service.fixedModel && service.fixedModel !== model))
  )
    return createAiCapabilityRouteResolution(null, OCR_ROUTE_NOT_CONFIGURED);
  if (source === 'local' && service?.resource) {
    const state = settings.localModels;
    const runtimeReady =
      state?.models.find(item => item.model.id === service.resource!.modelId)
        ?.runtimeReady === true;
    if (!state || !isLocalModelAvailable(service.resource, state, runtimeReady))
      return createAiCapabilityRouteResolution(null, {
        code: 'provider_not_configured',
        reason: 'ocr_local_resources_missing',
      });
  }

  const route = freezeAiCapabilityRoute({
    domain: 'ocr' as const,
    providerId,
    source,
    model,
    ...(source === 'byok'
      ? {
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
        }
      : {}),
    ...(settings.providerBaseUrl ? { baseUrl: settings.providerBaseUrl } : {}),
    selectionKey: createOcrCapabilitySelectionKey(providerId, source, model),
    fallbackReason: null,
  });
  return createAiCapabilityRouteResolution(route, OCR_ROUTE_NOT_CONFIGURED);
};

/** 中文：捕获当前设置并生成下一次 OCR 请求使用的路由快照。 */
export const getSelectedOcrCapabilityRoute = (): OcrCapabilityRoute | null => {
  const settings = useSettingsStore.getState();
  const runtimeSnapshot = getRuntimeCapabilityAvailabilitySnapshot();
  const selection = settings.capabilitySelectionByDomain.ocr ?? null;
  const binding = selection
    ? (settings.capabilityBindingsById[selection.bindingId] ?? null)
    : null;
  const resolution = resolveOcrCapabilityRoute({
    localModels: getLocalModelsRuntime().getState(),
    capabilitySelection: selection,
    capabilityBinding: binding,
    availableProviders: settings.availableProvidersByDomain.ocr,
    providerBaseUrl: binding
      ? settings.providerConfigs[binding.providerId]?.baseUrl
      : undefined,
    runtimeAvailableProviders: runtimeSnapshot?.providersByDomain.ocr ?? [],
  });
  return resolution.status === 'available' ? resolution.route : null;
};
