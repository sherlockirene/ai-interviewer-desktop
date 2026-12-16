import type { AiProviderId, BuiltinAiProviderId } from './types';
import {
  BUILTIN_AI_PROVIDER_IDS as BUILTIN_AI_PROVIDER_IDS_FROM_MANIFEST,
} from 'shared/providers';

export const BUILTIN_AI_PROVIDER_IDS: readonly BuiltinAiProviderId[] =
  BUILTIN_AI_PROVIDER_IDS_FROM_MANIFEST;

const BUILTIN_AI_PROVIDER_SET = new Set<string>(BUILTIN_AI_PROVIDER_IDS);

export const normalizeAiProviderId = (
  value: unknown
): AiProviderId | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized === 'custom') {
    return 'ollama';
  }
  return normalized as AiProviderId;
};

export const isBuiltinAiProviderId = (
  value: unknown
): value is BuiltinAiProviderId =>
  typeof value === 'string' && BUILTIN_AI_PROVIDER_SET.has(value);

export const normalizeBuiltinAiProviderList = (
  values: unknown[]
): BuiltinAiProviderId[] => {
  const result = new Set<BuiltinAiProviderId>();
  for (const item of values) {
    const normalized = normalizeAiProviderId(item);
    if (!normalized || !isBuiltinAiProviderId(normalized)) {
      continue;
    }
    result.add(normalized);
  }
  return Array.from(result);
};
