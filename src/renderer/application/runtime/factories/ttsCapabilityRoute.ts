/** 中文：TTS 设置边界冻结模型/音色/身份；Local 默认路由不覆盖任何显式选择。 */
import {
  createAiCapabilityRouteResolution,
  freezeAiCapabilityRoute,
} from 'shared/ai/capabilityRoute';
import type { AiCapabilityRouteResolution } from 'shared/ai/capabilityRoute';
import type { AppError } from 'shared/appError';
import {
  createCapabilityBinding,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { isLocalModelAvailable } from 'shared/localModels/availability';
import type { LocalModelsState } from 'shared/localModels/types';
import type { LocalTtsStatusByService } from 'shared/tts/ipc';
import { isLocalTtsServiceReady } from 'shared/tts/localTtsAvailability';
import {
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_SERVICE_ID,
} from 'shared/tts/localTtsResources';
import {
  createTtsVoicePreferenceKey,
  getTtsService,
  supportsTtsModel,
} from 'shared/tts/providerCapabilities';
import type { TtsServiceCapability } from 'shared/tts/providerCapabilities';
import { getTtsVoicesForModel } from 'shared/tts/serviceModelSupport';
import type { TtsCapabilityRoute } from 'shared/tts/types';

/** 中文：由设置/运行时捕获的最小非敏感配置，不在解析期间读取 Store 或 IO。 */
export interface TtsRouteSettings {
  selection: CapabilitySelection | null;
  binding: CapabilityBinding | null;
  runtimeServiceKeys: readonly string[];
  localStatusByService: LocalTtsStatusByService;
  /** 中文：本地模型删除/部署期间的公共资源状态快照。 */
  localModels?: LocalModelsState;
  availableModels?: readonly string[];
  serverManagedProviders: readonly string[];
  providerBaseUrl: string;
  voiceByService: Readonly<Record<string, string>>;
  /** 中文：可选注入的可序列化服务声明；默认使用内置 Provider Manifest。 */
  serviceCapabilities?: readonly TtsServiceCapability[];
}

/** 中文：显式配置必须完整且可执行；只有未选择时才使用就绪的免费 Local。 */
export const resolveTtsExecutionRoute = (
  input: TtsRouteSettings
): AiCapabilityRouteResolution<TtsCapabilityRoute, AppError> => {
  const unavailable = () =>
    createAiCapabilityRouteResolution<TtsCapabilityRoute, AppError>(null, {
      code: 'provider_not_configured',
      reason: 'tts_route_unavailable',
    });
  const isDefault = !input.selection;
  const binding = isDefault
    ? createCapabilityBinding({
        domain: 'tts',
        providerId: LOCAL_TTS_PROVIDER_ID,
        serviceId: LOCAL_TTS_SERVICE_ID,
        source: 'local',
        modelId: LOCAL_TTS_SERVICE_ID,
        validation: 'valid',
      })
    : resolveCapabilitySelectionBinding(
        input.selection,
        input.binding ? [input.binding] : []
      );
  if (!binding || binding.domain !== 'tts') return unavailable();
  const service = getTtsService(
    binding.providerId,
    binding.serviceId,
    input.serviceCapabilities
  );
  const model = binding.modelId ?? '';
  if (
    !service ||
    !service.sources.includes(binding.source) ||
    !supportsTtsModel(service, model) ||
    !input.runtimeServiceKeys.includes(
      `${binding.providerId}:${binding.serviceId}`
    )
  )
    return unavailable();
  if (
    binding.source === 'local'
      ? !isLocalTtsServiceReady(service, input.localStatusByService)
      : !input.availableModels?.includes(model)
  )
    return unavailable();
  if (binding.source === 'local' && service.resource && input.localModels) {
    const resource = input.localModels.models.find(
      item =>
        item.model.id === service.resource?.modelId &&
        item.model.version === service.resource?.version
    );
    if (
      !resource ||
      !isLocalModelAvailable(
        service.resource,
        input.localModels,
        resource.runtimeReady === true
      )
    )
      return unavailable();
  }
  if (
    binding.source === 'server' &&
    !input.serverManagedProviders.includes(binding.providerId)
  )
    return unavailable();
  const baseUrl =
    binding.source === 'local' ? '' : input.providerBaseUrl.trim();
  if (binding.source !== 'local' && !baseUrl) return unavailable();
  const configuredVoice =
    input.voiceByService[
      createTtsVoicePreferenceKey(binding.providerId, binding.serviceId)
    ];
  const voices = getTtsVoicesForModel(service, model);
  if (!voices.length) return unavailable();
  const voiceId = voices.some(voice => voice.id === configuredVoice)
    ? configuredVoice
    : (voices.find(voice => voice.id === service.defaultVoiceId)?.id ??
      voices[0].id);
  const route = freezeAiCapabilityRoute({
    domain: 'tts' as const,
    providerId: binding.providerId,
    serviceId: binding.serviceId,
    source: binding.source,
    model,
    voiceId,
    baseUrl,
    selectionKey: JSON.stringify([binding.bindingId, model, voiceId, baseUrl]),
    fallbackReason: isDefault ? 'local_default' : null,
    ...(binding.source === 'byok'
      ? {
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
        }
      : {}),
  });
  return createAiCapabilityRouteResolution(route, {
    code: 'provider_not_configured',
  } as AppError);
};
