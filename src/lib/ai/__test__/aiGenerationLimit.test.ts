// 公共生成总上限协商测试，协议能力来自真实 Profile 解析器。
import { describe, expect, it } from 'vitest';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { resolveAiGenerationIntent } from '../aiGenerationIntent';

describe('生成总上限能力协商', () => {
  it('分离额度受思考回答上限约束且再次预检不重复减半', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'aliyun', model: 'qwen3-max',
      modelCapabilities: { 'qwen3-max': { reasoning: { maxOutputTokens: 1024 } } },
    });
    const first = resolveAiGenerationIntent({ capabilityProfile: profile, intent: {
      reasoning: { enabled: true },
      resourcePolicy: { maxOutputTokens: 8192, generationLimitScope: 'total' },
    } });
    expect(first.effective.resourcePolicy?.maxAnswerTokens).toBe(1024);
    expect(first.effective.resourcePolicy?.maxOutputTokens).toBe(5120);
    expect(resolveAiGenerationIntent({ capabilityProfile: profile, intent: {
      reasoning: { enabled: true }, resourcePolicy: first.effective.resourcePolicy,
    } }).effective.resourcePolicy).toEqual(first.effective.resourcePolicy);
  });
  it.each(['qwen-plus', 'qwen-flash', 'qwen-turbo'])(
    '%s 的已核对旧千问原生协议同时限制思考和回答',
    model => {
      const profile = resolveModelCapabilityProfile({
        providerId: 'aliyun',
        model,
      });
      const result = resolveAiGenerationIntent({
        capabilityProfile: profile,
        intent: {
          reasoning: { enabled: true },
          resourcePolicy: {
            maxOutputTokens: 1024,
            generationLimitScope: 'total',
          },
        },
      });
      expect(result.error).toBeUndefined();
      expect(result.effective.reasoning?.budgetTokens).toBe(512);
      expect(result.effective.resourcePolicy?.maxAnswerTokens).toBe(512);
    }
  );
  it.each(['ollama', 'deepseek', 'openai', 'claude'])(
    '%s 支持统一总上限',
    providerId => {
      const profile = resolveModelCapabilityProfile({
        providerId,
        model: 'test-model',
      });
      expect(profile.output.generationLimit).toBe('total');
      const result = resolveAiGenerationIntent({
        intent: {
          resourcePolicy: {
            maxOutputTokens: 8192,
            generationLimitScope: 'total',
          },
        },
        capabilityProfile: profile,
      });
      expect(result.error).toBeUndefined();
      expect(result.effective.resourcePolicy?.maxOutputTokens).toBe(8192);
    }
  );

  it('DashScope 已核对的原生模型可以使用合计上限，而未知模型不冒充支持', () => {
    expect(
      resolveModelCapabilityProfile({
        providerId: 'aliyun',
        model: 'qwen3.6-flash',
      }).output.generationLimit
    ).toBe('total');
    const result = resolveAiGenerationIntent({
      intent: {
        resourcePolicy: {
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
        },
      },
      capabilityProfile: resolveModelCapabilityProfile({
        providerId: 'aliyun',
        model: 'unverified-model',
      }),
    });
    expect(result.error).toMatchObject({
      code: 'capability_unavailable',
      parameter: 'resourcePolicy.maxOutputTokens',
    });
  });

  it('旧千问按公共策略分配思考和回答额度，合计不能超过生成上限', () => {
    const result = resolveAiGenerationIntent({
      intent: {
        reasoning: { enabled: true },
        resourcePolicy: {
          maxOutputTokens: 8192,
          generationLimitScope: 'total',
        },
      },
      capabilityProfile: resolveModelCapabilityProfile({
        providerId: 'aliyun',
        model: 'qwen3-8b',
      }),
    });
    expect(result.error).toBeUndefined();
    expect(result.effective.reasoning?.budgetTokens).toBe(4096);
    expect(result.effective.resourcePolicy?.maxAnswerTokens).toBe(4096);
  });

  it('关闭思考时不分配思考额度，全部生成额度给回答', () => {
    const result = resolveAiGenerationIntent({
      intent: {
        reasoning: { enabled: false },
        resourcePolicy: {
          maxOutputTokens: 1024,
          generationLimitScope: 'total',
        },
      },
      capabilityProfile: resolveModelCapabilityProfile({
        providerId: 'aliyun',
        model: 'qwen3-8b',
      }),
    });
    expect(result.error).toBeUndefined();
    expect(result.effective.reasoning).toEqual({ enabled: false });
    expect(result.effective.resourcePolicy?.maxAnswerTokens).toBe(1024);
  });

  it('未知能力不得省略上限后继续调用，也不得改变思考意图', () => {
    const result = resolveAiGenerationIntent({
      intent: {
        reasoning: { enabled: true },
        resourcePolicy: { maxOutputTokens: 10, generationLimitScope: 'total' },
      },
      capabilityProfile: resolveModelCapabilityProfile({
        providerId: 'custom-provider',
        model: 'custom',
      }),
    });
    expect(result.error).toBeDefined();
    expect(result.omitted).not.toContain('resourcePolicy.maxOutputTokens');
  });
});
