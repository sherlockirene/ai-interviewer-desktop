import { describe, expect, it } from 'vitest';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

import { resolveAiTaskExecutionPolicyFromSettings } from '../resolveAiTaskExecutionPolicyFromSettings';

type PolicySnapshot = NonNullable<
  Parameters<typeof resolveAiTaskExecutionPolicyFromSettings>[0]['snapshot']
>;
const DEFAULT_BYOK_CREDENTIAL_KEY = createCapabilityCredentialKey({
  secretsProfileId: 'default',
  credentialId: 'default',
});

/** 中文：为策略单测显式构造正式路由，不从任何旧 Provider 字段推导。 */
const withAiRoute = (
  snapshot: PolicySnapshot,
  /** 中文：测试中设置页明确冻结的 Provider。 */
  providerId: string,
  /** 中文：测试中设置页明确冻结的来源。 */
  source: 'byok' | 'server',
  /** 中文：测试中设置页明确冻结的模型。 */
  modelId: string
): PolicySnapshot => {
  const binding = createCapabilityBinding({
    domain: 'ai',
    providerId,
    serviceId: 'llm',
    source,
    secretsProfileId: source === 'byok' ? 'default' : undefined,
    /** 中文：测试使用不含密钥明文的凭据引用。 */
    credentialId: source === 'byok' ? 'default' : undefined,
    modelId,
    validation: 'valid',
  });
  return {
    ...snapshot,
    capabilityBindingsById: {
      ...snapshot.capabilityBindingsById,
      [binding.bindingId]: binding,
    },
    capabilitySelectionByDomain: {
      ...snapshot.capabilitySelectionByDomain,
      ai: { domain: 'ai', bindingId: binding.bindingId, modelId },
    },
  };
};

