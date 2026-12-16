// Tests for provider selection stage helpers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import { preloadLogger } from '../../../logger';
import {
  hydrateByokRuntimeCredentials,
  resolveActiveProviderForRequest,
  resolveAiTaskSelection as resolveAiTaskSelectionWithRegistry,
} from '../aiTaskSelection';
import { resolveRequestReasoning } from '../aiRequestReasoning';
import { buildDashScopeRequest } from 'lib/ai/providers/dashscope/buildDashScopeRequest';
import { createAiCapabilityRuntime } from '../../aiCapabilityRuntime';
import type { AiProviderRegistry } from '../../core/providerRegistry';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

/** 中文：选择层测试通过本地 helper 注入与生产相同的 Registry 依赖。 */
const providerRegistry = createAiCapabilityRuntime().llmProviderRegistry;
type SelectionOptions = NonNullable<
  Parameters<typeof resolveAiTaskSelectionWithRegistry>[1]
>;
/** 中文：为请求路由测试构造设置页已明确冻结的正式 AI Binding。 */
const withFormalAiRoute = (
  /** 中文：测试中的来源、模型和 Provider 配置偏好快照。 */
  snapshot: Parameters<typeof resolveAiTaskSelectionWithRegistry>[0],
  /** 中文：测试模拟用户在设置页明确点击选择的 Provider。 */
  providerId: string
) => {
  if (snapshot.capabilitySelectionByDomain?.ai) {
    return snapshot;
  }
  const source = snapshot.providerSourceByDomain?.ai;
  if (!source || typeof source !== 'object') {
    return snapshot;
  }
  const providerSource = (source as Record<string, unknown>)[providerId];
  if (providerSource !== 'byok' && providerSource !== 'server') {
    return snapshot;
  }
  const formalSource: 'byok' | 'server' = providerSource;
  const models = snapshot.selectedModelByDomain?.ai;
  const selectedModel =
    models && typeof models === 'object'
      ? (models as Record<string, unknown>)[providerId]
      : undefined;
  const configuredModel = snapshot.providerConfigs?.[providerId]?.model;
  const model =
    typeof selectedModel === 'string' && selectedModel.trim().length > 0
      ? selectedModel.trim()
      : typeof configuredModel === 'string' && configuredModel.trim().length > 0
        ? configuredModel.trim()
        : undefined;
  const binding = createCapabilityBinding({
    domain: 'ai',
    providerId,
    serviceId: 'llm',
    source: formalSource,
    secretsProfileId: formalSource === 'byok' ? 'default' : undefined,
    credentialId: formalSource === 'byok' ? 'default' : undefined,
    modelId: model,
    validation: 'valid',
  });
  return {
    ...snapshot,
    capabilityBindingsById: {
      ...(snapshot.capabilityBindingsById ?? {}),
      [binding.bindingId]: binding,
    },
    capabilitySelectionByDomain: {
      ...(snapshot.capabilitySelectionByDomain ?? {}),
      ai: {
        domain: 'ai' as const,
        bindingId: binding.bindingId,
        ...(model ? { modelId: model } : {}),
      },
    },
  };
};
const resolveAiTaskSelection = (
  snapshot: Parameters<typeof resolveAiTaskSelectionWithRegistry>[0],
  options?: Omit<SelectionOptions, 'providerRegistry'>,
  providerId?: string
) =>
  resolveAiTaskSelectionWithRegistry(
    providerId ? withFormalAiRoute(snapshot, providerId) : snapshot,
    {
      ...options,
      providerRegistry,
    }
  );

/** 中文：测试输入中的 Provider 配置只用于构造确定的本地路由目标，不会发网络请求。 */
const TASK_MATRIX_PROVIDER_CONFIGS = Object.fromEntries(
  providerRegistry.list().map(
    /** 中文：当前参数是唯一 LLM Registry 中已装配的 Provider ID。 */
    providerId => [
      providerId,
      {
        baseUrl:
          providerId === 'ollama'
            ? 'http://localhost:11434'
            : providerId.endsWith('-mock')
              ? 'http://localhost:8788'
              : `https://${providerId}.example/v1`,
        model: `stale-${providerId}-model`,
      },
    ]
  )
);

