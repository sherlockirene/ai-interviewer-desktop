import { describe, expect, it } from 'vitest';

import {
  buildAiProviderOrigins,
  buildAiProviderSourceCapabilities,
} from './messages';

describe('buildAiProviderSourceCapabilities', () => {
  it('shows server for aliyun when server-managed by backend', () => {
    const capabilities = buildAiProviderSourceCapabilities({
      aiAvailableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      customLastValidatedAt: null,
    });

    expect(capabilities.aliyun).toEqual({
      byok: true,
      server: true,
    });
  });

  it('does not show server for provider not exposed by backend', () => {
    const capabilities = buildAiProviderSourceCapabilities({
      aiAvailableProviders: ['aliyun'],
      serverManagedProviders: [],
      customLastValidatedAt: null,
    });

    expect(capabilities.aliyun).toEqual({
      byok: true,
      server: false,
    });
  });

  it('does not expose server for client-unsupported provider even if backend exposes it', () => {
    const capabilities = buildAiProviderSourceCapabilities({
      aiAvailableProviders: ['openai'],
      serverManagedProviders: ['openai'],
      customLastValidatedAt: null,
    });

    expect(capabilities.openai).toEqual({
      byok: true,
      server: false,
    });
  });

  it('keeps ollama byok tied to validation history while server follows backend catalog', () => {
    const capabilities = buildAiProviderSourceCapabilities({
      aiAvailableProviders: ['ollama'],
      serverManagedProviders: ['ollama'],
      customLastValidatedAt: 1_700_000_000_000,
    });
    const origins = buildAiProviderOrigins({
      aiProviderSourceCapabilities: capabilities,
      aiProviderSource: {
        ollama: 'byok',
      },
    });

    expect(capabilities.ollama?.server).toBe(true);
    expect(origins.ollama).toBe('byok');
  });
});
