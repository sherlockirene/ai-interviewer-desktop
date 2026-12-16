import { describe, expect, it } from 'vitest';

import { buildByokAddFieldValues } from '../settingsCore.byokFieldValue';

describe('settingsCore.byokFieldValue', () => {
  it('keeps OpenAI BYOK input in the editable draft instead of deriving it only from runtime config', () => {
    const result = buildByokAddFieldValues({
      currentOpenAiBaseUrl: 'https://api.openai.com/v1',
      byokAddDraftFieldValues: {
        'openai.apiKey': 'mock-key',
        'openai.baseUrl': 'http://localhost:8788/mock/openai/v1',
      },
      providerConfigs: {},
    });

    expect(result['openai.apiKey']).toBe('mock-key');
    expect(result['openai.baseUrl']).toBe(
      'http://localhost:8788/mock/openai/v1'
    );
  });

  it('builds byok add field values from drafts and runtime defaults', () => {
    const result = buildByokAddFieldValues({
      currentOpenAiBaseUrl: 'https://api.openai.com/v1',
      byokAddDraftFieldValues: {
        'ollama.baseUrl': 'http://ollama:11434',
      },
      providerConfigs: {
        volcengine: { baseUrl: 'https://volc' },
      },
    });

    expect(result['openai.apiKey']).toBe('');
    expect(result['ollama.baseUrl']).toBe('http://ollama:11434');
    expect(result['volcengine.apiKey']).toBe('');
    expect(result['tencent.secretId']).toBe('');
    expect(result['tencent.secretKey']).toBe('');
    expect(result['tencent.appId']).toBe('');
  });

  it('normalizes legacy DashScope addresses before displaying the BYOK field', () => {
    const result = buildByokAddFieldValues({
      currentOpenAiBaseUrl: 'https://api.openai.com/v1',
      byokAddDraftFieldValues: {
        'aliyun.baseUrl': 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      },
      providerConfigs: {},
    });

    expect(result['aliyun.baseUrl']).toBe(
      'https://dashscope.aliyuncs.com/api/v1'
    );
  });

  it('preserves manifest-derived fields for newly added providers', () => {
    const result = buildByokAddFieldValues({
      currentOpenAiBaseUrl: 'https://api.openai.com/v1',
      byokAddDraftFieldValues: {
        'deepseek.apiKey': 'sk-deepseek-input',
      },
      providerConfigs: {},
    });

    expect(result['deepseek.apiKey']).toBe('sk-deepseek-input');
  });
});
