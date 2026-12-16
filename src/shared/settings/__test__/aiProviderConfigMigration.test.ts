import { describe, expect, it } from 'vitest';

import {
  hasLegacyAiProviderConfigFields,
  normalizeAiProviderConfigsFromSnapshot,
} from '../aiProviderConfigMigration';

describe('aiProviderConfigMigration', () => {
  it('retains non-sensitive provider settings and drops every legacy API key', () => {
    const normalized = normalizeAiProviderConfigsFromSnapshot({
      snapshot: {
        openAiApiKey: 'legacy-key',
        openAiBaseUrl: 'https://legacy.local/v1',
        openAiModel: 'legacy-model',
        providerConfigs: {
          openai: {
            apiKey: 'schema-key',
            baseUrl: 'https://schema.local/v1',
            model: 'schema-model',
          },
        },
      },
      normalizeProviderId: value => String(value),
    });

    expect(normalized.openai).toEqual({
      baseUrl: 'https://schema.local/v1',
      model: 'schema-model',
    });
  });

  it('can prefer legacy top-level fields when migrating old snapshots', () => {
    const normalized = normalizeAiProviderConfigsFromSnapshot({
      snapshot: {
        openAiBaseUrl: 'https://legacy.local/v1',
        openAiModel: 'legacy-model',
        providerConfigs: {
          openai: {
            baseUrl: 'https://schema.local/v1',
            model: 'schema-model',
          },
        },
      },
      normalizeProviderId: value => String(value),
      preferLegacyValues: true,
    });

    expect(normalized.openai).toMatchObject({
      baseUrl: 'https://legacy.local/v1',
      model: 'legacy-model',
    });
  });

  it('detects whether a snapshot still carries legacy provider config fields', () => {
    expect(
      hasLegacyAiProviderConfigFields({
        providerConfigs: {},
      })
    ).toBe(false);
    expect(
      hasLegacyAiProviderConfigFields({
        ollamaModel: 'llama3',
      })
    ).toBe(true);
  });
});
