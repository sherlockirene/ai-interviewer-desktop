import {
  TTS_SERVICE_CAPABILITIES,
  type TtsServiceCapability,
} from 'shared/tts/providerCapabilities';
/** 中文：TTS 复用公共 Registry，按 Provider 与 Service 显式注册。 */
import { createAiCapabilityRegistry } from '../../core/capabilityProviderRegistry';
import type { TtsProviderAdapter } from './ttsProviderAdapter';

/** 中文：查询键不携带凭据，只有实际注册的服务可以执行。 */
export type TtsServiceQuery = { providerId: string; serviceId: string };

/** 中文：构造领域 Registry；重复键在装配时拒绝，避免覆盖 Adapter。 */
export const createTtsProviderRegistry = (
  /** 中文：本次运行时组合的 TTS 协议适配器。 */
  adapters: readonly TtsProviderAdapter[] = [],
  /** 中文：设置与路由使用的可序列化 TTS 服务声明。 */
  serviceCapabilities: readonly TtsServiceCapability[] = TTS_SERVICE_CAPABILITIES
) => {
  const key = (query: TtsServiceQuery) =>
    `${query.providerId.trim().toLowerCase()}:${query.serviceId.trim().toLowerCase()}`;
  const declaredKeys = serviceCapabilities.map(service => key(service));
  const adapterKeys = adapters.map(adapter => key(adapter));
  for (const service of serviceCapabilities) {
    let modelPattern: RegExp;
    try {
      modelPattern = new RegExp(service.modelIdPattern);
    } catch {
      throw new Error(`tts_service_model_pattern_invalid:${key(service)}`);
    }
    if (
      !service.providerId.trim() ||
      !service.serviceId.trim() ||
      service.sources.length === 0 ||
      service.voices.length === 0 ||
      !service.voices.some(voice => voice.id === service.defaultVoiceId) ||
      (service.fixedModel !== undefined &&
        !modelPattern.test(service.fixedModel))
    ) {
      throw new Error(`tts_service_declaration_invalid:${key(service)}`);
    }
  }
  if (new Set(declaredKeys).size !== declaredKeys.length) {
    throw new Error('duplicate_tts_service_declaration');
  }
  if (new Set(adapterKeys).size !== adapterKeys.length) {
    throw new Error('duplicate_tts_service_adapter');
  }
  const declaredKeySet = new Set(declaredKeys);
  const adapterKeySet = new Set(adapterKeys);
  for (const adapterKey of adapterKeys) {
    if (!declaredKeySet.has(adapterKey)) {
      throw new Error(`tts_adapter_without_service_declaration:${adapterKey}`);
    }
  }
  for (const declaredKey of declaredKeys) {
    if (!adapterKeySet.has(declaredKey)) {
      throw new Error(`tts_service_without_adapter:${declaredKey}`);
    }
  }
  const entries = new Map(
    adapters.map(adapter => [key(adapter), adapter] as const)
  );
  return createAiCapabilityRegistry<
    TtsServiceQuery,
    string,
    TtsProviderAdapter
  >({
    domain: 'tts',
    keys: adapters.map(key),
    normalizeQuery: query =>
      typeof query === 'object' &&
      query !== null &&
      'providerId' in query &&
      'serviceId' in query &&
      typeof query.providerId === 'string' &&
      typeof query.serviceId === 'string'
        ? key(query as TtsServiceQuery)
        : null,
    resolveKey: id => {
      const adapter = entries.get(id);
      if (!adapter) throw new Error(`tts_provider_adapter_not_found:${id}`);
      return adapter;
    },
  });
};
export type TtsProviderRegistry = ReturnType<typeof createTtsProviderRegistry>;
