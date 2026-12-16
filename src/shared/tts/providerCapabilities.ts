import {
  BUILTIN_AI_PROVIDER_MANIFEST_LIST,
  NON_AI_PROVIDER_MANIFEST_LIST,
} from 'shared/providers';
import type {
  BuiltinAiProviderManifest,
  NonAiProviderManifest,
  ProviderTtsServiceManifest,
} from 'shared/providers/types';

import { supportsTtsModel } from './serviceModelSupport';

export { supportsTtsModel } from './serviceModelSupport';

/** 中文：只有 AI Provider Manifest 声明模型验证与云端来源策略。 */
const isBuiltinAiProviderManifest = (
  /** 中文：待判断是否携带 AI Provider 策略的能力声明。 */
  manifest: BuiltinAiProviderManifest | NonAiProviderManifest
): manifest is BuiltinAiProviderManifest => 'sourceCapabilities' in manifest;

/** 中文：设置、路由和协议注册共用的可序列化 TTS 服务声明。 */
export interface TtsServiceCapability extends ProviderTtsServiceManifest {
  /** 中文：声明该 Service 的 Provider 稳定标识。 */
  providerId: string;
}

/** 中文：跨 Provider Manifest 检查 TTS 服务、来源、添加凭据和模型发现契约。 */
export const buildTtsServiceCapabilities = (input: {
  /** 中文：可提供 AI/云端能力的 Provider 声明集合。 */
  builtinManifests: readonly BuiltinAiProviderManifest[];
  /** 中文：独立或本地能力 Provider 的声明集合。 */
  nonAiManifests: readonly NonAiProviderManifest[];
}): readonly TtsServiceCapability[] => {
  const manifests = [...input.builtinManifests, ...input.nonAiManifests];
  const services: TtsServiceCapability[] = [];
  const serviceKeys = new Set<string>();
  for (const manifest of manifests) {
    const declarations = manifest.ttsServices ?? [];
    const declaresTtsDomain = manifest.domains.includes('tts');
    if (declaresTtsDomain !== declarations.length > 0) {
      throw new Error(`tts_manifest_service_mismatch:${manifest.id}`);
    }
    for (const declaration of declarations) {
      const key = `${manifest.id.trim().toLowerCase()}:${declaration.serviceId.trim().toLowerCase()}`;
      if (!manifest.domains.includes('tts')) {
        throw new Error(`tts_service_domain_missing:${key}`);
      }
      if (!declaration.serviceId.trim() || serviceKeys.has(key)) {
        throw new Error(`duplicate_or_empty_tts_service:${key}`);
      }
      serviceKeys.add(key);
      if (declaration.sources.length === 0) {
        throw new Error(`tts_service_sources_missing:${key}`);
      }
      if (!declaration.voices.length) {
        throw new Error(`tts_service_voices_missing:${key}`);
      }
      if (
        !declaration.voices.some(
          voice => voice.id === declaration.defaultVoiceId
        )
      ) {
        throw new Error(`tts_service_default_voice_missing:${key}`);
      }
      let modelPattern: RegExp;
      try {
        modelPattern = new RegExp(declaration.modelIdPattern);
      } catch {
        throw new Error(`tts_service_model_pattern_invalid:${key}`);
      }
      if (
        declaration.fixedModel &&
        !modelPattern.test(declaration.fixedModel)
      ) {
        throw new Error(`tts_service_fixed_model_unsupported:${key}`);
      }
      if (isBuiltinAiProviderManifest(manifest)) {
        for (const source of ['byok', 'server'] as const) {
          if (
            declaration.sources.includes(source) !==
            manifest.sourceCapabilities[source]
          ) {
            throw new Error(`tts_service_source_mismatch:${key}:${source}`);
          }
        }
        if (declaration.sources.includes('local')) {
          throw new Error(`tts_service_source_mismatch:${key}:local`);
        }
      }
      if (declaration.sources.includes('byok')) {
        if (!manifest.ui.byokAdd) {
          throw new Error(`tts_byok_add_declaration_missing:${key}`);
        }
        if (
          isBuiltinAiProviderManifest(manifest) &&
          !declaration.fixedModel &&
          (!manifest.validationAdapter.listModels?.supported ||
            !manifest.validationAdapter.listModels.modelCatalogResolver)
        ) {
          throw new Error(`tts_byok_model_discovery_missing:${key}`);
        }
        if (
          isBuiltinAiProviderManifest(manifest) &&
          manifest.validationAdapter.listModels?.modelCatalogResolver ===
            'dashscope' &&
          !manifest.validationAdapter.listModels.queryParamsByDomain?.tts?.capabilities?.includes(
            'TTS'
          )
        ) {
          throw new Error(`tts_byok_model_discovery_filter_missing:${key}`);
        }
      }
      services.push({ providerId: manifest.id, ...declaration });
    }
  }
  return Object.freeze(services.map(service => Object.freeze(service)));
};

