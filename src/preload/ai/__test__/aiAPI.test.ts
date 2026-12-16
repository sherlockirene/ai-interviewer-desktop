// Unit tests for the preload AI API core behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import type { AiProviderRequest } from 'lib/ai/types';
import { estimateTextTokens } from 'lib/ai/estimateTextTokens';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import {
  createAiAPI,
  createAiAPIWithRuntimeProvider,
} from './aiApiTestHarness';
import {
  createEgressAwareFetch,
  createAuthenticatedStore,
  createTransportTestProvider,
  createTestAiBinding,
  withTestAiBinding,
} from './aiAPI.fixtures';

let invokeMock: ReturnType<typeof vi.fn>;

const legacyWaitApiName = ['executeAiTask', 'AndWait'].join('');
const legacyStreamApiName = ['startAiTask', 'Stream'].join('');

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const mockSettings = (
  state: Record<string, unknown>,
  binding?: ReturnType<typeof createTestAiBinding>
) => {
  const snapshot = binding ? withTestAiBinding(state, binding) : state;
  const serialized = JSON.stringify({ state: snapshot, version: 1 });
  const legacyApiKeyFieldByProvider: Record<string, string> = {
    openai: 'openAiApiKey',
    claude: 'claudeApiKey',
    ollama: 'ollamaApiKey',
    aliyun: 'aliyunApiKey',
    volcengine: 'volcengineApiKey',
  };
  invokeMock.mockImplementation(async (channel: string, ...args: unknown[]) => {
    if (channel === SETTINGS_IPC_CHANNELS.getItem) {
      return serialized;
    }
    if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
      const providerId = String(args[0] ?? '');
      const fallbackBaseUrl = String(args[2] ?? '');
      const providerConfigs = snapshot.providerConfigs;
      const providerConfig =
        providerConfigs && typeof providerConfigs === 'object'
          ? (providerConfigs as Record<string, { apiKey?: string }>)[providerId]
          : undefined;
      const legacyField = legacyApiKeyFieldByProvider[providerId];
      const value =
        providerConfig?.apiKey ??
        (legacyField ? String(snapshot[legacyField] ?? '') : '');
      return fallbackBaseUrl
        ? { apiKey: value ?? '', baseUrl: fallbackBaseUrl }
        : undefined;
    }
    return undefined;
  });
};

/** 中文：构造测试用的完整 Embedding 路由，模拟设置层冻结后的请求输入。 */
const createEmbeddingRoute = (): EmbeddingCapabilityRoute =>
  Object.freeze({
    /** 中文：本次请求所属的 Embedding 能力域。 */
    domain: 'embedding',
    /** 中文：本次请求使用的 Provider 标识。 */
    providerId: 'aliyun',
    /** 中文：本次请求使用 BYOK 直连来源。 */
    source: 'byok',
    /** 中文：本次请求固定到测试中的 BYOK 凭据档案。 */
    secretsProfileId: 'default',
    /** 中文：本次请求固定到测试中的 BYOK 安全凭据 ID。 */
    credentialId: 'default',
    /** 中文：本次请求使用的 Embedding 模型。 */
    model: 'text-embedding-v4',
    /** 中文：本次请求使用的 Provider 基础地址。 */
    baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
    /** 中文：本次选择的稳定关联键。 */
    selectionKey: 'embedding:aliyun:byok:text-embedding-v4',
    /** 中文：设置层没有对本次路由做自动修正。 */
    fallbackReason: null,
  });