/** 中文：所有任务与 Registry 实际声明支持的 Provider/source 组合构成路由闭环矩阵。 */
const TASK_ROUTE_MATRIX = SUPPORTED_AI_TASK_TYPES.flatMap(
  (
    /** 中文：当前任务用于验证任务级正式 Binding 是否覆盖全局 Binding。 */
    taskType,
    /** 中文：索引用于让同 Provider 下不同任务拥有不同凭据档案。 */
    taskIndex
  ) => {
    const taskKey = taskType.replaceAll('-', '_');
    return providerRegistry.list().flatMap(
      /** 中文：对 Registry 中每个已装配 Provider 生成来源测试组合。 */
      providerId =>
        (['byok', 'server'] as const)
          .filter(
            /** 中文：跳过该 Provider 在正式 Manifest 中未声明支持的来源。 */
            source =>
              providerRegistry.resolve(providerId).supportsSource(source)
          )
          .map(
            /** 中文：每种受支持来源形成一条可独立断言的路由矩阵行。 */
            source => ({
              /** 中文：本矩阵行对应的业务 AI 任务。 */
              taskType,
              /** 中文：Provider 身份直接来自生产运行时 Registry。 */
              providerId,
              /** 中文：只生成该 Provider 在生产中声明支持的来源。 */
              source,
              /** 中文：BYOK 行使用每任务独立凭据档案，验证凭据冻结。 */
              ...(source === 'byok'
                ? {
                    secretsProfileId: `profile-${providerId}-${taskIndex}`,
                    credentialId: `credential-${providerId}-${taskKey}`,
                  }
                : {}),
              /** 中文：每个任务/Provider/source 组合使用独立模型名，便于发现串路由。 */
              modelId: `${providerId}-${source}-${taskKey}`,
            })
          )
    );
  }
);

