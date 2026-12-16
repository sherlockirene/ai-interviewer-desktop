// Builtin provider manifest registry helpers with duplicate-guard.
import type { BuiltinAiProviderManifest, ProviderDomain } from './types';

/** 中文：按能力域从任意 Manifest 子集投影 Provider 身份，便于验证纯 TTS 不进入 AI 域。 */
export const listManifestIdsByDomain = (
  /** 中文：需要筛选的业务能力域。 */
  domain: ProviderDomain,
  /** 中文：待投影的 Provider 身份与其能力域声明。 */
  manifests: readonly {
    /** 中文：跨能力稳定的 Provider 身份。 */
    id: string;
    /** 中文：该 Provider 显式声明的能力域集合。 */
    domains: readonly ProviderDomain[];
  }[]
): string[] =>
  manifests
    .filter(manifest => manifest.domains.includes(domain))
    .map(manifest => manifest.id);

export const createBuiltinAiProviderManifestRegistry = (
  manifests: readonly BuiltinAiProviderManifest[]
): Readonly<Record<string, BuiltinAiProviderManifest>> => {
  const registry: Record<string, BuiltinAiProviderManifest> = {};
  for (const manifest of manifests) {
    if (manifest.id in registry) {
      throw new Error(`duplicate_builtin_provider_manifest:${manifest.id}`);
    }
    registry[manifest.id] = manifest;
  }
  return registry;
};

export const listBuiltinAiProviderManifestIds = (
  manifests: readonly BuiltinAiProviderManifest[]
): readonly string[] => manifests.map(manifest => manifest.id);
