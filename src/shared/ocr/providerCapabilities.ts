/** 中文：OCR 服务由共享声明发现，设置、资源就绪和 IPC 注册共用身份。 */
import {
  BUILTIN_AI_PROVIDER_MANIFEST_LIST,
  NON_AI_PROVIDER_MANIFEST_LIST,
} from 'shared/providers';
import type { ProviderOcrServiceManifest } from 'shared/providers/types';
/** 中文：附带 Provider 身份的可序列化服务能力。 */
export interface OcrServiceCapability extends ProviderOcrServiceManifest {
  /** 中文：注册表中的稳定 Provider 身份。 */ providerId: string;
}
/** 中文：从 Manifest 投影服务，拒绝同一 Provider/Service 重复声明。 */
export const buildOcrServiceCapabilities = (
  /** 中文：生产内置和扩展声明，测试可注入第三服务。 */ manifests: readonly {
    id: string;
    domains: readonly string[];
    ocrServices?: readonly ProviderOcrServiceManifest[];
  }[]
): readonly OcrServiceCapability[] => {
  const keys = new Set<string>();
  const result: OcrServiceCapability[] = [];
  for (const manifest of manifests)
    for (const service of manifest.ocrServices ?? []) {
      const key = JSON.stringify([manifest.id, service.serviceId]);
      if (keys.has(key)) throw new Error('ocr_service_duplicate');
      if (
        !manifest.id.trim() ||
        !service.serviceId.trim() ||
        !service.sources.length ||
        !manifest.domains.includes('ocr')
      )
        throw new Error('ocr_service_invalid');
      keys.add(key);
      result.push({ ...service, providerId: manifest.id });
    }
  return result;
};
export const OCR_SERVICE_CAPABILITIES = buildOcrServiceCapabilities([
  ...BUILTIN_AI_PROVIDER_MANIFEST_LIST,
  ...NON_AI_PROVIDER_MANIFEST_LIST,
]);
