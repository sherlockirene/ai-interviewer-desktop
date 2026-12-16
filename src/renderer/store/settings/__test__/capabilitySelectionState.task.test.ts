import { describe, expect, it } from 'vitest';
import {
  createCapabilityBinding,
  type CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityRouteStatePatch } from '../capabilitySelectionState';

describe('capability route changes and task bindings', () => {
  it('rebinds task models to a newly selected BYOK credential for the same provider', () => {
    const base = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'base-model',
      validation: 'valid',
    });
    const task = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'task-model',
      validation: 'valid',
    });
    const nextBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-b',
      credentialId: 'credential-b',
      modelId: 'base-model',
      validation: 'valid',
    });
    const taskSelection: CapabilitySelection = {
      domain: 'ai',
      bindingId: task.bindingId,
      modelId: task.modelId,
    };
    const patch = createCapabilityRouteStatePatch(
      {
        capabilityBindingsById: {
          [base.bindingId]: base,
          [task.bindingId]: task,
        },
        capabilitySelectionByDomain: {
          ai: { domain: 'ai', bindingId: base.bindingId, modelId: base.modelId },
        },
        capabilitySelectionByTask: {
          'replay-card-review': taskSelection,
        },
        availableProvidersByDomain: { ai: ['openai'] },
        selectedModelByDomain: { ai: { openai: 'base-model' } },
        providerSourceByDomain: { ai: { openai: 'byok' } },
        selectedServiceByDomain: { ai: { openai: 'llm' } },
      } as never,
      nextBase
    );
    const nextSelection = patch?.capabilitySelectionByTask[
      'replay-card-review'
    ];
    const nextTaskBinding = nextSelection
      ? patch?.capabilityBindingsById[nextSelection.bindingId]
      : undefined;

    expect(nextTaskBinding).toMatchObject({
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: 'profile-b',
      credentialId: 'credential-b',
      modelId: 'task-model',
    });
  });

  it('clears task-specific model choices when the active provider changes', () => {
    const oldBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'base-model',
      validation: 'valid',
    });
    const task = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'task-model',
      validation: 'valid',
    });
    const nextBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'ollama-profile',
      credentialId: 'ollama-credential',
      modelId: 'llama-model',
      validation: 'valid',
    });
    const patch = createCapabilityRouteStatePatch(
      {
        capabilityBindingsById: {
          [oldBase.bindingId]: oldBase,
          [task.bindingId]: task,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: oldBase.bindingId,
            modelId: oldBase.modelId,
          },
        },
        capabilitySelectionByTask: {
          'replay-card-review': {
            domain: 'ai',
            bindingId: task.bindingId,
            modelId: task.modelId,
          },
        },
        availableProvidersByDomain: { ai: ['openai'] },
        selectedModelByDomain: { ai: { openai: 'base-model' } },
        providerSourceByDomain: { ai: { openai: 'server' } },
        selectedServiceByDomain: { ai: { openai: 'llm' } },
      } as never,
      nextBase
    );

    expect(patch?.capabilitySelectionByTask).toEqual({});
  });

  it('returns a task to inheritance when its model becomes the base model', () => {
    const oldBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'base-model',
      validation: 'valid',
    });
    const task = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'task-model',
      validation: 'valid',
    });
    const nextBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'task-model',
      validation: 'valid',
    });

    const patch = createCapabilityRouteStatePatch(
      {
        capabilityBindingsById: {
          [oldBase.bindingId]: oldBase,
          [task.bindingId]: task,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: oldBase.bindingId,
            modelId: oldBase.modelId,
          },
        },
        capabilitySelectionByTask: {
          'replay-card-review': {
            domain: 'ai',
            bindingId: task.bindingId,
            modelId: task.modelId,
          },
        },
        availableProvidersByDomain: { ai: ['openai'] },
        selectedModelByDomain: { ai: { openai: 'base-model' } },
        providerSourceByDomain: { ai: { openai: 'byok' } },
        selectedServiceByDomain: { ai: { openai: 'llm' } },
      } as never,
      nextBase
    );

    expect(patch?.capabilitySelectionByTask).toEqual({});
  });

  it('切换来源后目录缺少任务模型时保留用户选择并将该任务 Binding 标记失效', () => {
    const oldBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'base-model',
      validation: 'valid',
    });
    const task = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'task-model',
      validation: 'valid',
    });
    const nextBase = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'base-model',
      validation: 'valid',
    });
    const taskSelection: CapabilitySelection = {
      domain: 'ai',
      bindingId: task.bindingId,
      modelId: 'task-model',
    };
    /** 中文：模拟切换后的 Server 目录只有基础模型，没有任务级自选模型。 */
    const capabilityModelCatalogs = {
      ai: { openai: { byok: ['base-model', 'task-model'], server: ['base-model'] } },
    };
    const patch = createCapabilityRouteStatePatch(
      {
        capabilityBindingsById: {
          [oldBase.bindingId]: oldBase,
          [task.bindingId]: task,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: oldBase.bindingId,
            modelId: 'base-model',
          },
        },
        capabilitySelectionByTask: { 'replay-card-review': taskSelection },
        capabilityModelCatalogs,
        availableProvidersByDomain: { ai: ['openai'] },
        selectedModelByDomain: { ai: { openai: 'base-model' } },
        providerSourceByDomain: { ai: { openai: 'byok' } },
        selectedServiceByDomain: { ai: { openai: 'llm' } },
      } as never,
      nextBase
    );
    const nextSelection = patch?.capabilitySelectionByTask[
      'replay-card-review'
    ];
    const nextTaskBinding = nextSelection
      ? patch?.capabilityBindingsById[nextSelection.bindingId]
      : undefined;

    expect(nextSelection?.modelId).toBe('task-model');
    expect(nextTaskBinding).toMatchObject({
      source: 'server',
      modelId: 'task-model',
      validation: 'invalid',
      validationReason: 'model_unavailable',
    });
    expect(patch?.capabilityBindingsById[nextBase.bindingId]).toEqual(nextBase);
  });
});
