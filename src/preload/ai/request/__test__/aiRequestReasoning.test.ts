import { describe, expect, it } from 'vitest';

import { resolveRequestReasoning } from '../aiRequestReasoning';

describe('resolveRequestReasoning', () => {
  it('冻结后的完整意图不受显式输入或模型默认值覆盖', () => {
    expect(resolveRequestReasoning({
      providerId: 'deepseek', model: 'deepseek-flash',
      explicitReasoning: { enabled: false },
      reasoningConfig: { resolved: true, reasoning: { enabled: true, effort: 'high' } },
    })).toEqual({ enabled: true, effort: 'high' });
    expect(resolveRequestReasoning({
      providerId: 'deepseek', model: 'deepseek-flash',
      reasoningConfig: { resolved: true },
    })).toBeUndefined();
  });
  it('使用统一能力 Profile 读取 DeepSeek 的默认 reasoning', () => {
    expect(
      resolveRequestReasoning({
        providerId: 'deepseek',
        model: 'deepseek-flash',
      })
    ).toEqual({ enabled: true });
  });

  it('能力未知时不把模型名称当成 reasoning 支持依据', () => {
    expect(
      resolveRequestReasoning({
        providerId: 'openai',
        model: 'custom-reasoning-model',
      })
    ).toBeUndefined();
  });

  it('Ollama 只有携带已验证能力时才生成默认 reasoning 意图', () => {
    expect(
      resolveRequestReasoning({
        providerId: 'ollama',
        model: 'qwen3:8b',
      })
    ).toBeUndefined();
    expect(
      resolveRequestReasoning({
        providerId: 'ollama',
        model: 'qwen3:8b',
        reasoningConfig: {
          modelCapabilities: {
            ollama: {
              'qwen3:8b': {
                reasoning: {
                  available: true,
                  supported: true,
                  control: 'toggle',
                  defaultEnabled: true,
                },
              },
            },
          },
        },
      })
    ).toEqual({ enabled: true });
    expect(
      resolveRequestReasoning({
        providerId: 'ollama',
        model: 'llama3.1:8b',
      })
    ).toBeUndefined();
  });
});
