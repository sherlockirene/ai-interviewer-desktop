// Unit tests for SettingsApplicationService provider validation.
import { describe, expect, it } from 'vitest';

import type { AiProviderId } from 'shared/ai/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { SettingsApplicationService } from '../domain/settings/SettingsApplicationService';

const createService = (overrides?: {
  validateProvider?: (providerId: AiProviderId) => Promise<{
    ok: boolean;
    models?: string[];
    modelCatalogsByDomain?: ModelCatalogsByDomain;
    modelCapabilities?: AuthModelCapabilities;
    error?: { code: 'retryable' | 'provider_not_configured' };
  }>;
  availableProviders?: AiProviderId[];
}) => {
  let availableProviders = overrides?.availableProviders ?? [];
  const lastValidatedAt: Partial<Record<AiProviderId, number | null>> = {};
  const validateProvider =
    overrides?.validateProvider ?? (async () => ({ ok: true as const }));

  return {
    service: new SettingsApplicationService({
      validateProvider,
      getAvailableProviders: () => availableProviders,
      getLastValidatedAt: () => lastValidatedAt as any,
      setAvailableProviders: next => {
        availableProviders = next;
      },
    }),
    getAvailableProviders: () => availableProviders,
  };
};

describe('SettingsApplicationService', () => {
  it.each([{ availableProviders: [] }, { availableProviders: ['aliyun'] }] as { availableProviders: AiProviderId[] }[])('TTS-only 凭据验证不改变既有 AI Provider 集合 $availableProviders 或验证时间', async ({ availableProviders }) => {
    const { service, getAvailableProviders } = createService({ availableProviders,
      validateProvider: async () => ({ ok: true, models: ['qwen3-tts-flash'],
        modelCatalogsByDomain: { ai: [], tts: ['qwen3-tts-flash'] } }),
    });
    const previousTime = service.getState().lastValidatedAt.aliyun;
    const result = await service.validate('aliyun');
    expect(result.ok).toBe(true);
    expect(service.getState().validation.aliyun?.status).toBe('available');
    expect(getAvailableProviders()).toEqual(availableProviders);
    expect(service.getState().lastValidatedAt.aliyun).toBe(previousTime);
    expect(service.getState().validatedModels.aliyun ?? []).toEqual([]);
  });

  it('marks a provider available after successful validation', async () => {
    const { service, getAvailableProviders } = createService({
      validateProvider: async () => ({ ok: true }),
    });

    await service.validate('openai');

    expect(getAvailableProviders()).toContain('openai');
    expect(service.getState().validation.openai?.status).toBe('available');
    expect(service.getState().lastValidatedAt.openai ?? null).not.toBeNull();
  });

  it('returns discovered model capabilities from validation', async () => {
    const modelCapabilities = {
      'qwen3:8b': { reasoning: { supported: true } },
    };
    const { service } = createService({
      validateProvider: async () => ({
        ok: true,
        models: ['qwen3:8b'],
        modelCapabilities,
      }),
    });

    const result = await service.validate('ollama');

    expect(result).toEqual({
      ok: true,
      models: ['qwen3:8b'],
      modelCapabilities,
    });
  });

  it('removes provider on failed validation', async () => {
    const { service, getAvailableProviders } = createService({
      validateProvider: async () => ({
        ok: false,
      error: { code: 'provider_not_configured' },
      }),
      availableProviders: ['openai'],
    });

    await service.validate('openai');

    expect(getAvailableProviders()).not.toContain('openai');
    expect(service.getState().validation.openai?.status).toBe('error');
  });

  it('marks provider stale and removes availability', () => {
    const { service, getAvailableProviders } = createService({
      availableProviders: ['openai'],
    });

    service.markProviderStale('openai');

    expect(getAvailableProviders()).toEqual([]);
    // After marking stale, provider is removed from availableProviders and validation state
    expect(service.getState().validation.openai).toBeUndefined();
    expect(service.getState().lastValidatedAt.openai).toBeUndefined();
  });

});
