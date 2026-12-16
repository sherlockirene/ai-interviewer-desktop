// Unit tests for AI streaming contract - core behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import type { AiProviderRequest } from 'lib/ai/types';
import {
  createAuthenticatedStore,
  createEgressAwareFetch,
  flushMicrotasks,
} from './aiAPI.stream.fixtures';
import {
  createAiAPI,
  createAiAPIWithRuntimeProvider,
} from './aiApiTestHarness';
import { createTestAiBinding, withTestAiBinding } from './aiAPI.fixtures';

let invokeMock: ReturnType<typeof vi.fn>;

vi.setConfig({ testTimeout: 20_000 });

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const mockSettings = (
  state: Record<string, unknown>,
  binding?: ReturnType<typeof createTestAiBinding>
) => {
  invokeMock.mockResolvedValueOnce(
    JSON.stringify({
      state: binding ? withTestAiBinding(state, binding) : state,
      version: 1,
    })
  );
};

describe('createAiAPI streaming contract - core', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('emits done event for one-shot generation through stream contract', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen3.7-plus',
    }, createTestAiBinding('aliyun', 'qwen3.7-plus', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-1',
            traceId: 'trace-stream-1',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({
            settledAmount: 1,
            balance: 99,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          output: {
            choices: [{
              message: {
                content: '{"summary":"S","keyPoints":["K"],"explanation":"E"}',
                reasoning_content: '',
                role: 'assistant',
              },
              finish_reason: 'stop',
            }],
          },
          usage: { input_tokens: 2, output_tokens: 2 },
          request_id: 'mock-req-stream-1',
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    const onEvent = vi.fn();
    api.streamAiTask('Question?', onEvent);
    await flushMicrotasks();

    const lastCall = (onEvent as any).mock.calls.at(-1)[0];
    expect(lastCall.type).toBe('done');
    expect(JSON.parse(lastCall.result.rawText)).toEqual({
      summary: 'S',
      keyPoints: ['K'],
      explanation: 'E',
    });
    expect(lastCall.result.provider).toEqual({
      id: 'aliyun',
      displayName: '阿里云 DashScope',
    });
    expect(lastCall.result.usage.unit).toBe('token');
    expect(lastCall.result.usage.inputQuantity).toBeGreaterThan(0);
    expect(lastCall.result.usage.outputQuantity).toBeGreaterThan(0);
    expect(invokeMock).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.getItem,
      'settings.v1'
    );
  });

  it('emits multimodal image token usage through stream contract', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/api/v1',
      aliyunModel: 'qwen3.7-plus',
      selectedModelByDomain: {
        ai: {
          aliyun: 'qwen3.7-plus',
        },
      },
      providerConfigs: {
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
          model: 'qwen3.7-plus',
        },
      },
    }, createTestAiBinding('aliyun', 'qwen3.7-plus', 'server'));
    const authStore = createAuthenticatedStore();
    const encoder = new TextEncoder();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-image',
            traceId: 'trace-stream-image',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({
            settledAmount: 1,
            balance: 98,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              'data: {"output":{"choices":[{"message":{"content":[{"text":"{\\"summary\\":\\"S\\",\\"keyPoints\\":[\\"K\\"],\\"explanation\\":\\"E\\"}"}],"reasoning_content":"","role":"assistant"},"finish_reason":"stop"}]},"usage":{"input_tokens":229,"output_tokens":134,"total_tokens":363,"image_tokens":47},"request_id":"mock-req-stream-image"}\n\n'
            )
          );
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    const onEvent = vi.fn();
    api.streamAiTask(
      {
        question: 'Question?',
        inputEvidence: [
          {
            kind: 'image',
            mime: 'image/png',
            source: 'screenshot',
            imageRef: 'data:image/png;base64,abc',
          },
        ],
      },
      onEvent
    );
    await flushMicrotasks();

    const lastCall = (onEvent as any).mock.calls.at(-1)[0];
    expect(lastCall.type).toBe('done');
    expect(lastCall.result.usage).toMatchObject({
      inputQuantity: 229,
      outputQuantity: 134,
      textInputTokens: 182,
      imageInputTokens: 47,
    });
  });

  it('emits delta and done when provider stream is available', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-4',
            traceId: 'trace-stream-4',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          settledAmount: 1,
          balance: 76,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = {
      generate: vi.fn(),
      generateStream: vi.fn(async (_request, emitDelta) => {
        emitDelta({ text: '{"explanation":"partial explanation"}' });
        return {
          rawText: JSON.stringify({
            summary: 'Final summary',
            keyPoints: ['k1'],
            explanation: 'Final explanation',
          }),
        };
      }),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(provider as never);
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      createRuntimeProvider,
      { authStore }
    );
    const onEvent = vi.fn();
    api.streamAiTask('Question?', onEvent);
    await flushMicrotasks();

    expect(onEvent).toHaveBeenCalledWith({
      type: 'text-delta',
      delta: { text: '{"explanation":"partial explanation"}' },
    });
    expect(onEvent).toHaveBeenLastCalledWith({
      type: 'done',
      result: expect.objectContaining({
        rawText: JSON.stringify({
          summary: 'Final summary',
          keyPoints: ['k1'],
          explanation: 'Final explanation',
        }),
        usage: {
          inputQuantity: expect.any(Number),
          outputQuantity: expect.any(Number),
          unit: 'token',
        },
      }),
    });
  });

  it('falls back to the same task one-shot request when provider stream fails', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-5',
            traceId: 'trace-stream-5',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          settledAmount: 1,
          balance: 75,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = {
      generate: vi.fn(async (_request: AiProviderRequest) => ({
        rawText: JSON.stringify({
          summary: 'Fallback summary',
          keyPoints: ['f1'],
          explanation: 'Fallback explanation',
        }),
      })),
      generateStream: vi
        .fn()
        .mockRejectedValue(new Error('stream failure')),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(provider as never);
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      createRuntimeProvider,
      { authStore }
    );
    const onEvent = vi.fn();
    api.streamAiTask('Question?', onEvent);
    await flushMicrotasks();

    expect(provider.generate).toHaveBeenCalledOnce();
    expect(onEvent).toHaveBeenCalledWith({
      type: 'fallback',
      fallback: {
        reason: 'stream_failed',
        message: 'stream failure',
      },
    });
    expect(onEvent).toHaveBeenLastCalledWith({
      type: 'done',
      result: expect.objectContaining({
        rawText: JSON.stringify({
          summary: 'Fallback summary',
          keyPoints: ['f1'],
          explanation: 'Fallback explanation',
        }),
      }),
    });
  });

  it('emits normalized error when one-shot generation fails', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: [],
    });

    const api = createAiAPI();
    const onEvent = vi.fn();
    api.streamAiTask('Question?', onEvent);
    await flushMicrotasks();

    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'ai_selection:provider_not_configured',
        reason: 'available_providers_empty',
        message: undefined,
        retryable: false,
      },
    });
  });

  it('emits error and blocks provider call when egress authorize fails', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown, _options?: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-authz-fail',
            traceId: 'trace-stream-authz-fail',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/authorize')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'RATE_LIMITED',
              details: { reason: 'single_active_ticket' },
            },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const createRuntimeProvider = vi.fn();
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      createRuntimeProvider,
      { authStore }
    );
    const onEvent = vi.fn();
    api.streamAiTask('Question?', onEvent);
    await flushMicrotasks();

    expect(createRuntimeProvider).not.toHaveBeenCalled();
    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'retryable',
        reason: 'rate_limited',
        message: undefined,
        retryable: true,
        requestContext: {
          requestKey: 'ai-request-1',
          source: 'server',
          providerId: 'aliyun',
          model: 'qwen-flash',
        },
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'http://localhost:8787/usage/cancel'
    );
  });

  it('defers cancel retry instead of settling when cancel fails after authorize failure', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-authz-cancel-fail',
            traceId: 'trace-stream-authz-cancel-fail',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/authorize')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'credential_issue_failed',
              details: { reason: 'aliyun_dashscope_rejected' },
            },
          }),
          {
            status: 454,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/cancel')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_ERROR',
            },
          }),
          {
            status: 500,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({
            settledAmount: 0,
            chargedPoints: 0,
            balance: 99,
            replayed: false,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    const onEvent = vi.fn();
    api.streamAiTask('Question?', onEvent);
    await flushMicrotasks();

    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'provider_not_configured',
        reason: 'aliyun_server_credential_invalid',
        message: undefined,
        retryable: false,
        requestContext: {
          requestKey: 'ai-request-1',
          source: 'server',
          providerId: 'aliyun',
          model: 'qwen-flash',
        },
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'http://localhost:8787/usage/cancel'
    );
    expect(fetchMock.mock.calls.map(call => call[0])).not.toContain(
      'http://localhost:8787/usage/settle'
    );
  });

  it('emits raw-result text deltas and final result for extraction streams', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-raw-1',
            traceId: 'trace-stream-raw-1',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response(
        JSON.stringify({
          settledAmount: 1,
          balance: 76,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = {
      generate: vi.fn(),
      generateStream: vi.fn(async (_request, emitDelta) => {
        emitDelta({ text: '{"partial":true' });
        return {
          rawText:
            '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历","compactSummary":"张三","contextPrompt":"候选人：张三"}',
        };
      }),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(provider as never);
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      createRuntimeProvider,
      { authStore }
    );
    const onEvent = vi.fn();
    api.streamAiTask?.(
      {
        question: 'Extracted information (JSON only):',
        systemPrompt: '',
        requestMeta: {
          taskType: 'interview-context-resume',
        },
      },
      onEvent
    );
    await flushMicrotasks();

    expect(onEvent).toHaveBeenCalledWith({
      type: 'text-delta',
      delta: { text: '{"partial":true' },
    });
    expect(onEvent).toHaveBeenCalledWith({
      type: 'done',
      result: expect.objectContaining({
        rawText: expect.stringContaining('"generatedTitle":"候选人简历"'),
      }),
    });
  });
});