describe('aiTaskSelection', () => {
  it('准备期间改设置后，执行仍读取冻结的模型、来源和凭据', async () => {
    const oldBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'old-profile',
      credentialId: 'old-credential',
      modelId: 'old-model',
      validation: 'valid',
    });
    const snapshot = {
      capabilityBindingsById: { [oldBinding.bindingId]: oldBinding },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai' as const,
          bindingId: oldBinding.bindingId,
          modelId: oldBinding.modelId,
        },
      },
      providerConfigs: {
        ollama: { baseUrl: 'http://localhost:11434', model: 'old-model' },
      },
      aiAvailableProviders: ['ollama'],
      aiDefaultMaxOutputTokens: 1000,
    };
    const policy = resolveAiTaskExecutionPolicyFromSettings({
      taskType: 'interview-answer',
      snapshot,
    });
    const newBinding = createCapabilityBinding({
      ...oldBinding,
      secretsProfileId: 'new-profile',
      credentialId: 'new-credential',
      modelId: 'new-model',
    });
    const selection = await resolveAiTaskSelection(
      {
        ...snapshot,
        capabilityBindingsById: { [newBinding.bindingId]: newBinding },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: newBinding.bindingId,
            modelId: newBinding.modelId,
          },
        },
      },
      {
        taskType: 'interview-answer',
        selectionSnapshot: policy.selectionSnapshot,
      }
    );
    expect(selection.route.requestModel).toBe('old-model');
    expect(selection.route.source).toBe('byok');
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'ollama',
      'old-credential',
      'http://localhost:11434',
      'old-profile'
    );
  });
  beforeEach(() => {
    invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        return {
          apiKey: 'frozen-test-key',
          baseUrl: String(args[2] ?? ''),
        };
      }
      return undefined;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(TASK_ROUTE_MATRIX)(
    '$taskType 按正式任务 Binding 冻结 $providerId/$source/模型，并只读取对应凭据',
    /** 中文：当前输入是一组由生产 Registry 生成的任务路由用例。 */
    async routeCase => {
      const baseBinding = createCapabilityBinding({
        /** 中文：全局 Binding 故意与任务 Binding 不同，用于捕捉错误继承。 */
        domain: 'ai',
        providerId: 'openai',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: 'profile-global',
        credentialId: 'credential-global',
        modelId: 'gpt-global-model',
        validation: 'valid',
      });
      const taskBinding = createCapabilityBinding({
        /** 中文：此 Binding 必须与当前任务在矩阵中的路由完全一致。 */
        domain: 'ai',
        providerId: routeCase.providerId,
        serviceId: 'llm',
        source: routeCase.source,
        ...('secretsProfileId' in routeCase
          ? {
              secretsProfileId: routeCase.secretsProfileId,
              credentialId: routeCase.credentialId,
            }
          : {}),
        modelId: routeCase.modelId,
        validation: 'valid',
      });
      const selectedCredentialId =
        'credentialId' in routeCase ? routeCase.credentialId : undefined;
      const selectedProfileId =
        'secretsProfileId' in routeCase
          ? routeCase.secretsProfileId
          : undefined;
      const serverManagedProviders = providerRegistry
        .list()
        .filter(providerId =>
          providerRegistry.resolve(providerId).supportsSource('server')
        );
      const selection = await resolveAiTaskSelection(
        {
          /** 中文：请求候选集合使用当前生产 Registry 中的全部 Provider。 */
          aiAvailableProviders: providerRegistry.list(),
          /** 中文：Server 候选集合只取 manifest/Registry 声明支持 Server 的 Provider。 */
          aiServerManagedProviders: serverManagedProviders,
          capabilityBindingsById: {
            [baseBinding.bindingId]: baseBinding,
            [taskBinding.bindingId]: taskBinding,
          },
          capabilitySelectionByDomain: {
            ai: {
              domain: 'ai',
              bindingId: baseBinding.bindingId,
              modelId: baseBinding.modelId,
            },
          },
          capabilitySelectionByTask: {
            [routeCase.taskType]: {
              domain: 'ai',
              bindingId: taskBinding.bindingId,
              modelId: taskBinding.modelId,
            },
          },
          /** 中文：旧 Provider 镜像模型刻意与 Binding 不同，不能覆盖用户选择。 */
          providerConfigs: TASK_MATRIX_PROVIDER_CONFIGS,
        } as never,
        { taskType: routeCase.taskType },
        routeCase.providerId
      );

      expect(selection.route).toMatchObject({
        domain: 'ai',
        providerId: routeCase.providerId,
        source: routeCase.source,
        model: routeCase.modelId,
        requestModel: routeCase.modelId,
        ...(selectedCredentialId
          ? {
              credentialId: selectedCredentialId,
              secretsProfileId: selectedProfileId,
            }
          : {}),
      });

      if (selectedCredentialId) {
        expect(invokeMock).toHaveBeenCalledOnce();
        expect(invokeMock).toHaveBeenCalledWith(
          BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
          routeCase.providerId,
          selectedCredentialId,
          expect.any(String),
          selectedProfileId
        );
      } else {
        expect(invokeMock).not.toHaveBeenCalled();
      }
    }
  );

  it('正式 Binding 未冻结模型时不从 Provider 配置镜像回退', async () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-A',
      credentialId: 'key-A',
      validation: 'valid',
    });

    await expect(
      resolveAiTaskSelection({
        /** 中文：正式 Selection/Binding 故意不含模型。 */
        capabilitySelectionByDomain: {
          ai: { domain: 'ai', bindingId: binding.bindingId },
        },
        capabilityBindingsById: { [binding.bindingId]: binding },
        aiAvailableProviders: ['openai'],
        /** 中文：旧 Provider 配置模型不可代替用户正式选择。 */
        providerConfigs: {
          openai: {
            baseUrl: 'https://api.openai.com/v1',
            model: 'stale-model',
          },
        },
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'selected_model_not_selected',
    });
  });

  it('BYOK Provider 缺少密钥应用适配时拒绝复用运行配置中的旧密钥', async () => {
    const registryEntry = providerRegistry.resolve('openai');
    const registryWithoutCredentialAdapter = {
      resolve: () => ({
        ...registryEntry,
        applyApiKeyForByok: undefined,
      }),
    } as unknown as AiProviderRegistry;

    await expect(
      hydrateByokRuntimeCredentials({
        runtimeProvider: 'openai',
        providerSource: 'byok',
        secretsProfileId: 'profile-A',
        credentialId: 'key-A',
        runtimeConfig: { apiKey: 'stale-settings-key' } as never,
        providerRegistry: registryWithoutCredentialAdapter,
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('根据冻结凭据读取并冻结该凭据自己的请求地址', async () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-A',
      credentialId: 'credential-A',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    invokeMock = vi.fn(async (channel: string) => {
      if (channel === 'byok-secrets:resolve-ai-runtime-credential') {
        return {
          apiKey: 'credential-A-key',
          baseUrl: 'https://credential-a.example/v1',
        };
      }
      return undefined;
    });

    const selection = await resolveAiTaskSelection({
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: binding.bindingId },
      },
      capabilityBindingsById: { [binding.bindingId]: binding },
      aiAvailableProviders: ['openai'],
      providerConfigs: {
        openai: {
          baseUrl: 'https://provider-global.example/v1',
          model: 'gpt-4o-mini',
        },
      },
    });

    expect(selection.route.runtimeProviderConfig).toMatchObject({
      apiKey: 'credential-A-key',
      baseUrl: 'https://credential-a.example/v1',
    });
    expect(invokeMock).toHaveBeenCalledWith(
      'byok-secrets:resolve-ai-runtime-credential',
      'openai',
      'credential-A',
      'https://provider-global.example/v1',
      'profile-A'
    );
  });

  it('prefers the selected provider when it is available', () => {
    expect(
      resolveActiveProviderForRequest({
        selectedProvider: 'openai',
        availableProviders: ['openai', 'aliyun'],
      })
    ).toBe('openai');
  });

  it('does not guess env provider when selected provider is missing', () => {
    expect(
      resolveActiveProviderForRequest({
        selectedProvider: null,
        availableProviders: ['openai', 'aliyun'],
      })
    ).toBeNull();
  });

  it('does not guess the only available provider when selection is empty', () => {
    expect(
      resolveActiveProviderForRequest({
        selectedProvider: null,
        availableProviders: ['ollama'],
      })
    ).toBeNull();
  });

  it('throws provider_not_configured when formal AI selection is missing', async () => {
    await expect(
      resolveAiTaskSelection({
        aiAvailableProviders: ['ollama'],
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('执行选择不从旧顶层 Provider 字段恢复选择', async () => {
    await expect(
      resolveAiTaskSelection({
        /** 中文：模拟只存在旧持久化 Provider 字段的快照。 */
        aiAvailableProviders: ['ollama'],
        /** 中文：旧来源镜像不应再被执行选择层读取。 */
        aiProviderSource: {
          ollama: 'byok',
        },
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      } as unknown as Parameters<typeof resolveAiTaskSelectionWithRegistry>[0])
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('allows an anonymous local Ollama selection when its local source is configured', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['ollama'],
        providerSourceByDomain: {
          ai: {
            ollama: 'byok',
          },
        },
        selectedModelByDomain: {
          ai: {
            ollama: 'llama3',
          },
        },
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      },
      undefined,
      'ollama'
    );

    expect(selection.route.providerId).toBe('ollama');
    expect(selection.route.source).toBe('byok');
  });

  it('uses the formal AI selection instead of legacy provider fields', async () => {
    const bindingId = 'ai:ollama:llm:byok:default:llama3';
    const selection = await resolveAiTaskSelection({
      aiAvailableProviders: ['openai', 'ollama'],
      providerSourceByDomain: {
        ai: {
          openai: 'byok',
          /** 中文：故意让旧镜像与正式 Binding 冲突，执行路由必须忽略它。 */
          ollama: 'server',
        },
      },
      selectedModelByDomain: {
        ai: {
          openai: 'gpt-4o-mini',
          /** 中文：旧模型偏好故意过期，不能覆盖正式 Binding 的模型。 */
          ollama: 'legacy-model',
        },
      },
      providerConfigs: {
        openai: {
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: 'legacy-model',
        },
      },
      capabilityBindingsById: {
        [bindingId]: {
          bindingId,
          domain: 'ai',
          providerId: 'ollama',
          serviceId: 'llm',
          source: 'byok',
          secretsProfileId: 'default',
          credentialId: 'default',
          modelId: 'llama3',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId,
          modelId: 'llama3',
        },
      },
    });

    expect(selection.route.providerId).toBe('ollama');
    expect(selection.route.source).toBe('byok');
    expect(selection.route.requestModel).toBe('llama3');
  });

  it('resolves selection when available providers are temporarily empty for selected server-managed provider', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: [],
        aiServerManagedProviders: ['aliyun-mock'],
        providerSourceByDomain: {
          ai: {
            'aliyun-mock': 'server',
          },
        },
        providerConfigs: {
          'aliyun-mock': {
            baseUrl: 'http://localhost:8788',
            model: 'qwen-turbo',
          },
        },
      },
      undefined,
      'aliyun-mock'
    );

    expect(selection.route.providerId).toBe('aliyun-mock');
    expect(selection.route.source).toBe('server');
  });

  it('does not fall back to env provider when selected provider is marked invalid', async () => {
    const invalidBinding = createCapabilityBinding({
      /** 中文：测试正式路由验证失败时不猜测或回退到其他模型。 */
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'ollama-key-a',
      modelId: 'llama3',
      validation: 'invalid',
      validationReason: 'catalog_empty',
    });
    await expect(
      resolveAiTaskSelection({
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: invalidBinding.bindingId,
            modelId: 'llama3',
          },
        },
        capabilityBindingsById: {
          [invalidBinding.bindingId]: invalidBinding,
        },
        aiAvailableProviders: ['openai', 'ollama'],
        providerConfigs: {
          openai: {
            baseUrl: 'https://api.openai.com/v1',
            model: 'gpt-4o-mini',
          },
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('does not let BYOK health block the selected Server Binding for the same Provider', async () => {
    const serverBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });

    const selection = await resolveAiTaskSelection({
      /** 中文：正式选择冻结了阿里云 Server 来源与模型。 */
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: serverBinding.bindingId,
          modelId: 'qwen-plus',
        },
      },
      capabilityBindingsById: {
        [serverBinding.bindingId]: serverBinding,
      },
      /** 中文：旧来源镜像故意保留 BYOK，不能覆盖正式 Server Binding。 */
      providerSourceByDomain: { ai: { aliyun: 'byok' } },
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      serverManagedProvidersByDomain: { ai: ['aliyun'] },
      providerHealthByDomain: {
        ai: {
          aliyun: {
            status: 'invalid',
            code: 'validation_required',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
      providerConfigs: {
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          model: 'qwen-plus',
        },
      },
    });

    expect(selection.route.providerId).toBe('aliyun');
    expect(selection.route.source).toBe('server');
    expect(selection.route.requestModel).toBe('qwen-plus');
  });

  it('无任何有效 Provider 时即使选中项已失效也保留统一空候选原因', async () => {
    await expect(
      resolveAiTaskSelection({
        /** 中文：能力探针确认当前没有任何可执行的 LLM Provider。 */
        aiAvailableProviders: [],
        providerHealthByDomain: {
          ai: {
            ollama: {
              status: 'invalid',
              code: 'catalog_empty',
              source: 'byok',
              canRevalidate: true,
              canDelete: true,
            },
          },
        },
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
    });
  });

  it('throws provider_not_configured when selected provider is cleared after delete', async () => {
    await expect(
      resolveAiTaskSelection({
        aiAvailableProviders: ['openai'],
        providerConfigs: {
          openai: {
            baseUrl: 'https://api.openai.com/v1',
            model: 'gpt-4o-mini',
          },
        },
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('uses the task Binding model frozen with the selected provider and BYOK credential', async () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
      modelId: 'gpt-4.1',
      validation: 'valid',
    });
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['openai'],
        capabilityBindingsById: {
          [baseBinding.bindingId]: baseBinding,
          [taskBinding.bindingId]: taskBinding,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: baseBinding.bindingId,
            modelId: 'gpt-4o-mini',
          },
        },
        capabilitySelectionByTask: {
          'interview-context-resume': {
            domain: 'ai',
            bindingId: taskBinding.bindingId,
            modelId: 'gpt-4.1',
          },
        },
      } as never,
      { taskType: 'interview-context-resume' }
    );

    expect(selection.route.providerId).toBe('openai');
    expect(selection.route.source).toBe('byok');
    expect(selection.route.requestModel).toBe('gpt-4.1');
  });

  it('routes job extraction through its independently selected task Binding', async () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
      modelId: 'llama3.1',
      validation: 'valid',
    });
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
      modelId: 'qwen2.5',
      validation: 'valid',
    });
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['ollama'],
        capabilityBindingsById: {
          [baseBinding.bindingId]: baseBinding,
          [taskBinding.bindingId]: taskBinding,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: baseBinding.bindingId,
            modelId: 'llama3.1',
          },
        },
        capabilitySelectionByTask: {
          'interview-context-job': {
            domain: 'ai',
            bindingId: taskBinding.bindingId,
            modelId: 'qwen2.5',
          },
        },
        capabilityModelCatalogs: {
          ai: {
            ollama: {
              byok: ['llama3.1', 'qwen2.5'],
            },
          },
        },
      } as never,
      {
        taskType: 'interview-context-job',
      }
    );

    expect(selection.route.providerId).toBe('ollama');
    expect(selection.route.source).toBe('byok');
    expect(selection.route.requestModel).toBe('qwen2.5');
  });

  it('should use aliyun-mock provider when selected with server source', async () => {
    // Regression test: verify mock provider selection flows correctly to request layer
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun-mock'],
        providerSourceByDomain: {
          ai: {
            'aliyun-mock': 'server',
          },
        },
        providerConfigs: {
          'aliyun-mock': {
            baseUrl: 'http://localhost:8788',
            model: 'qwen-turbo',
          },
        },
      },
      undefined,
      'aliyun-mock'
    );

    expect(selection.route.providerId).toBe('aliyun-mock');
    expect(selection.route.source).toBe('server');
  });

  it('returns stable execution-route metadata from the selection boundary', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['ollama'],
        providerSourceByDomain: {
          ai: {
            ollama: 'byok',
          },
        },
        selectedModelByDomain: {
          ai: {
            ollama: 'llama3',
          },
        },
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      },
      undefined,
      'ollama'
    );

    expect(selection.route).toMatchObject({
      /** 中文：文本任务统一属于 ai 能力域。 */
      domain: 'ai',
      /** 中文：没有发生来源校正时，降级原因为空。 */
      fallbackReason: null,
      /** 中文：选择身份还区分本次绑定的 BYOK 档案和具体凭据。 */
      selectionKey: 'ai:ollama:byok:llama3:default/default',
    });
    /** 中文：冻结路由只保留一个来源真相字段，不再暴露重复镜像。 */
    expect(selection.route).not.toHaveProperty('providerSourceRequested');
    expect(selection.route).not.toHaveProperty('providerSourceEffective');
    expect(selection.route).not.toHaveProperty('useServerControlPlane');
  });

  it('returns a runtime-frozen LLM execution route from the selection boundary', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['ollama'],
        providerSourceByDomain: {
          ai: {
            ollama: 'byok',
          },
        },
        selectedModelByDomain: {
          ai: {
            ollama: 'llama3',
          },
        },
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      },
      undefined,
      'ollama'
    );

    expect(Object.isFrozen(selection)).toBe(true);
    /** 中文：Route 内的 Provider 配置不能在异步执行期间被改写。 */
    expect(Object.isFrozen(selection.route.runtimeProviderConfig)).toBe(true);
    /** 中文：候选 Provider 列表属于本次选择快照，不能引用可变设置数组。 */
    expect(Object.isFrozen(selection.availableProviders)).toBe(true);
  });

  it('冻结候选列表副本但不冻结设置快照中的原数组', async () => {
    const availableProviders = ['ollama'];
    const selection = await resolveAiTaskSelection(
      {
        /** 中文：提供可用 Provider 原数组，验证选择快照与设置对象隔离。 */
        aiAvailableProviders: availableProviders,
        providerSourceByDomain: { ai: { ollama: 'byok' } },
        selectedModelByDomain: { ai: { ollama: 'llama3' } },
        providerConfigs: {
          ollama: { baseUrl: 'http://localhost:11434', model: 'llama3' },
        },
      },
      undefined,
      'ollama'
    );

    expect(selection.availableProviders).toEqual(['ollama']);
    expect(selection.availableProviders).not.toBe(availableProviders);
    expect(Object.isFrozen(selection.availableProviders)).toBe(true);
    expect(Object.isFrozen(availableProviders)).toBe(false);
  });

  it('将执行所需的 Provider 能力放在独立 binding 中，不暴露 Registry 条目', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['ollama'],
        providerSourceByDomain: {
          ai: {
            ollama: 'byok',
          },
        },
        selectedModelByDomain: {
          ai: {
            ollama: 'llama3',
          },
        },
        providerConfigs: {
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
      },
      undefined,
      'ollama'
    );

    expect(selection).toHaveProperty('binding.createRuntimeProvider');
    expect(selection).toHaveProperty('binding.streamFallbackPolicy');
    expect(selection).toHaveProperty('binding.mapProviderError');
    expect(selection).toHaveProperty('binding.resolveRequestTarget');
    expect(selection).not.toHaveProperty('binding.providerRegistryItem');
    expect(selection).not.toHaveProperty('providerRegistryItem');
    expect(selection.route).toMatchObject({
      domain: 'ai',
      providerId: 'ollama',
      source: 'byok',
      model: 'llama3',
    });
    expect(selection.route).not.toHaveProperty('providerRegistryItem');
    expect(Object.isFrozen(selection.route)).toBe(true);
    expect(Object.isFrozen(selection.binding)).toBe(true);
  });

  it('preserves explicit BYOK for a server-managed provider that supports BYOK', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun'],
        aiServerManagedProviders: ['aliyun'],
        providerSourceByDomain: {
          ai: {
            aliyun: 'byok',
          },
        },
        selectedModelByDomain: {
          ai: {
            aliyun: 'qwen-plus',
          },
        },
        providerConfigs: {
          aliyun: {
            /** 中文：旧设置仍可能保存 OpenAI 兼容路径，冻结前统一归一为 DashScope Native。 */
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            model: 'qwen-plus',
          },
        },
      },
      undefined,
      'aliyun'
    );

    expect(selection.route.source).toBe('byok');
    expect(selection.route.runtimeProviderConfig.baseUrl).toBe(
      'https://dashscope.aliyuncs.com/api/v1'
    );
  });

  it('只把冻结来源的模型能力交给 Route 和运行时 Provider', async () => {
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun'],
        aiServerManagedProviders: ['aliyun'],
        providerSourceByDomain: { ai: { aliyun: 'server' } },
        selectedModelByDomain: { ai: { aliyun: 'shared-model' } },
        providerConfigs: {
          aliyun: {
            baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
            model: 'shared-model',
          },
        },
        aiModelCapabilitiesBySource: {
          aliyun: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'default',
              })]: {
                'shared-model': {
                  reasoning: { supported: false },
                },
              },
            },
            server: {
              'shared-model': {
                reasoning: { supported: true, defaultEnabled: true },
              },
            },
          },
        },
      },
      undefined,
      'aliyun'
    );

    expect(
      selection.route.reasoningConfig.modelCapabilities?.aliyun?.[
        'shared-model'
      ]
    ).toEqual({
      reasoning: { supported: true, defaultEnabled: true },
    });
    expect(selection.route.runtimeProviderConfig.modelCapabilities).toEqual({
      'shared-model': {
        reasoning: { supported: true, defaultEnabled: true },
      },
    });
  });

  it('只把冻结 BYOK 凭据对应的模型能力交给 Route 和运行时 Provider', async () => {
    /** 中文：同一 Provider 下两份 BYOK 凭据分别声明不同的 reasoning 能力。 */
    const credentialA = {
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
    };
    /** 中文：本次正式 Binding 选中的凭据 B 支持 reasoning。 */
    const credentialB = {
      secretsProfileId: 'profile-b',
      credentialId: 'credential-b',
    };
    const bindingA = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      ...credentialA,
      modelId: 'shared-model',
      validation: 'valid',
    });
    const bindingB = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      ...credentialB,
      modelId: 'shared-model',
      validation: 'valid',
    });
    /** 中文：请求应采用凭据 B 的能力，而不能借用凭据 A 或 Server 的快照。 */
    const credentialBCapabilities = {
      'shared-model': {
        reasoning: { supported: true, defaultEnabled: true },
      },
    };

    const selection = await resolveAiTaskSelection({
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: bindingB.bindingId,
          modelId: 'shared-model',
        },
      },
      capabilityBindingsById: {
        [bindingA.bindingId]: bindingA,
        [bindingB.bindingId]: bindingB,
      },
      aiAvailableProviders: ['aliyun'],
      providerConfigs: {
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
          model: 'shared-model',
        },
      },
      aiModelCapabilitiesBySource: {
        aliyun: {
          byok: {
            [createCapabilityCredentialKey(credentialA)]: {
              'shared-model': {
                reasoning: { supported: false },
              },
            },
            [createCapabilityCredentialKey(credentialB)]:
              credentialBCapabilities,
          },
          server: {
            'shared-model': {
              reasoning: { supported: false, defaultEnabled: false },
            },
          },
        },
      },
    });

    expect(selection.route.reasoningConfig.modelCapabilities?.aliyun).toEqual(
      credentialBCapabilities
    );
    expect(selection.route.runtimeProviderConfig.modelCapabilities).toEqual(
      credentialBCapabilities
    );
    expect(
      resolveRequestReasoning({
        reasoningConfig: selection.route.reasoningConfig,
        providerId: 'aliyun',
        model: 'shared-model',
      })
    ).toEqual({ enabled: true });
    expect(invokeMock).toHaveBeenCalledWith(
      'byok-secrets:resolve-ai-runtime-credential',
      'aliyun',
      'credential-b',
      'https://dashscope.aliyuncs.com/api/v1',
      'profile-b'
    );
  });

  it('任务级 Binding 覆盖领域 Binding 时，推理参数跟随任务凭据', async () => {
    /** 中文：AI 域默认使用凭据 A；本任务单独绑定到凭据 B。 */
    const domainBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'qwen3.6-flash',
      validation: 'valid',
    });
    /** 中文：简历提取任务冻结到另一份凭据，但使用同一模型验证凭据隔离。 */
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-b',
      credentialId: 'credential-b',
      modelId: 'qwen3.6-flash',
      validation: 'valid',
    });
    /** 中文：只有凭据 B 的模型能力声明支持 reasoning。 */
    const taskCredentialCapabilities = {
      'qwen3.6-flash': {
        reasoning: { supported: true, defaultEnabled: true },
      },
    };

    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun'],
        capabilityBindingsById: {
          [domainBinding.bindingId]: domainBinding,
          [taskBinding.bindingId]: taskBinding,
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: domainBinding.bindingId,
            modelId: 'qwen3.6-flash',
          },
        },
        capabilitySelectionByTask: {
          'interview-context-resume': {
            domain: 'ai',
            bindingId: taskBinding.bindingId,
            modelId: 'qwen3.6-flash',
          },
        },
        providerConfigs: {
          aliyun: {
            baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
            model: 'qwen3.6-flash',
          },
        },
        aiModelCapabilitiesBySource: {
          aliyun: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'profile-a',
                credentialId: 'credential-a',
              })]: {
                'qwen3.6-flash': {
                  reasoning: { supported: false },
                },
              },
              [createCapabilityCredentialKey({
                secretsProfileId: 'profile-b',
                credentialId: 'credential-b',
              })]: taskCredentialCapabilities,
            },
          },
        },
      } as never,
      { taskType: 'interview-context-resume' }
    );

    expect(selection.route.credentialId).toBe('credential-b');
    expect(selection.route.reasoningConfig.modelCapabilities?.aliyun).toEqual(
      taskCredentialCapabilities
    );
    expect(invokeMock).toHaveBeenCalledWith(
      'byok-secrets:resolve-ai-runtime-credential',
      'aliyun',
      'credential-b',
      'https://dashscope.aliyuncs.com/api/v1',
      'profile-b'
    );

    const reasoning = resolveRequestReasoning({
      reasoningConfig: selection.route.reasoningConfig,
      providerId: 'aliyun',
      model: selection.route.requestModel,
    });
    const providerRequest = await buildDashScopeRequest(
      [{ role: 'user', content: '提取简历中的工作经历' }],
      selection.route.requestModel,
      reasoning ? { reasoning } : undefined,
      selection.route.reasoningConfig.modelCapabilities?.aliyun
    );

    expect(providerRequest.parameters).toMatchObject({
      enable_thinking: true,
    });
  });

  it('uses providerSourceByDomain.ai over aiProviderSource when aiProviderSource is not set (fixes source drift)', async () => {
    // Simulates the real-world scenario where:
    // - providerSourceByDomain.ai is the source preference frozen by the selected Binding
    // - the formal Binding is the only source of the active request route
    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun-mock'],
        aiServerManagedProviders: ['aliyun-mock'],
        providerSourceByDomain: {
          ai: {
            'aliyun-mock': 'server',
          },
        },
        providerConfigs: {
          'aliyun-mock': {
            baseUrl: 'http://localhost:8788',
            model: 'qwen-flash-mock',
          },
        },
      },
      undefined,
      'aliyun-mock'
    );

    expect(selection.route.providerId).toBe('aliyun-mock');
    expect(selection.route.source).toBe('server');
  });

  it('不会在请求选择阶段把设置层显式的 Server 路由静默改成 BYOK', async () => {
    /** 中文：模拟设置同步尚未清理的无效 Server 来源；请求选择不能替用户改成 BYOK。 */
    const snapshot = {
      aiAvailableProviders: ['openai'],
      providerSourceByDomain: {
        ai: {
          /** 中文：本次测试故意声明 OpenAI 使用 Server 来源。 */
          openai: 'server',
        },
      },
      providerConfigs: {
        openai: {
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
      },
    };

    await expect(resolveAiTaskSelection(snapshot)).rejects.toMatchObject({
      /** 中文：无效 Route 应显式失败，不能返回一条被改源后的可执行 Route。 */
      code: 'provider_not_configured',
    });
  });

  it('should throw provider_not_configured when aliyun-mock is selected but not in available providers', async () => {
    // Regression test: selected provider must be in available providers
    await expect(
      resolveAiTaskSelection(
        {
          aiAvailableProviders: [], // empty available list
          providerSourceByDomain: {
            ai: {
              'aliyun-mock': 'server',
            },
          },
          providerConfigs: {
            'aliyun-mock': {
              baseUrl: 'http://localhost:8788',
              model: 'qwen-turbo',
            },
          },
        },
        undefined,
        'aliyun-mock'
      )
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
    });
  });

  it('keeps explicit server selected model and logs fallback metadata', async () => {
    const infoSpy = vi
      .spyOn(preloadLogger, 'info')
      .mockImplementation(() => undefined);

    const selection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun'],
        providerSourceByDomain: {
          ai: {
            aliyun: 'server',
          },
        },
        selectedModelByDomain: {
          ai: {
            aliyun: 'qwen-vl-max',
          },
        },
        providerConfigs: {
          aliyun: {
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            model: '',
          },
        },
      },
      undefined,
      'aliyun'
    );

    expect(selection.route.requestModel).toBe('qwen-vl-max');
    expect(infoSpy).toHaveBeenCalledWith(
      '[ai.pipeline.phase]',
      expect.objectContaining({
        phase: 'selection_resolved',
        providerId: 'aliyun',
        selectedModel: 'qwen-vl-max',
        resolvedModel: 'qwen-vl-max',
        fallbackReason: null,
      })
    );
  });

  it('拒绝执行层把 server-only Provider 的 BYOK 路由改成 Server', async () => {
    /** 中文：设置边界给出无效 BYOK 来源时，请求选择只能显式失败。 */
    await expect(
      resolveAiTaskSelection(
        {
          aiAvailableProviders: ['aliyun-mock'],
          aiServerManagedProviders: ['aliyun-mock'],
          serverManagedProvidersByDomain: {
            ai: ['aliyun-mock'],
          },
          providerSourceByDomain: {
            ai: {
              // 中文：读取边界已经把旧来源转换到领域来源。
              openai: 'byok',
              aliyun: 'byok',
              /** 中文：读取边界已把旧来源转换到领域来源。 */
              'aliyun-mock': 'byok',
            },
          },
          providerConfigs: {
            'aliyun-mock': {
              baseUrl: 'http://localhost:8788',
              model: 'qwen-flash-mock',
            },
          },
        },
        undefined,
        'aliyun-mock'
      )
    ).rejects.toMatchObject({
      /** 中文：无效来源不能生成会进入计费控制面的伪 Route。 */
      code: 'provider_not_configured',
    });
  });
});
