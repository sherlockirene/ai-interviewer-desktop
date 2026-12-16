// Shared helper for client-side AI server-source protocol support.
import type { BuiltinAiProviderId } from 'shared/ai/types';

import { BUILTIN_AI_PROVIDER_MANIFEST_LIST } from './manifests';
import {
  createBuiltinAiProviderManifestRegistry,
  listBuiltinAiProviderManifestIds,
} from './registry';

const BUILTIN_AI_PROVIDER_IDS = listBuiltinAiProviderManifestIds(
  BUILTIN_AI_PROVIDER_MANIFEST_LIST
) as readonly BuiltinAiProviderId[];

const BUILTIN_AI_PROVIDER_MANIFESTS =
  createBuiltinAiProviderManifestRegistry(BUILTIN_AI_PROVIDER_MANIFEST_LIST);

export const supportsClientAiServerSource = (providerId: string): boolean => {
  if (!BUILTIN_AI_PROVIDER_IDS.includes(providerId as BuiltinAiProviderId)) {
    return false;
  }
  return BUILTIN_AI_PROVIDER_MANIFESTS[
    providerId as BuiltinAiProviderId
  ].sourceCapabilities.server;
};
