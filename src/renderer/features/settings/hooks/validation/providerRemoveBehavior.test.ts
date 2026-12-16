import { describe, expect, it } from 'vitest';

import {
  resolveProviderRemoveBehavior,
  resolveSelectedProviderAfterRemoval,
} from './providerRemoveBehavior';

describe('resolveProviderRemoveBehavior', () => {
  it('removes provider when only byok capability exists', () => {
    const result = resolveProviderRemoveBehavior({
      providerId: 'ollama',
      aiAvailableProviders: ['openai', 'ollama'],
      sourceCapabilities: {
        openai: { byok: true, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: true, server: false },
      },
    });

    expect(result.keepAsServerManaged).toBe(false);
    expect(result.nextAvailableProviders).toEqual(['openai']);
  });

  it('keeps provider when server capability exists', () => {
    const result = resolveProviderRemoveBehavior({
      providerId: 'ollama',
      aiAvailableProviders: ['openai', 'ollama'],
      sourceCapabilities: {
        openai: { byok: true, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: true, server: true },
      },
    });

    expect(result.keepAsServerManaged).toBe(true);
    expect(result.nextAvailableProviders).toEqual(['openai', 'ollama']);
  });

  it('clears selected provider when removed provider is no longer available', () => {
    const result = resolveSelectedProviderAfterRemoval({
      selectedProvider: 'ollama',
      removedProvider: 'ollama',
      keepSelectedProvider: false,
    });

    expect(result).toBeNull();
  });

  it('keeps selected provider when removed provider is still server-managed', () => {
    const result = resolveSelectedProviderAfterRemoval({
      selectedProvider: 'ollama',
      removedProvider: 'ollama',
      keepSelectedProvider: true,
    });

    expect(result).toBe('ollama');
  });

  it('leaves other selected provider unchanged', () => {
    const result = resolveSelectedProviderAfterRemoval({
      selectedProvider: 'openai',
      removedProvider: 'ollama',
      keepSelectedProvider: false,
    });

    expect(result).toBe('openai');
  });
});
