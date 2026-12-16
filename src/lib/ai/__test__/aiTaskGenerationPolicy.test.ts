// 全部文本任务的公共生成预算及旧设置迁移测试。
import { describe, expect, it } from 'vitest';
import { SUPPORTED_AI_TASK_TYPES } from '../taskTypes';
import { resolveAiTaskExecutionPolicy } from '../policy/aiTaskExecutionPolicyResolver';
import { normalizeAiTaskParameterOverride } from '../aiTaskParameterConfig';
import { migrateSettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

describe('公共生成预算', () => {
  it('模型默认忽略曾保存的自定义思考预算和强度', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer', providerId: 'aliyun', modelId: 'qwen3-8b',
      defaultMaxOutputTokens: 8192,
      reasoning: { mode: 'model_default', budgetTokens: 16384, effort: 'high' },
      modelCapability: { generationLimit: 'separate', maxOutputTokens: 32768,
        reasoning: { supported: true, defaultEnabled: true,
          maxBudgetTokens: 16384, efforts: ['low', 'high'], defaultEffort: 'low' } },
    });
    expect(policy.reasoning?.budgetTokens).toBe(4096);
    expect(policy.reasoning?.effort).not.toBe('high');
  });
  it('旧强度不再支持时保留设置意图并交付未应用诊断', () => {
    const reasoning = { mode: 'enabled' as const, effort: 'high' as const };
    const policy = resolveAiTaskExecutionPolicy({ taskType: 'interview-answer', providerId: 'custom-provider', modelId: 'fixture', reasoning, modelCapability: { reasoning: { supported: true, efforts: ['low'] } } });
    expect(policy.reasoning).toEqual({ enabled: true });
    expect(policy.diagnostics.omitted).toContain('reasoning.effort');
    expect(reasoning.effort).toBe('high');
  });
  it('公共有效预算接住思考回答上限，并保持设置值独立', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer', providerId: 'aliyun', modelId: 'qwen3-max',
      defaultMaxOutputTokens: 8192, reasoning: { mode: 'enabled' as const },
      modelCapability: { maxOutputTokens: 65536, contextWindowTokens: 262144,
        reasoning: { maxOutputTokens: 1024, maxBudgetTokens: 81920 } },
    });
    expect(policy.resourcePolicy.maxAnswerTokens).toBe(1024);
    expect(policy.resourcePolicy.maxOutputTokens).toBe(5120);
    expect(policy.diagnostics.configuredMaxOutputTokens).toBe(8192);
    expect(policy.diagnostics.clamped).toBe(true);
    expect(policy.diagnostics.generationLimitSupported).toBe(true);
  });
  it('思考预算超过总生成额度时标记裁剪并给正文保留一枚 Token', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer',
      providerId: 'aliyun',
      bindingId: 'binding-fixture',
      modelId: 'qwen3-8b',
      defaultMaxOutputTokens: 8192,
      modelCapability: {
        generationLimit: 'separate',
        maxOutputTokens: 32768,
        reasoning: {
          supported: true,
          defaultEnabled: true,
          maxBudgetTokens: 16384,
        },
      },
      resourceConfig: {
        'binding-fixture': {
          'qwen3-8b': {
            'interview-answer': {
              reasoning: { mode: 'enabled', budgetTokens: 16384 },
            },
          },
        },
      },
    });

    expect(policy.reasoning?.budgetTokens).toBe(8191);
    expect(policy.resourcePolicy.maxAnswerTokens).toBe(1);
    expect(policy.diagnostics.clamped).toBe(true);
    expect(
      policy.diagnostics.configuredOverride?.reasoning?.budgetTokens
    ).toBe(16384);
  });
  it('模型默认不继承全局自定义思考预算，仍按模型自动分配', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer',
      providerId: 'aliyun',
      bindingId: 'binding-fixture',
      modelId: 'qwen3-8b',
      defaultMaxOutputTokens: 8192,
      reasoning: { mode: 'enabled', budgetTokens: 16384 },
      modelCapability: {
        generationLimit: 'separate',
        maxOutputTokens: 32768,
        reasoning: {
          supported: true,
          defaultEnabled: true,
          maxBudgetTokens: 16384,
        },
      },
      resourceConfig: {
        'binding-fixture': {
          'qwen3-8b': {
            'interview-answer': { reasoning: { mode: 'model_default' } },
          },
        },
      },
    });

    expect(policy.reasoning?.budgetTokens).toBe(4096);
    expect(policy.diagnostics.clamped).toBe(false);
    expect(policy.diagnostics.configuredOverride?.reasoning).toEqual({
      mode: 'model_default',
    });
  });
  it('关闭思考后不使用思考回答上限，未知协议保持不可执行', () => {
    const input = {
      taskType: 'interview-answer' as const, providerId: 'aliyun', modelId: 'qwen3-max',
      defaultMaxOutputTokens: 8192, reasoning: { mode: 'disabled' as const },
      modelCapability: { reasoning: { maxOutputTokens: 1024 } },
    };
    expect(resolveAiTaskExecutionPolicy(input).resourcePolicy.maxOutputTokens).toBe(8192);
    expect(resolveAiTaskExecutionPolicy({ ...input, modelId: 'unknown' })
      .diagnostics.generationLimitSupported).toBe(false);
  });
  it('已知合计协议不拿思考回答上限冒充总上限', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer', providerId: 'deepseek', modelId: 'deepseek-flash',
      defaultMaxOutputTokens: 8192, reasoning: { mode: 'enabled' as const },
      modelCapability: { reasoning: { maxOutputTokens: 1024 } },
    });
    expect(policy.resourcePolicy.maxOutputTokens).toBe(8192);
    expect(policy.diagnostics.generationLimitSupported).toBe(true);
  });
  it.each(SUPPORTED_AI_TASK_TYPES)('%s 从同一个默认意图解析', taskType => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType,
      providerId: 'ollama',
      modelId: 'm',
      defaultMaxOutputTokens: 2048,
      modelCapability: { contextWindowTokens: 16000 },
    });
    expect(policy.resourcePolicy.maxOutputTokens).toBe(2048);
    expect(policy.resourcePolicy.generationLimitScope).toBe('total');
    expect(policy.resourcePolicy.inputBudgetTokens).toBe(13696);
    expect(policy.resourcePolicy.contextWindowTokens).toBeUndefined();
    expect(policy.resourcePolicy.contextWindowLimitTokens).toBe(16000);
  });

  it('精确覆盖优先并按已知模型输出能力裁剪，未知窗口不伪造上限', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer',
      providerId: 'ollama',
      modelId: 'm',
      defaultMaxOutputTokens: 8192,
      modelCapability: { maxOutputTokens: 1000 },
      resourceConfig: {
        ollama: { m: { 'interview-answer': { maxOutputTokens: 2000 } } },
      },
    });
    expect(policy.resourcePolicy.maxOutputTokens).toBe(1000);
    expect(policy.resourcePolicy.contextWindowLimitTokens).toBeUndefined();
    expect(policy.diagnostics.clamped).toBe(true);
  });

  it('高级窗口与迁移的输入上限同时生效，不使用旧执行算法', () => {
    const policy = resolveAiTaskExecutionPolicy({
      taskType: 'review-plan-generation',
      providerId: 'ollama',
      bindingId: 'binding-fixture',
      modelId: 'm',
      defaultMaxOutputTokens: 1000,
      resourceConfig: {
        'binding-fixture': {
          m: {
            'review-plan-generation': {
              contextWindowTokens: 10000,
              inputCeilingTokens: 5000,
            },
          },
        },
      },
    });
    expect(policy.resourcePolicy.inputBudgetTokens).toBe(5000);
    expect(policy.resourcePolicy.contextWindowTokens).toBe(10000);
    expect(policy.resourcePolicy).not.toHaveProperty('reservedOutputTokens');
  });

  it('加载边界保留旧输入上限与窗口，删除旧输出预留且迁移幂等', () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'm', secretsProfileId: 'default', credentialId: 'fixture', validation: 'valid' });
    const first = migrateSettingsSnapshot({
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: binding.bindingId, modelId: 'm' } },
      aiTaskResourceConfig: {
        ollama: {
          m: {
            'interview-answer': {
              inputBudgetTokens: 4000,
              contextWindowTokens: 10000,
              reservedOutputTokens: 9000,
            },
          },
        },
      },
    });
    const override = first.aiTaskParameterConfig[binding.bindingId].m['interview-answer'];
    expect(override).toEqual({
      inputCeilingTokens: 4000,
      contextWindowTokens: 10000,
    });
    expect(migrateSettingsSnapshot(first).aiTaskParameterConfig).toEqual(
      first.aiTaskParameterConfig
    );
    expect(
      normalizeAiTaskParameterOverride({
        inputBudgetTokens: 100,
        reservedOutputTokens: 100,
      })
    ).toBeUndefined();
  });
});
