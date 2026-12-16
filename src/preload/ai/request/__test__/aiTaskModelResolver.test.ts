// Tests for task-scoped frozen AI capability routes.
import { describe, expect, it } from 'vitest';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import {
  createCapabilityBinding,
  type CapabilityBinding,
  type CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { resolveAiTaskRoute } from '../aiTaskModelResolver';

const createSnapshot = (
  binding: CapabilityBinding,
  selection: CapabilitySelection = {
    domain: 'ai',
    bindingId: binding.bindingId,
    ...(binding.modelId ? { modelId: binding.modelId } : {}),
  },
  extra: Record<string, unknown> = {}
) => ({
  capabilityBindingsById: { [binding.bindingId]: binding },
  capabilitySelectionByDomain: { ai: selection },
  ...extra,
});

describe('aiTaskModelResolver', () => {
  it('基础路由只从正式 Binding 读取 Provider、来源、凭据和模型', () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'gpt-selected',
      validation: 'valid',
    });
    const route = resolveAiTaskRoute({
      snapshot: createSnapshot(binding, undefined, {
        providerSourceByDomain: { ai: { openai: 'server', ollama: 'byok' } },
        selectedModelByDomain: { ai: { openai: 'stale-model' } },
      }) as never,
    });

    expect(route).toEqual({
      bindingId: binding.bindingId,
      providerId: 'openai',
      providerSource: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      selectedModel: 'gpt-selected',
    });
  });

  it('没有正式 AI 选择时不猜测路由', () => {
    const route = resolveAiTaskRoute({
      snapshot: {} as never,
    });

    expect(route).toEqual({ providerId: null, providerSource: undefined });
  });

  it('任务 Binding 冻结独立 Provider、来源、凭据和模型，不跟随基础 Binding 漂移', () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-base',
      validation: 'valid',
    });
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'gpt-task',
      validation: 'valid',
    });
    const route = resolveAiTaskRoute({
      snapshot: {
        capabilityBindingsById: {
          [baseBinding.bindingId]: baseBinding,
          [taskBinding.bindingId]: taskBinding,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: baseBinding.bindingId,
            modelId: 'qwen-base',
          },
        },
        capabilitySelectionByTask: {
          'replay-card-review': {
            domain: 'ai',
            bindingId: taskBinding.bindingId,
            modelId: 'gpt-task',
          },
        },
        capabilityModelCatalogs: {
          ai: {
            aliyun: { server: ['qwen-base'] },
            openai: { byok: ['gpt-task'] },
          },
        },
      } as never,
      taskType: 'replay-card-review',
    });

    expect(route).toEqual({
      bindingId: taskBinding.bindingId,
      providerId: 'openai',
      providerSource: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      selectedModel: 'gpt-task',
    });
  });

  it.each(SUPPORTED_AI_TASK_TYPES)(
    '任务 %s 使用设置页为该任务冻结的 Provider、来源、凭据和模型',
    /** 中文：当前参数是受支持任务注册表中的一个任务。 */
    taskType => {
      const baseBinding = createCapabilityBinding({
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        modelId: 'qwen-base',
        validation: 'valid',
      });
      const taskBinding = createCapabilityBinding({
        domain: 'ai',
        providerId: 'openai',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: 'profile-task',
        credentialId: 'credential-task',
        modelId: `task-model-${taskType}`,
        validation: 'valid',
      });
      const route = resolveAiTaskRoute({
        snapshot: {
          capabilityBindingsById: {
            [baseBinding.bindingId]: baseBinding,
            [taskBinding.bindingId]: taskBinding,
          },
          capabilitySelectionByDomain: {
            ai: {
              domain: 'ai',
              bindingId: baseBinding.bindingId,
              modelId: 'qwen-base',
            },
          },
          capabilitySelectionByTask: {
            [taskType]: {
              domain: 'ai',
              bindingId: taskBinding.bindingId,
              modelId: taskBinding.modelId,
            },
          },
          capabilityModelCatalogs: {
            ai: {
              aliyun: { server: ['qwen-base'] },
              openai: { byok: [taskBinding.modelId] },
            },
          },
        } as never,
        taskType,
      });

      expect(route).toEqual({
        bindingId: taskBinding.bindingId,
        providerId: 'openai',
        providerSource: 'byok',
        secretsProfileId: 'profile-task',
        credentialId: 'credential-task',
        selectedModel: `task-model-${taskType}`,
      });
    }
  );

  it('未配置任务专属 Binding 时继承基础 Binding', () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'gpt-server',
      validation: 'valid',
    });
    const route = resolveAiTaskRoute({
      snapshot: createSnapshot(binding) as never,
      taskType: 'interview-answer',
    });

    expect(route).toEqual({
      bindingId: binding.bindingId,
      providerId: 'openai',
      providerSource: 'server',
      selectedModel: 'gpt-server',
    });
  });

  it.each(SUPPORTED_AI_TASK_TYPES)(
    '任务 %s 未单独配置时严格继承设置页的基础 Binding',
    /** 中文：当前参数是受支持任务注册表中的一个任务。 */
    taskType => {
      const binding = createCapabilityBinding({
        domain: 'ai',
        providerId: 'deepseek',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: 'profile-global',
        credentialId: 'credential-global',
        modelId: 'deepseek-flash',
        validation: 'valid',
      });
      const route = resolveAiTaskRoute({
        snapshot: createSnapshot(binding) as never,
        taskType,
      });

      expect(route).toEqual({
        bindingId: binding.bindingId,
        providerId: 'deepseek',
        providerSource: 'byok',
        secretsProfileId: 'profile-global',
        credentialId: 'credential-global',
        selectedModel: 'deepseek-flash',
      });
    }
  );

  it('任务 Binding 已存在但失效时拒绝请求，不回退基础 Binding', () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'base-model',
      validation: 'valid',
    });
    const route = () =>
      resolveAiTaskRoute({
        snapshot: createSnapshot(baseBinding, undefined, {
          capabilitySelectionByTask: {
            'replay-card-review': {
              domain: 'ai',
              bindingId: 'missing-task-binding',
            },
          },
        }) as never,
        taskType: 'replay-card-review',
      });

    expect(route).toThrow(/task.*binding|binding.*task/i);
  });

  it('任务模型必须在该任务冻结的 Provider 与来源目录中', () => {
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'byok-only-model',
      validation: 'valid',
    });
    const route = () =>
      resolveAiTaskRoute({
        snapshot: createSnapshot(taskBinding, undefined, {
          capabilityModelCatalogs: {
            ai: {
              openai: {
                byok: ['byok-only-model'],
                server: ['server-model'],
              },
            },
          },
          capabilitySelectionByTask: {
            'replay-card-review': {
              domain: 'ai',
              bindingId: taskBinding.bindingId,
              modelId: 'byok-only-model',
            },
          },
        }) as never,
        taskType: 'replay-card-review',
      });

    expect(route).toThrow('not available for provider');
  });

  it('运行时不读取旧的模型字符串任务配置', () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'formal-model',
      validation: 'valid',
    });
    const route = resolveAiTaskRoute({
      snapshot: createSnapshot(binding, undefined, {
        /** 中文：旧字段只允许在迁移时消费，运行时不能再读取。 */
        aiTaskModelConfig: { 'replay-card-review': 'stale-model' },
      }) as never,
      taskType: 'replay-card-review',
    });

    expect(route.selectedModel).toBe('formal-model');
    expect(route).not.toHaveProperty('modelOverride');
  });
});
