import { describe, expect, it } from 'vitest';

import { resolveModelCapabilityProfile } from '../modelCapabilities';

describe('model capability profile', () => {
  it('DeepSeek 图片输入按官方具体模型区分', () => {
    expect(resolveModelCapabilityProfile({ providerId: 'deepseek', model: 'deepseek-flash' }).imageInput.state).toBe('supported');
    expect(resolveModelCapabilityProfile({ providerId: 'deepseek', model: 'deepseek-v4-pro' }).imageInput.state).toBe('unsupported');
    expect(resolveModelCapabilityProfile({ providerId: 'deepseek', model: 'unknown-new-model' }).imageInput.state).toBe('unknown');
  });
  it.each([
    { capability: undefined, state: 'unknown' },
    { capability: { contextWindowTokens: 8192 }, state: 'unknown' },
    { capability: { inputModalities: ['text'] as const }, state: 'unsupported' },
    { capability: { inputModalities: ['text', 'image'] as const }, state: 'supported' },
  ])('图像输入明确区分未知与不支持：$state', ({ capability, state }) => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'ollama', model: 'new-model',
      modelCapabilities: capability ? { 'new-model': JSON.parse(JSON.stringify(capability)) } : undefined,
    });
    expect(profile.imageInput?.state).toBe(state);
  });

  it('已核实图像声明按字段回退，但明确纯文本元数据优先', () => {
    expect(resolveModelCapabilityProfile({ providerId: 'ollama', model: 'gemma3:4b',
      modelCapabilities: { 'gemma3:4b': { contextWindowTokens: 8192 } },
    }).imageInput?.state).toBe('supported');
    expect(resolveModelCapabilityProfile({ providerId: 'ollama', model: 'gemma3:4b',
      modelCapabilities: { 'gemma3:4b': { inputModalities: ['text'] } },
    }).imageInput?.state).toBe('unsupported');
  });

  it('有思考能力线索不等于控制开关已确认', () => {
    const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model: 'future-model',
      modelCapabilities: { 'future-model': { reasoning: { available: true } } },
    });
    expect(profile.reasoning).toMatchObject({ available: true, state: 'unknown' });
  });
  it('只发现思考预算不推断开关，已核实模型仍继承原控制契约', () => {
    const capability = { reasoning: { maxBudgetTokens: 131072 } };
    expect(
      resolveModelCapabilityProfile({
        providerId: 'custom',
        model: 'unknown',
        modelCapabilities: { unknown: capability },
      }).reasoning.state
    ).toBe('unknown');
    expect(
      resolveModelCapabilityProfile({
        providerId: 'aliyun',
        model: 'qwen3.6-flash',
        modelCapabilities: { 'qwen3.6-flash': capability },
      }).reasoning.state
    ).toBe('supported');
  });
  it('优先使用模型元数据并保留通用能力状态', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'custom-provider',
      model: 'vision-reasoning-model',
      modelCapabilities: {
        'vision-reasoning-model': {
          inputModalities: ['text', 'image'],
          structuredOutput: 'json_schema',
          reasoning: {
            supported: true,
            defaultEnabled: true,
            efforts: ['low', 'high'],
          },
          generation: {
            temperature: { supported: true, min: 0, max: 1 },
            topP: { supported: false },
            stop: { supported: true },
          },
        },
      },
    });

    expect(profile).toMatchObject({
      providerId: 'custom-provider',
      model: 'vision-reasoning-model',
      capabilitySource: 'provider_metadata',
      inputModalities: ['text', 'image'],
      reasoning: {
        state: 'supported',
        defaultEnabled: true,
        efforts: ['low', 'high'],
      },
      generation: {
        temperature: { state: 'supported', min: 0, max: 1 },
        topP: { state: 'unsupported' },
        stop: { state: 'supported' },
      },
      output: {
        structuredOutput: 'supported',
        structuredOutputLevel: 'json_schema',
      },
    });
  });

  it('Provider 没有能力元数据时不从模型名称猜测高级能力', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'custom-openai-compatible',
      model: 'deepseek-r1:8b',
    });

    expect(profile.reasoning.state).toBe('unknown');
    expect(profile.inputModalities).toEqual(['text']);
    expect(profile.generation.temperature.state).toBe('unknown');
  });

  it('模型明确禁用能力时覆盖 Provider 默认能力', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'deepseek',
      model: 'deepseek-flash',
      modelCapabilities: {
        'deepseek-flash': {
          inputModalities: ['text'],
          reasoning: { supported: false },
        },
      },
    });

    expect(profile.reasoning.state).toBe('unsupported');
    expect(profile.capabilitySource).toBe('provider_metadata');
  });

  it('模型固定开启 reasoning 时返回 fixed 状态而不是可切换状态', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'custom-provider',
      model: 'fixed-reasoning-model',
      modelCapabilities: {
        'fixed-reasoning-model': {
          inputModalities: ['text'],
          reasoning: {
            supported: true,
            control: 'fixed_on',
            defaultEnabled: true,
          },
        },
      },
    });

    expect(profile.reasoning).toMatchObject({
      state: 'fixed',
      defaultEnabled: true,
    });
  });

  it('图片能力有模型覆盖时仍读取 Provider Manifest 的 reasoning 默认能力', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'deepseek',
      model: 'deepseek-flash',
    });

    expect(profile.reasoning.state).toBe('supported');
    expect(profile.capabilitySource).toBe('adapter_rule');
  });

  it('DeepSeek 使用 Provider 级能力契约覆盖未来新增模型', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'deepseek',
      model: 'deepseek-future-model',
    });

    expect(profile.reasoning).toMatchObject({
      state: 'supported',
      defaultEnabled: true,
    });
    expect(profile.capabilitySource).toBe('manifest');
  });

  it('Ollama 不从模型名称猜测 reasoning 支持', () => {
    const knownThinkingName = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: 'qwen3:8b',
    });
    const unknownModel = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: 'llama3.1:8b',
    });

    expect(knownThinkingName.reasoning.state).toBe('unknown');
    expect(unknownModel.reasoning.state).toBe('unknown');
    expect(knownThinkingName.capabilitySource).toBe('manifest');
    expect(unknownModel.capabilitySource).toBe('manifest');
  });

  it('Ollama 精确识别 gemma3:4b 的图像输入能力，但不推断其他 Gemma 标签', () => {
    const visionModel = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: 'gemma3:4b',
    });
    const unknownTag = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: 'gemma3:12b',
    });

    expect(visionModel.inputModalities).toEqual(['text', 'image']);
    expect(visionModel.capabilitySource).toBe('adapter_rule');
    expect(unknownTag.inputModalities).toEqual(['text']);
    expect(unknownTag.capabilitySource).toBe('manifest');
  });

  it('Ollama 显式模型元数据优先于随包验证规则', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: 'gemma3:4b',
      modelCapabilities: {
        'gemma3:4b': { inputModalities: ['text'] },
      },
    });

    expect(profile.inputModalities).toEqual(['text']);
    expect(profile.capabilitySource).toBe('provider_metadata');
  });

  it('DashScope 没有模型元数据时通过同一个 Profile 解析公开模型规则', () => {
    const thinkingModel = resolveModelCapabilityProfile({
      providerId: 'aliyun',
      model: 'qwen3.6-flash',
    });
    const ordinaryModel = resolveModelCapabilityProfile({
      providerId: 'aliyun',
      model: 'qwen-flash',
    });

    expect(thinkingModel.reasoning).toMatchObject({
      state: 'supported',
      defaultEnabled: true,
    });
    expect(ordinaryModel.reasoning).toMatchObject({
      state: 'supported',
      defaultEnabled: false,
    });
    expect(thinkingModel.capabilitySource).toBe('adapter_rule');
    expect(ordinaryModel.capabilitySource).toBe('adapter_rule');
  });

  it('DashScope 多模态模型通过同一个 Profile 暴露 text 和 image', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'aliyun',
      model: 'qwen3.6-flash',
    });

    expect(profile.inputModalities).toEqual(['text', 'image']);
    expect(profile.capabilitySource).toBe('adapter_rule');
  });

  it('不从未知的模型名称推断多模态和 reasoning 能力', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'aliyun',
      model: 'qwen-vl-preview-unknown',
    });

    expect(profile.inputModalities).toEqual(['text']);
    expect(profile.reasoning.state).toBe('unknown');
    expect(profile.capabilitySource).toBe('manifest');
  });

  it('部分模型元数据按字段回退到 Manifest，而不是覆盖成 unknown', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'deepseek',
      model: 'deepseek-flash',
      modelCapabilities: {
        'deepseek-flash': {
          /** 中文：服务端只返回输入模态，其他字段故意缺失。 */
          inputModalities: ['text'],
        },
      },
    });

    expect(profile).toMatchObject({
      reasoning: { state: 'supported' },
      output: {
        structuredOutput: 'supported',
        structuredOutputLevel: 'json_object',
      },
    });
  });
});
