import { describe, expect, it } from 'vitest';

import {
  listProviderIdsByDomain,
  resolveBuiltinAiProviderManifest,
} from '..';

describe('DeepSeek provider manifest', () => {
  it('被 AI 设置目录发现且只声明 BYOK 来源', () => {
    const manifest = resolveBuiltinAiProviderManifest('deepseek');

    expect(listProviderIdsByDomain('ai')).toContain('deepseek');
    expect(manifest).toMatchObject({
      id: 'deepseek',
      domains: ['ai'],
      sourceCapabilities: { byok: true, server: false },
      runtimeDefaults: {
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-flash',
      },
      capabilityDefaults: {
        reasoning: {
          enabled: true,
          deltaField: 'reasoning_content',
          messageField: 'reasoning_content',
        },
      },
      modelCapabilityDefaults: {
        reasoning: {
          scope: 'all_models',
          supported: true,
          control: 'toggle',
          defaultEnabled: true,
        },
      },
      requestPolicy: {
        endpoint: '/chat/completions',
        byokApiKeyRequired: true,
        stream: { supported: true, param: 'stream' },
        response_format: { supported: true, param: 'response_format' },
      },
    });
  });
});
