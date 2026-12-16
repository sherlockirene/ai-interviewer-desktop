import type { AiProviderId } from 'shared/ai/types';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

/** 中文：直接从 Provider Manifest 读取卡片名称，避免维护第二份名称注册表。 */
export const resolveBuiltinProviderDisplayName = (
  providerId: AiProviderId
): string => resolveBuiltinAiProviderManifest(providerId)?.ui.displayName ?? '';
