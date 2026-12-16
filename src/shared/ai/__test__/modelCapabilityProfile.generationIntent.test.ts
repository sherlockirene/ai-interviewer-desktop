// 中文：真实目录裁剪字段与已核实原生协议共同约束生成意图，不包含凭据。
import { describe, expect, it } from 'vitest';
import type { AiRequestReasoning } from 'lib/ai/types';
import { resolveAiGenerationIntent } from 'lib/ai/aiGenerationIntent';
import { resolveAiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import { resolveModelListCapabilities } from 'shared/providers/modelListCapabilities';
import { resolveModelCapabilityProfile } from '../modelCapabilities';

describe('模型目录到生成意图的能力闭环', () => {
  it('可切换模式的缺省默认仍继承已核实声明，显式关闭不被覆盖', () => {
    for (const defaultEnabled of [undefined, false]) {
      const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model: 'qwen3.8-max',
        modelCapabilities: { 'qwen3.8-max': { reasoning: { supported: true, control: 'toggle', defaultEnabled } } } });
      expect(profile.reasoning.defaultEnabled).toBe(defaultEnabled ?? true);
      for (const enabled of [false, true]) {
        expect(resolveAiGenerationIntent({ capabilityProfile: profile, intent: { reasoning: { enabled } } })
          .effective.reasoning?.enabled).toBe(enabled);
      }
    }
  });
  /** 中文：默认值与用户旧偏好都不能覆盖模型固定方向。 */
  const fixedMatrix = (['fixed_on', 'fixed_off'] as const).flatMap(control =>
    [undefined, false, true].flatMap(defaultEnabled =>
      [undefined, false, true].map(preference => ({ control, defaultEnabled, preference }))
    )
  );
  it.each(fixedMatrix)('固定方向 $control，默认 $defaultEnabled，偏好 $preference', row => {
    const expected = row.control === 'fixed_on';
    const modelCapability = {
      generationLimit: 'separate' as const,
      reasoning: { supported: true, control: row.control,
        ...(row.defaultEnabled === undefined ? {} : { defaultEnabled: row.defaultEnabled }),
        maxOutputTokens: 1024 },
    };
    const original = structuredClone(modelCapability);
    const profile = resolveModelCapabilityProfile({ providerId: 'custom', model: 'fixed-model',
      modelCapabilities: { 'fixed-model': modelCapability } });
    expect(profile.reasoning).toMatchObject({ state: 'fixed', defaultEnabled: expected });
    const result = resolveAiGenerationIntent({ capabilityProfile: profile, intent: {
      ...(row.preference === undefined ? {} : { reasoning: { enabled: row.preference } }),
      resourcePolicy: { generationLimitScope: 'total', maxOutputTokens: 8192 },
    } });
    expect(result.error).toBeUndefined();
    if (row.preference !== undefined) expect(result.effective.reasoning?.enabled).toBe(expected);
    const policy = resolveAiTaskExecutionPolicy({ taskType: 'interview-answer', providerId: 'custom',
      modelId: 'fixed-model', modelCapability, reasoning: { mode: row.preference ? 'enabled' : 'disabled' },
      defaultMaxOutputTokens: 8192 });
    expect(policy.resourcePolicy.maxOutputTokens).toBe(expected ? 5120 : 8192);
    expect(policy.diagnostics.generationLimitSupported).toBe(true);
    expect(modelCapability).toEqual(original);
  });
  it.each([
    'qwen3.6-flash-2026-04-16',
    'qwen3.8-max',
    'qwen3.8-flash',
  ])('%s 接住目录数值并补全已核实的思考开关和总生成限制', model => {
    const capabilities = resolveModelListCapabilities('dashscope', {
      output: {
        models: [{
          model,
          model_info: {
            context_window: 1000000,
            max_output_tokens: 65536,
            max_reasoning_tokens: 131072,
            reasoning_max_output_tokens: 65536,
          },
        }],
      },
    });
    const profile = resolveModelCapabilityProfile({
      providerId: 'aliyun', model, modelCapabilities: capabilities,
    });
    expect(profile.reasoning).toMatchObject({ state: 'supported', defaultEnabled: true });
    expect(profile.output.generationLimit).toBe('total');
    for (const enabled of [true, false]) {
      const result = resolveAiGenerationIntent({
        capabilityProfile: profile,
        intent: {
          reasoning: { enabled },
          resourcePolicy: { maxOutputTokens: 8192, generationLimitScope: 'total' },
        },
      });
      expect(result.error).toBeUndefined();
      expect(result.effective.reasoning?.enabled).toBe(enabled);
    }
  });

  it('qwen3-max 以分离额度执行总意图，不冒充支持合计协议字段', () => {
    const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model: 'qwen3-max' });
    expect(profile.output.generationLimit).toBe('separate');
    const result = resolveAiGenerationIntent({
      capabilityProfile: profile,
      intent: {
        reasoning: { enabled: true },
        resourcePolicy: { maxOutputTokens: 8192, generationLimitScope: 'total' },
      },
    });
    expect(result.error).toBeUndefined();
    expect(result.effective.reasoning?.budgetTokens).toBe(4096);
    expect(result.effective.resourcePolicy?.maxAnswerTokens).toBe(4096);
  });

  it.each(['qwen3.6-flash-2099-01-01', 'third-party/qwen3.8-max'])(
    '%s 不因名字相似就获得可执行声明', model => {
      const profile = resolveModelCapabilityProfile({ providerId: 'aliyun', model });
      expect(profile.reasoning.state).toBe('unknown');
      expect(profile.output.generationLimit).toBe('unknown');
    }
  );

  it('显式模型元数据仍优先于已核实的 Provider 声明', () => {
    const profile = resolveModelCapabilityProfile({
      providerId: 'aliyun', model: 'qwen3.8-max',
      modelCapabilities: { 'qwen3.8-max': {
        reasoning: { supported: false }, generationLimit: 'unknown',
      } },
    });
    expect(profile.reasoning.state).toBe('unsupported');
    expect(profile.output.generationLimit).toBe('unknown');
  });

  it('公共思考意图接住 max，模型明确不允许该档位时仍省略', () => {
    /** 中文：由模型列表提供且公共意图必须能表达的思考档位。 */
    const reasoning: AiRequestReasoning = { enabled: true, effort: 'max' };
    const capabilities = resolveModelListCapabilities('openai', { data: [{
      id: 'deepseek-flash', effort: { supported_levels: ['low', 'high', 'max'] },
    }] });
    const profile = resolveModelCapabilityProfile({
      providerId: 'deepseek', model: 'deepseek-flash', modelCapabilities: capabilities,
    });
    expect(resolveAiGenerationIntent({ capabilityProfile: profile, intent: { reasoning } })
      .effective.reasoning?.effort).toBe('max');
    const restricted = { ...profile, reasoning: { ...profile.reasoning, efforts: ['high'] as const } };
    expect(resolveAiGenerationIntent({
      capabilityProfile: { ...restricted, reasoning: { ...restricted.reasoning, efforts: ['high'] } },
      intent: { reasoning },
    }).omitted).toContain('reasoning.effort');
  });
});