/** 中文：服务目录直接由 Provider Manifest 派生，避免另建设置能力清单。 */
export const TTS_SERVICE_CAPABILITIES = buildTtsServiceCapabilities({
  builtinManifests: BUILTIN_AI_PROVIDER_MANIFEST_LIST,
  nonAiManifests: NON_AI_PROVIDER_MANIFEST_LIST,
});

const ALIYUN_TTS_SERVICE_CAPABILITY = TTS_SERVICE_CAPABILITIES.find(
  service => service.providerId === 'aliyun'
);
if (!ALIYUN_TTS_SERVICE_CAPABILITY) {
  throw new Error('aliyun_tts_service_manifest_missing');
}

/** 中文：现有阿里云协议端口使用的 Service ID，直接派生自 Provider Manifest。 */
export const ALIYUN_TTS_SERVICE_ID = ALIYUN_TTS_SERVICE_CAPABILITY.serviceId;

/** 中文：既有阿里云目录/协议入口共用 Manifest 中的模型服务边界。 */
export const isAliyunTtsModelSupported = (
  /** 中文：待校验的阿里云 TTS 模型标识。 */
  model: string
): boolean => {
  const service = TTS_SERVICE_CAPABILITIES.find(
    item =>
      item.providerId === 'aliyun' && item.serviceId === ALIYUN_TTS_SERVICE_ID
  );
  return service ? supportsTtsModel(service, model) : false;
};

/** 中文：以 Provider/Service 完整身份查找声明，拒绝跨服务猜测。 */
export const getTtsService = (
  /** 中文：待查找 TTS 服务所属的 Provider。 */
  providerId: string,
  /** 中文：待查找 TTS 服务的稳定标识。 */
  serviceId: string,
  /** 中文：由 Provider Manifest 派生的服务集合。 */
  services: readonly TtsServiceCapability[] = TTS_SERVICE_CAPABILITIES
) =>
  services.find(
    service =>
      service.providerId === providerId && service.serviceId === serviceId
  );

/** 中文：音色偏好按服务隔离，身份编码不会因分隔符碰撞。 */
export const createTtsVoicePreferenceKey = (
  /** 中文：音色偏好所属的 Provider。 */
  providerId: string,
  /** 中文：音色偏好所属的 Service。 */
  serviceId: string
): string => JSON.stringify([providerId, serviceId]);

/** 中文：磁盘偏好只恢复当前服务声明允许的音色。 */
export const normalizeTtsVoicePreferences = (
  /** 中文：从设置存储读取的未知音色偏好值。 */
  input: unknown,
  /** 中文：用于校验偏好的可用 TTS 服务集合。 */
  services: readonly TtsServiceCapability[] = TTS_SERVICE_CAPABILITIES
): Record<string, string> => {
  if (!input || typeof input !== 'object') return {};
  const values = input as Record<string, unknown>;
  return Object.fromEntries(
    services.flatMap(service => {
      const key = createTtsVoicePreferenceKey(
        service.providerId,
        service.serviceId
      );
      const voiceId = values[key];
      return typeof voiceId === 'string' &&
        service.voices.some(voice => voice.id === voiceId)
        ? [[key, voiceId]]
        : [];
    })
  );
};
