import { describe, expect, it, vi } from 'vitest';

import { buildCoreByokAddStateInput } from '../settingsCore.byokAddInput';

describe('buildCoreByokAddStateInput', () => {
  it('maps runtime config and refresh callback for BYOK add state hook', () => {
    const bumpByokKeysRefreshNonce = vi.fn();
    const result = buildCoreByokAddStateInput({
      currentOllamaBaseUrl: 'http://localhost:11434',
      initialOpenAiBaseUrl: 'https://api.openai.com/v1',
      providerConfigs: {},
      providerValidation: {
        handleValidateOllama: vi.fn(),
        validateProvider: vi.fn(),
      },
      sttValidation: {
        validateSttProviderById: vi.fn(),
      },
      setProviderRuntimeConfigField: vi.fn(),
      bumpByokKeysRefreshNonce,
    });

    expect(result.initialVolcengineBaseUrl).toBe(
      'https://ark.cn-beijing.volces.com/api/v3'
    );
    expect(result.initialOpenAiBaseUrl).toBe('https://api.openai.com/v1');
    expect(result.initialAliyunBaseUrl).toBe(
      'https://dashscope.aliyuncs.com/api/v1'
    );
    result.onByokKeysRefresh();
    expect(bumpByokKeysRefreshNonce).toHaveBeenCalledTimes(1);
    expect(result).not.toHaveProperty('onByokProviderValidated');
  });

  it('normalizes an existing compatible DashScope address for the BYOK form', () => {
    const result = buildCoreByokAddStateInput({
      currentOllamaBaseUrl: 'http://localhost:11434',
      initialOpenAiBaseUrl: 'https://api.openai.com/v1',
      providerConfigs: {
        aliyun: {
          baseUrl: 'https://workspace.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
        },
      },
      providerValidation: {
        handleValidateOllama: vi.fn(),
        validateProvider: vi.fn(),
      },
      sttValidation: {
        validateSttProviderById: vi.fn(),
      },
      setProviderRuntimeConfigField: vi.fn(),
      bumpByokKeysRefreshNonce: vi.fn(),
    });

    expect(result.initialAliyunBaseUrl).toBe(
      'https://workspace.cn-beijing.maas.aliyuncs.com/api/v1'
    );
  });
});
