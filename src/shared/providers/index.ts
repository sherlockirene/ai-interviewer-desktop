// Public entry for builtin provider manifests and lookup helpers.
import type { BuiltinAiProviderId } from 'shared/ai/types';
import type { ProviderDomain } from './types';

import { BUILTIN_AI_PROVIDER_MANIFEST_LIST } from './manifests';
import { NON_AI_PROVIDER_MANIFEST_LIST } from './nonAiManifests';
import {
  createBuiltinAiProviderManifestRegistry,
  listBuiltinAiProviderManifestIds,
  listManifestIdsByDomain,
} from './registry';
import type { BuiltinAiProviderManifest, NonAiProviderManifest } from './types';

export type { BuiltinAiProviderManifest, NonAiProviderManifest } from './types';

export const BUILTIN_AI_PROVIDER_MANIFESTS =
  createBuiltinAiProviderManifestRegistry(BUILTIN_AI_PROVIDER_MANIFEST_LIST);

export { BUILTIN_AI_PROVIDER_MANIFEST_LIST };
export { NON_AI_PROVIDER_MANIFEST_LIST };

export type NonAiProviderId =
  (typeof NON_AI_PROVIDER_MANIFEST_LIST)[number]['id'];

export const BUILTIN_AI_PROVIDER_IDS = listBuiltinAiProviderManifestIds(
  BUILTIN_AI_PROVIDER_MANIFEST_LIST
) as readonly BuiltinAiProviderId[];

export const resolveBuiltinAiProviderManifest = (
  providerId: string
): BuiltinAiProviderManifest | undefined =>
  BUILTIN_AI_PROVIDER_MANIFESTS[providerId as BuiltinAiProviderId];

/**
 * Builds a record keyed by builtin AI provider ids using a factory function.
 * This allows tests and runtime code to avoid hard-coding provider fields.
 */
export const buildAiProviderRecord = <T>(
  factory: (providerId: string) => T
): Record<string, T> => {
  const record: Record<string, T> = {};
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    record[providerId] = factory(providerId);
  }
  return record;
};

const NON_AI_PROVIDER_MANIFESTS = Object.fromEntries(
  NON_AI_PROVIDER_MANIFEST_LIST.map(manifest => [manifest.id, manifest])
) as Record<string, NonAiProviderManifest>;

export const resolveNonAiProviderManifest = (
  providerId: string
): NonAiProviderManifest | undefined => NON_AI_PROVIDER_MANIFESTS[providerId];

/**
 * Returns provider ids for a domain using shared provider manifests.
 */
export const listProviderIdsByDomain = (domain: ProviderDomain): string[] =>
  listManifestIdsByDomain(domain, [
    ...BUILTIN_AI_PROVIDER_MANIFEST_LIST,
    ...NON_AI_PROVIDER_MANIFEST_LIST,
  ]);

/**
 * Filters arbitrary provider ids to those supported by a target domain.
 */
export const filterProviderIdsByDomain = (
  domain: ProviderDomain,
  providerIds: readonly string[]
): string[] => {
  const allowedProviderIds = new Set(listProviderIdsByDomain(domain));
  return providerIds.filter(providerId => allowedProviderIds.has(providerId));
};

export { supportsClientAiServerSource } from './aiServerSourceSupport';
