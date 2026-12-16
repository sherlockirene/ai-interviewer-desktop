import { describe, expect, it } from 'vitest';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';

import {
  createAiGenerationCapabilityError,
  extractAiGenerationIntent,
  resolveAiGenerationIntent,
  buildAiGenerationIntentDiagnostics,
} from '../aiGenerationIntent';

describe('ai generation intent resolution', () => {
  it('Qwen3.8 声明强度档位及预算互斥，历史双参数只保留有效强度并记录省略', () => {
    const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model: 'qwen3.8-flash' });
    expect(profile.reasoning.efforts).toEqual(['low', 'medium', 'max']);
    expect(profile.reasoning.defaultEffort).toBe('max');
    const result = resolveAiGenerationIntent({ capabilityProfile: profile,
      intent: { reasoning: { enabled: true, effort: 'medium', budgetTokens: 4096 } } });
    expect(result.effective.reasoning).toEqual({ enabled: true, effort: 'medium' });
    expect(result.omitted).toContain('reasoning.budgetTokens');
    expect(result.warnings.length).toBeGreaterThan(0);
  });
  it('不把 Qwen3.8 的档位能力推断给未知快照', () => {
    const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model: 'qwen3.8-flash-unknown' });
    expect(profile.reasoning.efforts).toBeUndefined();
    expect(profile.constraints).toEqual([]);
  });
  it.each([
    { enabled: false, efforts: ['high'] as const, budget: 1024, expected: { enabled: false } },
    { enabled: true, efforts: undefined, budget: 1024, expected: { enabled: true, budgetTokens: 1024 } },
    { enabled: true, efforts: ['high'] as const, budget: 1.5, expected: { enabled: true, effort: 'high' } },
  ])('不发送关闭状态、未声明档位或非法预算 $enabled/$budget', row => {
    const profile = resolveModelCapabilityProfile({ providerId: 'custom-provider', model: 'fixture', modelCapabilities: {
      fixture: { reasoning: { supported: true, defaultEnabled: true, efforts: row.efforts ? [...row.efforts] : undefined, maxBudgetTokens: 2048 } },
    } });
    const result = resolveAiGenerationIntent({ capabilityProfile: profile, intent: { reasoning: { enabled: row.enabled, effort: 'high', budgetTokens: row.budget } } });
    expect(result.effective.reasoning).toEqual(row.expected);
    expect(result.omitted.length).toBeGreaterThan(0);
  });
  it('安全摘要只保留 Ollama 数值 options，不记录凭据和内容', () => {
    const summary = buildAiGenerationIntentDiagnostics({
      requested: {}, resolution: { effective: {}, omitted: [], warnings: [] },
      capabilitySource: 'provider_metadata',
      providerRequestBody: { think: true, messages: [{ content: 'private-content' }],
        apiKey: 'private-key', options: { num_predict: 8192, num_ctx: 32768,
          secret: 'private-option', stop: ['private-stop'] } },
    });
    expect(summary.applied).toEqual({ think: true, options: { num_predict: 8192, num_ctx: 32768 } });
    expect(JSON.stringify(summary)).not.toContain('private');
  });
  it('安全摘要不把非法 options 冒充已生效数值', () => {
    const summary = buildAiGenerationIntentDiagnostics({
      requested: {}, resolution: { effective: {}, omitted: [], warnings: [] },
      capabilitySource: 'provider_metadata',
      providerRequestBody: { options: { num_predict: 'secret', num_ctx: { secret: true } } },
    });
    expect(summary.applied).toEqual({});
  });
  it('总生成上限错误跨执行边界保留可操作原因和参数', () => {
    expect(
      createAiGenerationCapabilityError({
        code: 'capability_unavailable',
        parameter: 'resourcePolicy.maxOutputTokens',
        message: 'unsupported',
      })
    ).toMatchObject({
      reason: 'generation_limit_unsupported',
      parameter: 'resourcePolicy.maxOutputTokens',
    });
  });
  it('只从 Provider 请求提取公共生成意图，不携带协议字段', () => {
    expect(
      extractAiGenerationIntent({
        reasoning: { enabled: true },
        sampling: { temperature: 0.7 },
        resourcePolicy: { maxOutputTokens: 128 },
        outputJsonSchema: { type: 'object' },
      })
    ).toEqual({
      reasoning: { enabled: true },
      sampling: { temperature: 0.7 },
      resourcePolicy: { maxOutputTokens: 128 },
      outputJsonSchema: { type: 'object' },
    });
  });

  it('省略未支持或未知的可选参数并保留诊断', () => {
    const result = resolveAiGenerationIntent({
      intent: {
        reasoning: { enabled: true, effort: 'high' },
        sampling: {
          temperature: 0.7,
          topP: 0.9,
          stop: ['<END>'],
        },
      },
      capabilityProfile: {
        providerId: 'demo',
        model: 'demo-model',
        capabilitySource: 'provider_metadata',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: { state: 'unsupported' },
        generation: {
          temperature: { state: 'supported', min: 0, max: 1 },
          topP: { state: 'unsupported' },
          stop: { state: 'unknown' },
        },
        output: { structuredOutput: 'unknown' },
        constraints: [],
      },
    });

    expect(result.effective).toEqual({
      sampling: { temperature: 0.7 },
    });
    expect(result.omitted).toEqual([
      'reasoning',
      'reasoning.effort',
      'sampling.topP',
      'sampling.stop',
    ]);
    expect(result.warnings).toHaveLength(4);
    expect(result.error).toBeUndefined();
  });

  it('固定 reasoning 只应用模型声明的固定状态', () => {
    const result = resolveAiGenerationIntent({
      intent: { reasoning: { enabled: false, effort: 'low' } },
      capabilityProfile: {
        providerId: 'demo',
        model: 'fixed-model',
        capabilitySource: 'provider_metadata',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: {
          state: 'fixed',
          defaultEnabled: true,
          efforts: ['high'],
        },
        generation: {
          temperature: { state: 'unknown' },
          topP: { state: 'unknown' },
          stop: { state: 'unknown' },
        },
        output: { structuredOutput: 'unknown' },
        constraints: [],
      },
    });

    expect(result.effective.reasoning).toEqual({ enabled: true });
    expect(result.omitted).toEqual(['reasoning.effort']);
  });

  it('业务要求结构化输出但模型能力不足时在出站前返回错误', () => {
    const result = resolveAiGenerationIntent({
      intent: {
        outputJsonSchema: {
          type: 'object',
          properties: { answer: { type: 'string' } },
        },
      },
      requireStructuredOutput: true,
      capabilityProfile: {
        providerId: 'demo',
        model: 'text-only-model',
        capabilitySource: 'provider_metadata',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: { state: 'unknown' },
        generation: {
          temperature: { state: 'unknown' },
          topP: { state: 'unknown' },
          stop: { state: 'unknown' },
        },
        output: { structuredOutput: 'unsupported' },
        constraints: [],
      },
    });

    expect(result.error).toMatchObject({
      code: 'capability_unavailable',
      parameter: 'outputJsonSchema',
    });
    expect(result.effective.outputJsonSchema).toBeUndefined();
  });

  it('公共采样参数超出模型范围时省略非法值并保留告警', () => {
    const result = resolveAiGenerationIntent({
      intent: {
        sampling: {
          temperature: 1.2,
          topP: -0.1,
        },
      },
      capabilityProfile: {
        providerId: 'demo',
        model: 'bounded-model',
        capabilitySource: 'provider_metadata',
        inputModalities: ['text'],
        imageInput: { state: 'unsupported' },
        reasoning: { state: 'unknown' },
        generation: {
          temperature: { state: 'supported', min: 0, max: 1 },
          topP: { state: 'supported', min: 0, max: 1 },
          stop: { state: 'supported' },
        },
        output: { structuredOutput: 'unknown' },
        constraints: [],
      },
    });

    expect(result.effective.sampling).toBeUndefined();
    expect(result.omitted).toEqual(['sampling.temperature', 'sampling.topP']);
    expect(result.warnings).toEqual([
      'capability_sampling_temperature_out_of_range',
      'capability_sampling_topP_out_of_range',
    ]);
  });
});