describe('createAiAPI - Core', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('exposes runtime and validation methods from the composed API surface', () => {
    invokeMock = vi.fn();

    const api = createAiAPI();

    expect('generateAnswer' in api).toBe(false);
    expect(api.executeAiTask).toBeTypeOf('function');
    expect(api.streamAiTask).toBeTypeOf('function');
    expect(api.streamAiTask).toBeTypeOf('function');
    expect(api.cancelAiTask).toBeTypeOf('function');
    expect(api.generateEmbedding).toBeTypeOf('function');
    expect(api.generateEmbeddings).toBeTypeOf('function');
    expect(api.getUsageSettlementState).toBeTypeOf('function');
    expect(api.onUsageSettlementStateChange).toBeTypeOf('function');
    expect(api.getEgressReportState).toBeTypeOf('function');
    expect(api.onEgressReportStateChange).toBeTypeOf('function');
    expect(api.validateProvider).toBeTypeOf('function');
    expect(api.listProviderModels).toBeTypeOf('function');
    expect(api.validateProviderModel).toBeTypeOf('function');
    expect(api.writeAiTaskDebugFile).toBeTypeOf('function');
  });

  it('exposes semantic wait, stream and cancel names for the unified text task API', () => {
    invokeMock = vi.fn();

    const api = createAiAPI();

    expect(api.executeAiTask).toBeTypeOf('function');
    expect(api.streamAiTask).toBeTypeOf('function');
    expect(api.cancelAiTask).toBeTypeOf('function');
    expect(legacyWaitApiName in api).toBe(false);
    expect(legacyStreamApiName in api).toBe(false);
    expect('cancelGenerateAnswer' in api).toBe(false);
  });

  it('writes generic AI task debug records through the shared debug channel', async () => {
    invokeMock = vi.fn().mockResolvedValue(undefined);
    const api = createAiAPI();
    const payload = {
      requestContext: { taskType: 'review-plan-generation' },
      timestamp: '2026-08-26T00:00:00.000Z',
      rawInput: '计划输入',
    };

    await api.writeAiTaskDebugFile(payload);

    expect(invokeMock).toHaveBeenCalledWith(
      'ai:writeDebugFile',
      expect.stringMatching(/^ai-task-debug-.*\.json$/),
      payload
    );
  });

  it('returns raw provider result for extraction-style payloads without structured answer validation', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: '',
          keyPoints: [],
          explanation: '',
        },
        rawText: JSON.stringify({
          resume: {
            extractedInfo: { name: '张三' },
            generatedTitle: '候选人简历',
            compactSummary: '张三，擅长 C++',
            contextPrompt: '候选人：张三',
          },
          job: {
            extractedInfo: { title: '工业软件工程师' },
            generatedTitle: '工业软件工程师@某公司',
            compactSummary: '工业软件岗位',
            contextPrompt: '岗位：工业软件工程师',
          },
        }),
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: '',
          keyPoints: [],
          explanation: '',
        },
        rawText: JSON.stringify({
          resume: {
            extractedInfo: { name: '张三' },
            generatedTitle: '候选人简历',
            compactSummary: '张三，擅长 C++',
            contextPrompt: '候选人：张三',
          },
          job: {
            extractedInfo: { title: '工业软件工程师' },
            generatedTitle: '工业软件工程师@某公司',
            compactSummary: '工业软件岗位',
            contextPrompt: '岗位：工业软件工程师',
          },
        }),
      })),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );

    await expect(
      api.executeAiTask?.({ question: '提取简历和岗位信息' })
    ).resolves.toMatchObject({
      rawText: expect.stringContaining('"resume"'),
    });
  });

  it('generates embeddings through preload runtime API', async () => {
    invokeMock = vi.fn(async (channel: string) =>
      channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential
        ? { apiKey: 'byok-key', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' }
        : undefined
    );
    const fetchMock = vi.fn(async (url: unknown) => {
      if (
        url ===
        'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding'
      ) {
        return new Response(
          JSON.stringify({
            output: {
              embeddings: [{ embedding: [0.12, 0.34], text_index: 0 }],
            },
            usage: { prompt_tokens: 7, total_tokens: 7 },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('unexpected', { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.generateEmbedding({
      route: createEmbeddingRoute(),
      text: 'hello embedding',
    });

    expect(result.embedding).toEqual([0.12, 0.34]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer byok-key',
        }),
      })
    );
  });

  it('通过 preload 公共 API 一次完成批量 Embedding 请求', async () => {
    invokeMock = vi.fn(async (channel: string) =>
      channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential
        ? { apiKey: 'byok-key', baseUrl: 'https://dashscope.aliyuncs.com/api/v1' }
        : undefined
    );
    const fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => {
      expect(url).toBe(
        'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding'
      );
      const requestBody = JSON.parse(String(init?.body)) as {
        /** 中文：Provider 批量协议接收的输入文本数组。 */
        input?: unknown;
        parameters?: unknown;
      };
      expect(requestBody.input).toEqual({ texts: ['one', 'two'] });
      expect(requestBody.parameters).toEqual({ output_type: 'dense' });
      return new Response(
        JSON.stringify({
          output: {
            embeddings: [
              { embedding: [0.12, 0.34], text_index: 0 },
              { embedding: [0.56, 0.78], text_index: 1 },
            ],
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const result = await api.generateEmbeddings({
      route: createEmbeddingRoute(),
      /** 中文：业务批量输入，结果顺序必须与此数组一致。 */
      text: ['one', 'two'],
    });

    expect(result.embeddings).toEqual([
      [0.12, 0.34],
      [0.56, 0.78],
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports usage settlement state from the outbox snapshot', async () => {
    invokeMock = vi.fn();

    const api = createAiAPI();
    const result = await api.getUsageSettlementState();

    expect(result).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });
  });

  it('subscribes to usage settlement state changes from the outbox', async () => {
    invokeMock = vi.fn();
    const listener = vi.fn();
    const api = createAiAPI();

    const unsubscribe = api.onUsageSettlementStateChange(listener);

    expect(listener).toHaveBeenCalledWith({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });
    unsubscribe();
  });

  it('reports egress report state from the outbox snapshot', async () => {
    invokeMock = vi.fn();

    const api = createAiAPI();
    const result = await api.getEgressReportState();

    expect(result).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });
  });

  it('subscribes to egress report state changes from the outbox', async () => {
    invokeMock = vi.fn();
    const listener = vi.fn();
    const api = createAiAPI();

    const unsubscribe = api.onEgressReportStateChange(listener);

    expect(listener).toHaveBeenCalledWith({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });
    unsubscribe();
  });

  it('generates answers with the selected available provider', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown, _options?: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-1',
            traceId: 'trace-1',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          id: 'chatcmpl-1',
          model: 'gpt-4o-mini',
          choices: [
            {
              message: {
                content:
                  '{"summary":"Hi","keyPoints":["A"],"explanation":"Greeting"}',
              },
            },
          ],
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    const result = await api.executeAiTask('Question?');

    expect(result.rawText).toContain('"summary":"Hi"');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('builds the final prompt from structured question input with context', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
    };
    const providerSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      providerSpy
    );
    await api.executeAiTask({
      question: 'Question?',
      context: 'Memory context.',
    });

    expect(providerSpy).toHaveBeenCalled();
    const providerRequest =
      (provider.generateAnswerStream.mock.calls[0]?.[0] ??
        provider.generateAnswer.mock.calls[0]?.[0]) as
        | AiProviderRequest
        | undefined;
    expect(providerRequest?.prompt).toContain('Context:\nMemory context.');
    expect(providerRequest?.prompt).toContain('Question?');
  });

  it('cancels only the matching scoped request when scopeKey is provided', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const abortCard1 = vi.fn();
    const abortCard2 = vi.fn();
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );
    const requestState = (
      api as unknown as {
        __dangerousRequestState?: {
          requestsByScope?: Record<
            string,
            {
              controller: AbortController;
              requestContext: { cancelReason?: string } | null;
            }
          >;
        };
      }
    ).__dangerousRequestState;

    if (requestState?.requestsByScope) {
      requestState.requestsByScope['interview-answer:card:card-1'] = {
        controller: { abort: abortCard1 } as unknown as AbortController,
        requestContext: {},
      };
      requestState.requestsByScope['interview-answer:card:card-2'] = {
        controller: { abort: abortCard2 } as unknown as AbortController,
        requestContext: {},
      };
    }

    api.cancelAiTask?.('user_interrupt', {
      scopeKey: 'interview-answer:card:card-2',
    });

    expect(abortCard1).not.toHaveBeenCalled();
    expect(abortCard2).toHaveBeenCalledOnce();
  });

  it('publishes token telemetry state for completed requests', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
        usage: {
          unit: 'token',
          quantity: 20,
          inputQuantity: 8,
          outputQuantity: 12,
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
        usage: {
          unit: 'token',
          quantity: 20,
          inputQuantity: 8,
          outputQuantity: 12,
        },
      })),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );
    const listener = vi.fn();
    const unsubscribe = api.onTokenTelemetryStateChange?.(listener);
    await api.executeAiTask('Question?');

    const snapshot = await api.getTokenTelemetryState?.();
    expect(snapshot).toMatchObject({
      estimatedInputTokens: expect.any(Number),
      estimatedOutputTokens: expect.any(Number),
      actualInputTokens: 8,
      actualOutputTokens: 12,
      source: 'provider_usage',
    });
    expect(listener).toHaveBeenCalled();
    unsubscribe?.();
  });

  it('publishes live output token telemetry during stream before final usage', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
      generateAnswerStream: vi.fn(
        async (
          _request: AiProviderRequest,
          onDelta: (delta: import('lib/ai/types').AiAnswerDelta) => void
        ) => {
          onDelta({
            summary: 'partial response',
          });
          onDelta({
            summary: 'partial response',
            keyPoints: ['point-1'],
          });
          return {
            answer: {
              summary: 'Hi',
              keyPoints: ['A'],
              explanation: 'Greeting',
            },
            usage: {
              unit: 'token',
              quantity: 30,
              inputQuantity: 10,
              outputQuantity: 20,
            },
          };
        }
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );
    const telemetrySnapshots: Array<import('lib/ai/types').AiTokenTelemetrySnapshot> =
      [];
    const unsubscribe = api.onTokenTelemetryStateChange?.(snapshot => {
      telemetrySnapshots.push(snapshot);
    });

    await new Promise<void>((resolve, reject) => {
      api.streamAiTask('Question?', event => {
        if (event.type === 'done') {
          resolve();
        } else if (event.type === 'error') {
          reject(new Error(event.error.message ?? event.error.code));
        }
      });
    });

    expect(telemetrySnapshots.length).toBeGreaterThan(0);
    expect(telemetrySnapshots.some(snapshot => !!snapshot)).toBe(true);
    // 流式 Provider 返回原生 usage 后，终态投影应保留 provider_usage 来源。
    expect(telemetrySnapshots.at(-1)).toMatchObject({
      source: 'provider_usage',
    });
    expect(telemetrySnapshots.at(-1)?.estimatedInputTokens).toBeGreaterThan(0);
    expect(telemetrySnapshots.at(-1)?.estimatedOutputTokens).toBeGreaterThan(0);
    unsubscribe?.();
  });

  it('aggregates token telemetry for concurrent requests in different scopes', async () => {
    const serializedSettings = JSON.stringify({
        state: withTestAiBinding({
          aiProvider: 'openai',
          aiAvailableProviders: ['openai'],
          aiProviderSource: { openai: 'byok' },
          openAiApiKey: 'sk-test',
          openAiBaseUrl: 'https://api.openai.com/v1',
          openAiModel: 'gpt-4o-mini',
        }, createTestAiBinding('openai', 'gpt-4o-mini')),
        version: 1,
      });
    invokeMock = vi.fn(async (channel: string) => {
      if (channel === SETTINGS_IPC_CHANNELS.getItem) return serializedSettings;
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        return {
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
        };
      }
      return undefined;
    });
    const provider = {
      generateAnswer: vi.fn(
        async (request: AiProviderRequest) =>
          await new Promise(resolve => {
            const question = request.prompt ?? '';
            if (question.includes('问题 A')) {
              setTimeout(() => {
                resolve({
                  answer: {
                    summary: 'A',
                    keyPoints: ['A1'],
                    explanation: 'A2',
                  },
                  usage: {
                    unit: 'token',
                    quantity: 10,
                    inputQuantity: 4,
                    outputQuantity: 6,
                  },
                });
              }, 30);
              return;
            }
            setTimeout(() => {
              resolve({
                answer: {
                  summary: 'B',
                  keyPoints: ['B1'],
                  explanation: 'B2',
                },
                usage: {
                  unit: 'token',
                  quantity: 12,
                  inputQuantity: 5,
                  outputQuantity: 7,
                },
              });
            }, 30);
          })
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );

    const requestAPromise = api.executeAiTask({
      question: '问题 A',
      requestMeta: {
        scopeKey: 'answer:session-a:card-1',
      },
    });
    const requestBPromise = api.executeAiTask({
      question: '问题 B',
      requestMeta: {
        scopeKey: 'answer:session-a:card-2',
      },
    });

    await new Promise(resolve => setTimeout(resolve, 5));

    const snapshot = await api.getTokenTelemetryState?.();
    expect(snapshot).not.toBeNull();
    expect(snapshot?.estimatedInputTokens).toBeGreaterThan(0);
    expect(snapshot?.estimatedOutputTokens).toBeGreaterThan(0);
    expect(snapshot?.estimatedInputTokens).toBeGreaterThanOrEqual(
      estimateTextTokens('问题 A')
    );

    await Promise.all([requestAPromise, requestBPromise]);
  });

  it('returns group-scoped token telemetry snapshots when filtering by group id', async () => {
    const serializedSettings = JSON.stringify({
        state: withTestAiBinding({
          aiProvider: 'openai',
          aiAvailableProviders: ['openai'],
          aiProviderSource: { openai: 'byok' },
          openAiApiKey: 'sk-test',
          openAiBaseUrl: 'https://api.openai.com/v1',
          openAiModel: 'gpt-4o-mini',
        }, createTestAiBinding('openai', 'gpt-4o-mini')),
        version: 1,
      });
    invokeMock = vi.fn(async (channel: string) => {
      if (channel === SETTINGS_IPC_CHANNELS.getItem) return serializedSettings;
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        return {
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
        };
      }
      return undefined;
    });
    const provider = {
      generateAnswer: vi.fn(
        async (request: AiProviderRequest) =>
          await new Promise(resolve => {
            const prompt = request.prompt ?? '';
            if (prompt.includes('Question A')) {
              setTimeout(() => {
                resolve({
                  answer: {
                    summary: 'A',
                    keyPoints: ['a'],
                    explanation: 'a',
                  },
                  usage: {
                    unit: 'token',
                    quantity: 12,
                    inputQuantity: 5,
                    outputQuantity: 7,
                  },
                });
              }, 30);
              return;
            }
            setTimeout(() => {
              resolve({
                answer: {
                  summary: 'B',
                  keyPoints: ['b'],
                  explanation: 'b',
                },
                usage: {
                  unit: 'token',
                  quantity: 20,
                  inputQuantity: 8,
                  outputQuantity: 12,
                },
              });
            }, 1);
          })
      ),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'fallback',
          keyPoints: ['fallback'],
          explanation: 'fallback',
        },
      })),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );
    const firstRequest = api.executeAiTask({
      question: 'Question A?',
      requestMeta: {
        scopeKey: 'scope-a',
        groupId: 'group-a',
      },
    });
    await Promise.resolve();
    await api.executeAiTask({
      question: 'Question B?',
      requestMeta: {
        scopeKey: 'scope-b',
        groupId: 'group-b',
      },
    });
    await new Promise(resolve => setTimeout(resolve, 5));

    const groupSnapshot = await api.getTokenTelemetryState?.({
      groupId: 'group-a',
    });

    expect(groupSnapshot).toMatchObject({
      estimatedInputTokens: expect.any(Number),
      estimatedOutputTokens: expect.any(Number),
    });

    await firstRequest;
  });

  it('uses the currently selected provider model config for runtime requests', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai', 'ollama'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4.1-mini',
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.2',
    }, createTestAiBinding('openai', 'gpt-4.1-mini'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-model-current-1',
            traceId: 'trace-model-current-1',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          id: 'chatcmpl-1',
          model: 'gpt-4.1-mini',
          choices: [
            {
              message: {
                content:
                  '{"summary":"Hi","keyPoints":["A"],"explanation":"Greeting"}',
              },
            },
          ],
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = {
      generateAnswer: vi.fn(async () => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
      generateAnswerStream: vi.fn(async () => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
    };
    const providerSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      providerSpy,
      { authStore }
    );
    await api.executeAiTask('Question?');

    expect(providerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-4.1-mini',
      }),
      expect.any(Function)
    );
  });

  it('uses the interview-answer model from its frozen task Binding', async () => {
    invokeMock = vi.fn();
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'gpt-4.1',
      validation: 'valid',
    });
    mockSettings({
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
        'interview-answer': {
          domain: 'ai',
          bindingId: taskBinding.bindingId,
          modelId: 'gpt-4.1',
        },
      },
      providerConfigs: {
        openai: {
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
      },
    });
    const provider = {
      generateAnswer: vi.fn(async () => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
      generateAnswerStream: vi.fn(async () => ({
        answer: {
          summary: 'Hi',
          keyPoints: ['A'],
          explanation: 'Greeting',
        },
      })),
    };
    const providerSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider('openai', providerSpy);
    await api.executeAiTask({
      question: 'Question?',
      requestMeta: {
        taskType: 'interview-answer',
      },
    });

    expect(providerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-4.1',
      }),
      expect.any(Function)
    );
  });

  it('uses the extraction task model from its frozen task Binding', async () => {
    invokeMock = vi.fn();
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'gpt-4.1',
      validation: 'valid',
    });
    mockSettings({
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
        'interview-context-job': {
          domain: 'ai',
          bindingId: taskBinding.bindingId,
          modelId: 'gpt-4.1',
        },
      },
      providerConfigs: {
        openai: {
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
      },
    });
    const provider = {
      generateAnswer: vi.fn(async () => ({
        answer: {
          summary: '',
          keyPoints: [],
          explanation: '',
        },
        rawText:
          '{"extractedInfo":{"title":"高级前端"},"generatedTitle":"高级前端@某公司","compactSummary":"招聘高级前端","contextPrompt":"岗位：高级前端"}',
      })),
      generateAnswerStream: vi.fn(async () => ({
        answer: {
          summary: '',
          keyPoints: [],
          explanation: '',
        },
      })),
    };
    const providerSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider('openai', providerSpy);
    await api.executeAiTask({
      question: 'Job context',
      requestMeta: {
        taskType: 'interview-context-job',
      },
    });

    expect(providerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-4.1',
      }),
      expect.any(Function)
    );
  });

  it.each(SUPPORTED_AI_TASK_TYPES)(
    'routes %s through its frozen task Binding to the actual Provider call',
    async (
      /** 中文：本用例覆盖的任务类型，必须由请求元数据传入真实 API。 */
      taskType
    ) => {
      invokeMock = vi.fn();
      const taskModel = `task-model-${taskType}`;
      const taskProfileId = `profile-${taskType}`;
      const taskCredentialId = `credential-${taskType}`;
      const baseBinding = createCapabilityBinding({
        domain: 'ai',
        providerId: 'openai',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: 'base-profile',
        credentialId: 'base-credential',
        modelId: 'base-model',
        validation: 'valid',
      });
      const taskBinding = createCapabilityBinding({
        domain: 'ai',
        providerId: 'openai',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: taskProfileId,
        credentialId: taskCredentialId,
        modelId: taskModel,
        validation: 'valid',
      });
      mockSettings({
        aiAvailableProviders: ['openai'],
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
          [taskType]: {
            domain: 'ai',
            bindingId: taskBinding.bindingId,
            modelId: taskBinding.modelId,
          },
        },
        providerConfigs: {
          openai: {
            apiKey: `sk-${taskCredentialId}`,
            baseUrl: 'https://api.openai.com/v1',
            model: 'stale-settings-model',
          },
        },
      });

      const provider = {
        generateAnswer: vi.fn(async () => ({
          answer: {
            summary: `handled-${taskType}`,
            keyPoints: [],
            explanation: '',
          },
        })),
      };
      const providerFactory = vi.fn().mockReturnValue(
        createTransportTestProvider(provider) as never
      );
      const { api } = createAiAPIWithRuntimeProvider(
        'openai',
        providerFactory
      );

      const result = await api.executeAiTask({
        question: `Question for ${taskType}`,
        requestMeta: { taskType },
      });

      expect(providerFactory).toHaveBeenCalledOnce();
      expect(providerFactory).toHaveBeenCalledWith(
        expect.objectContaining({
          model: taskModel,
          apiKey: `sk-${taskCredentialId}`,
        }),
        expect.any(Function)
      );
      expect(invokeMock).toHaveBeenCalledWith(
        BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
        'openai',
        taskCredentialId,
        'https://api.openai.com/v1',
        taskProfileId
      );
      expect(provider.generateAnswer).toHaveBeenCalledOnce();
      expect(result.rawText).toContain(`handled-${taskType}`);
    }
  );

  it('does not derive the route from the removed active-provider projection', async () => {
    invokeMock = vi.fn();
    mockSettings({
      selectedProviderByDomain: { ai: 'ollama' },
      providerSourceByDomain: { ai: { ollama: 'byok' } },
      availableProvidersByDomain: { ai: ['ollama'] },
      providerConfigs: {
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.2',
        },
      },
    });
    const provider = {
      generateAnswer: vi.fn(async () => ({
        answer: { summary: 'unexpected', keyPoints: [], explanation: '' },
      })),
    };
    const providerSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider('ollama', providerSpy);

    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'ai_selection:provider_not_configured',
    });
    expect(providerSpy).not.toHaveBeenCalled();
  });

  it('uses domain-scoped byok selection for ollama without auth reserve', async () => {
    invokeMock = vi.fn();
    mockSettings({
      providerSourceByDomain: {
        ai: {
          ollama: 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
      },
      providerConfigs: {
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.2',
        },
      },
    }, createTestAiBinding('ollama', 'llama3.2'));
    const provider = {
      generateAnswer: vi.fn(async () => ({
        answer: {
          summary: 'Ollama',
          keyPoints: ['A'],
          explanation: 'Byok path',
        },
      })),
      generateAnswerStream: vi.fn(async () => ({
        answer: {
          summary: 'Ollama',
          keyPoints: ['A'],
          explanation: 'Byok path',
        },
      })),
    };
    const providerSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      providerSpy
    );
    const result = await api.executeAiTask('Question?');

    expect(JSON.parse(result.rawText).summary).toBe('Ollama');
    expect(providerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'llama3.2',
      }),
      expect.any(Function)
    );
  });

  it('respects the configured system prompt when building requests', async () => {
    invokeMock = vi.fn();
    const systemPrompt =
      'Serve as a confident interviewer focused on logistics.';
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
      systemPrompt,
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const captured: AiProviderRequest[] = [];
    const provider = {
      generateAnswer: vi.fn(async request => {
        captured.push(request);
        return {
          answer: {
            summary: 'Hi',
            keyPoints: ['A'],
            explanation: 'B',
          },
        };
      }),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never),
      { authStore: createAuthenticatedStore() }
    );
    await api.executeAiTask('Question?');

    expect(captured).toHaveLength(1);
    expect(captured[0].envelope?.userQuestion).toBe('Question?');
  });

  it('rejects generation when the provider is not available', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: [],
    });

    const api = createAiAPI();

    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'ai_selection:provider_not_configured',
    });
  });

  it('uses frozen BYOK OpenAI key instead of a stale settings key', async () => {
    invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
      if (channel === SETTINGS_IPC_CHANNELS.getItem) {
        return JSON.stringify({
          state: withTestAiBinding({
            aiProvider: 'openai',
            aiAvailableProviders: ['openai'],
            aiProviderSource: { openai: 'byok' },
            /** 中文：旧快照中的残留 Key 不得覆盖正式 Binding 的安全凭据。 */
            openAiApiKey: 'stale-settings-key',
            openAiBaseUrl: 'https://api.openai.com/v1',
            openAiModel: 'gpt-4o-mini',
          }, createTestAiBinding('openai', 'gpt-4o-mini')),
          version: 1,
        });
      }
      if (channel === BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId) {
        const [providerId, profileId] = args;
        if (providerId === 'openai' && profileId === 'profile-B') {
          return 'key-B';
        }
        return null;
      }
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        const [providerId, credentialId, fallbackBaseUrl, profileId] = args;
        if (
          providerId === 'openai' &&
          credentialId === 'default' &&
          profileId === 'default'
        ) {
          return {
            apiKey: 'sk-byok-openai',
            baseUrl: String(fallbackBaseUrl),
          };
        }
      }
      return undefined;
    });

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'BYOK OpenAI',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'BYOK OpenAI',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const createProviderSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      createProviderSpy
    );
    await expect(api.executeAiTask('Question?')).resolves.toMatchObject({
      rawText: expect.stringContaining('BYOK OpenAI'),
    });
    expect(createProviderSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'sk-byok-openai',
      }),
      expect.any(Function)
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'openai',
      'default',
      'https://api.openai.com/v1',
      'default'
    );
    expect(invokeMock).not.toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId,
      expect.anything(),
      expect.anything()
    );
  });

  it('uses BYOK claude key when local claudeApiKey is empty', async () => {
    invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
      if (channel === SETTINGS_IPC_CHANNELS.getItem) {
        return JSON.stringify({
          state: withTestAiBinding({
            aiProvider: 'claude',
            aiAvailableProviders: ['claude'],
            aiProviderSource: { claude: 'byok' },
            claudeApiKey: '',
            claudeBaseUrl: 'https://api.anthropic.com/v1',
            claudeModel: 'claude-3-5-sonnet-20240620',
          }, createTestAiBinding('claude', 'claude-3-5-sonnet-20240620')),
          version: 1,
        });
      }
      if (channel === BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId) {
        const [providerId, profileId] = args;
        if (providerId === 'claude' && profileId === 'default') {
          return 'default';
        }
        return null;
      }
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        const [providerId, credentialId, fallbackBaseUrl, profileId] = args;
        if (
          providerId === 'claude' &&
          credentialId === 'default' &&
          profileId === 'default'
        ) {
          return {
            apiKey: 'sk-byok-claude',
            baseUrl: String(fallbackBaseUrl),
          };
        }
      }
      return undefined;
    });

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'BYOK Claude',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'BYOK Claude',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const createProviderSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'claude',
      createProviderSpy
    );
    await expect(api.executeAiTask('Question?')).resolves.toMatchObject({
      rawText: expect.stringContaining('BYOK Claude'),
    });
    expect(createProviderSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'sk-byok-claude',
      }),
      expect.any(Function)
    );
  });
});
