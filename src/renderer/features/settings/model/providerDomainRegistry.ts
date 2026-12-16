import { OCR_SERVICE_CAPABILITIES } from 'shared/ocr/providerCapabilities';
import { listProviderIdsByDomain } from 'shared/providers';

/**
 * 中文：由应用本地提供、无需 BYOK 或 Server 快照的能力 Provider。
 * 设置同步重建可用集时必须保留它们，避免账户切换或密钥刷新误删本地能力。
 */
export const LOCAL_PROVIDER_IDS_BY_DOMAIN = {
  ai: [],
  embedding: [],
  stt: ['macos', 'local-sherpa-onnx'],
  tts: ['local-kokoro'],
  ocr: [...new Set(OCR_SERVICE_CAPABILITIES.filter(service=>service.sources.includes('local')).map(service=>service.providerId))],
} as const;

/**
 * Settings provider domain metadata registry.
 * 新增 provider 时，按 domain 在这里声明即可被 domain 解析逻辑消费。
 */
export const DOMAIN_PROVIDER_IDS = {
  ai: listProviderIdsByDomain('ai'),
  embedding: listProviderIdsByDomain('embedding'),
  stt: [
    ...LOCAL_PROVIDER_IDS_BY_DOMAIN.stt,
    ...listProviderIdsByDomain('stt'),
  ] as const,
  tts: listProviderIdsByDomain('tts'),
  ocr: listProviderIdsByDomain('ocr') as readonly string[],
};