describe('resolveAiTaskExecutionPolicyFromSettings', () => {
  it.each(['byok', 'server'] as const)('思考模式额度与 %s 精确路由共同冻结', source => {
    const capability = { maxOutputTokens: 65536, reasoning: { maxOutputTokens: 1024 } };
    const snapshot = withAiRoute({
      aiDefaultMaxOutputTokens: 8192,
      aiDefaultReasoning: { mode: 'enabled' },
      aiModelCapabilitiesBySource: { aliyun: source === 'server'
        ? { server: { 'qwen3-max': capability } }
        : { byok: { [DEFAULT_BYOK_CREDENTIAL_KEY]: { 'qwen3-max': capability } } } },
    }, 'aliyun', source, 'qwen3-max');
    const policy = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot });
    expect(policy.selectionSnapshot?.reasoning?.enabled).toBe(true);
    expect(policy.resourcePolicy).toMatchObject({ maxOutputTokens: 5120, maxAnswerTokens: 1024 });
    snapshot.aiDefaultReasoning = { mode: 'disabled' };
    expect(policy.resourcePolicy.maxOutputTokens).toBe(5120);
    expect(resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer', snapshot }).resourcePolicy.maxOutputTokens).toBe(8192);
  });
  it.each(['byok', 'server'] as const)(
    '预算与 %s 路由在准备输入前共同冻结',
    source => {
      const snapshot = withAiRoute(
        { aiDefaultMaxOutputTokens: 1000 },
        'ollama',
        source,
        'model-a'
      );
      const policy = resolveAiTaskExecutionPolicyFromSettings({
        taskType: 'interview-answer',
        snapshot,
      });
      const binding = Object.values(snapshot.capabilityBindingsById!)[0];
      binding.modelId = 'model-b';
      snapshot.aiDefaultMaxOutputTokens = 2000;
      expect(policy.selectionSnapshot?.binding.modelId).toBe('model-a');
      expect(policy.selectionSnapshot?.binding.source).toBe(source);
      expect(policy.resourcePolicy.maxOutputTokens).toBe(1000);
      expect(Object.isFrozen(policy.selectionSnapshot?.binding)).toBe(true);
    }
  );
  it('根据设置冻结的正式 AI Binding 生成任务资源策略', () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      /** 中文：Binding 冻结非敏感凭据 ID，不保存密钥明文。 */
      credentialId: 'default',
      modelId: 'formal-model',
      validation: 'valid',
    });

    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'replay-card-review',
      snapshot: {
        /** 中文：设置层冻结的唯一 AI 能力选择。 */
        capabilityBindingsById: {
          [binding.bindingId]: binding,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: binding.bindingId,
            modelId: 'formal-model',
          },
        },
        aiModelCapabilitiesBySource: {
          ollama: {
            byok: {
              [DEFAULT_BYOK_CREDENTIAL_KEY]: {
                'formal-model': {
                  contextWindowTokens: 16000,
                  maxOutputTokens: 4000,
                },
              },
            },
          },
        },
        aiTaskParameterConfig: {
          [binding.bindingId]: {
            'formal-model': {
              'replay-card-review': { inputCeilingTokens: 7000 },
            },
          },
        },
      },
    });

    expect(result.resourcePolicy).toMatchObject({
      inputBudgetTokens: 7000,
      contextWindowLimitTokens: 16000,
      maxOutputTokens: 4000,
      generationLimitScope: 'total',
    });
  });

  it('returns an immutable policy snapshot for the request', () => {
    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'replay-card-review',
      taskResourcePolicy: { latencyClass: 'background' },
      snapshot: withAiRoute(
        {
          aiModelCapabilitiesBySource: {
            ollama: {
              byok: {
                [DEFAULT_BYOK_CREDENTIAL_KEY]: {
                  'review-model': {
                    inputModalities: ['text'],
                    contextWindowTokens: 8192,
                    maxOutputTokens: 4096,
                    runtimeContextWindowConfigurable: true,
                  },
                },
              },
            },
          },
        },
        'ollama',
        'byok',
        'review-model'
      ),
    });

    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.resourcePolicy)).toBe(true);
    expect(Object.isFrozen(result.diagnostics)).toBe(true);
  });

  it('uses the provider, model and capabilities frozen in the task Binding', () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'default-model',
      validation: 'valid',
    });
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'review-model',
      validation: 'valid',
    });
    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'replay-card-review',
      taskResourcePolicy: { latencyClass: 'background' },
      snapshot: {
        capabilityBindingsById: {
          [baseBinding.bindingId]: baseBinding,
          [taskBinding.bindingId]: taskBinding,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: baseBinding.bindingId,
            modelId: 'default-model',
          },
        },
        capabilitySelectionByTask: {
          'replay-card-review': {
            domain: 'ai',
            bindingId: taskBinding.bindingId,
            modelId: 'review-model',
          },
        },
        aiModelCapabilitiesBySource: {
          ollama: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: taskBinding.secretsProfileId!,
                credentialId: taskBinding.credentialId!,
              })]: {
                'review-model': {
                  inputModalities: ['text'],
                  contextWindowTokens: 16000,
                  maxOutputTokens: 4000,
                  runtimeContextWindowConfigurable: true,
                },
              },
            },
          },
        },
        aiTaskParameterConfig: {
          [taskBinding.bindingId]: {
            'review-model': {
              'replay-card-review': { inputCeilingTokens: 7000 },
            },
          },
        },
      },
    });

    expect(result.resourcePolicy).toEqual({
      inputBudgetTokens: 7000,
      contextWindowLimitTokens: 16000,
      maxOutputTokens: 4000,
      generationLimitScope: 'total',
      latencyClass: 'background',
    });
  });

  it('does not invent a model or window when current selection is incomplete', () => {
    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'replay-card-review',
      taskResourcePolicy: { latencyClass: 'background' },
      snapshot: {},
    });

    expect(result.resourcePolicy).toEqual({
      latencyClass: 'background',
      generationLimitScope: 'total',
      maxOutputTokens: 8192,
    });
    expect(result.diagnostics.reason).toBe('model_capability_unknown');
  });

  it('缺少正式领域选择时不自动构造模型策略', () => {
    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'replay-card-review',
      taskResourcePolicy: { latencyClass: 'background' },
      snapshot: {
        aiModelCapabilitiesBySource: {
          ollama: {
            byok: {
              [DEFAULT_BYOK_CREDENTIAL_KEY]: {
                'legacy-model': {
                  inputModalities: ['text'],
                  contextWindowTokens: 8192,
                  maxOutputTokens: 4096,
                  runtimeContextWindowConfigurable: true,
                },
              },
            },
          },
        },
        aiTaskParameterConfig: {
          ollama: {
            'legacy-model': {
              'replay-card-review': { inputCeilingTokens: 7000 },
            },
          },
        },
      },
    });

    expect(result.resourcePolicy).toEqual({
      latencyClass: 'background',
      generationLimitScope: 'total',
      maxOutputTokens: 8192,
    });
    expect(result.diagnostics.reason).toBe('model_capability_unknown');
  });

  it('只读取当前来源的模型能力，不串用另一来源的快照', () => {
    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'replay-card-review',
      snapshot: withAiRoute(
        {
          aiModelCapabilitiesBySource: {
            aliyun: {
              byok: {
                [DEFAULT_BYOK_CREDENTIAL_KEY]: {
                  'shared-model': {
                    contextWindowTokens: 8192,
                    maxOutputTokens: 2048,
                  },
                },
              },
              server: {
                'shared-model': {
                  contextWindowTokens: 32768,
                  maxOutputTokens: 8192,
                },
              },
            },
          },
        },
        'aliyun',
        'byok',
        'shared-model'
      ),
    });

    expect(result.resourcePolicy).toMatchObject({
      contextWindowLimitTokens: 8192,
      maxOutputTokens: 2048,
    });
  });

  it.each(
    SUPPORTED_AI_TASK_TYPES.filter(taskType => taskType !== 'interview-answer')
  )('%s 从设置读取后保持联合预算有效', taskType => {
    const result = resolveAiTaskExecutionPolicyFromSettings({
      taskType,
      snapshot: withAiRoute(
        {
          aiModelCapabilitiesBySource: {
            ollama: {
              byok: {
                [DEFAULT_BYOK_CREDENTIAL_KEY]: {
                  'gemma3:4b': {
                    inputModalities: ['text'],
                    contextWindowTokens: 8192,
                    maxOutputTokens: 8192,
                    runtimeContextWindowConfigurable: true,
                  },
                },
              },
            },
          },
          aiTaskParameterConfig: {
            [createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'default', modelId: 'gemma3:4b', validation: 'valid' }).bindingId]: {
              'gemma3:4b': {
                [taskType]: {
                  inputCeilingTokens: 4096,
                  contextWindowTokens: 8192,
                  maxOutputTokens: 2048,
                },
              },
            },
          },
        },
        'ollama',
        'byok',
        'gemma3:4b'
      ),
    });

    expect(result.resourcePolicy).toMatchObject({
      inputBudgetTokens: 4096,
      contextWindowTokens: 8192,
      maxOutputTokens: 2048,
    });
  });
});
