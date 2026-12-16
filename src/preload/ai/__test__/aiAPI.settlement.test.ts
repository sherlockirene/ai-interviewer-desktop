// Unit tests for the preload AI API usage settlement behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAiAPI } from './aiApiTestHarness';
import {
  createEgressAwareFetch,
  createAuthenticatedStore,
  createTestAiBinding,
  withTestAiBinding,
} from './aiAPI.fixtures';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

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

describe('createAiAPI - Usage Settlement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  it('scopes usage settlement state to the current authenticated user', async () => {
    invokeMock = vi.fn();
    const outbox = await import('../usage/aiUsageSettlementOutbox');
    const otherUserStore = createAuthSessionStore();
    otherUserStore.setAuthenticated({
      userId: 'u-2',
      sessionId: 's-2',
      deviceId: 'dev-2',
      accessToken: 'not-a-jwt',
      refreshToken: 'refresh-2',
      lastAuthAt: Date.now(),
    });
    outbox.enqueueUsageSettlement({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: otherUserStore,
      usageIntentId: 'intent-other-user',
      provider: 'openai',
      mode: 'direct',
      finishReason: 'success',
      clientTraceId: 'trace-other-user',
      evidenceLevel: 'weak',
    });

    const api = createAiAPI({
      authStore: createAuthenticatedStore(),
    });
    const result = await api.getUsageSettlementState();

    expect(result).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });

    outbox.drainUsageSettlementQueue();
    await outbox.finalizeUsageSettlementDrain();
  });

  it('scopes egress report state to the current authenticated user', async () => {
    invokeMock = vi.fn();
    const outbox = await import('../egress/aiEgressReportOutbox');
    const otherUserStore = createAuthSessionStore();
    otherUserStore.setAuthenticated({
      userId: 'u-2',
      sessionId: 's-2',
      deviceId: 'dev-2',
      accessToken: 'not-a-jwt',
      refreshToken: 'refresh-2',
      lastAuthAt: Date.now(),
    });
    outbox.enqueueEgressReport({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
      authStore: otherUserStore,
      usageIntentId: 'intent-other-egress',
      egressTicket: 'ticket-other-egress',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: 'digest-other-egress',
      finishReason: 'success',
      clientTraceId: 'trace-other-egress',
      evidenceLevel: 'weak',
    });

    const api = createAiAPI({
      authStore: createAuthenticatedStore(),
    });
    const result = await api.getEgressReportState();

    expect(result).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });

    outbox.drainEgressReportQueue();
    await outbox.finalizeEgressReportDrain();
  });

  it('does not expose legacy ownerless egress reports to authenticated users', async () => {
    invokeMock = vi.fn();
    const outbox = await import('../egress/aiEgressReportOutbox');
    outbox.requeueEgressReport({
      ownerUserId: null,
      payload: {
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore: createAuthenticatedStore(),
        usageIntentId: 'intent-legacy-egress',
        egressTicket: 'ticket-legacy-egress',
        providerType: 'LLM',
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: 'digest-legacy-egress',
        finishReason: 'success',
        clientTraceId: 'trace-legacy-egress',
        evidenceLevel: 'weak',
      },
      attempts: 0,
      status: 'pending',
      firstQueuedAt: Date.now(),
    });

    const api = createAiAPI({
      authStore: createAuthenticatedStore(),
    });
    const result = await api.getEgressReportState();

    expect(result).toEqual({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    });

    outbox.drainEgressReportQueue();
    await outbox.finalizeEgressReportDrain();
  });

  it('reserves usage before provider calls when auth session is available', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiServerReserveEstimates: {
        aliyun: {
          defaultAmount: 768,
          modelAmounts: {
            'qwen-flash': 1536,
          },
        },
      },
      aiServerReservePolicies: {
        aliyun: {
          defaultOutputTokens: 600,
          modelOutputTokens: {},
        },
      },
      aiServerDualChannelPricingProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
      systemPrompt: '你是一个严谨的面试助手。',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthSessionStore();
    authStore.setAuthenticated({
      userId: 'u-1',
      sessionId: 's-1',
      deviceId: 'dev-1',
      accessToken: 'not-a-jwt',
      refreshToken: 'refresh-1',
      lastAuthAt: Date.now(),
    });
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
    await api.executeAiTask('Question?');
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(5);
    });

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8787/usage/reserve'
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://localhost:8787/egress/authorize'
    );
    const reserveOptions = fetchMock.mock.calls[0]?.[1] as
      | RequestInit
      | undefined;
    const reserveHeaders = reserveOptions?.headers as
      | Record<string, string>
      | undefined;
    expect(reserveHeaders?.Authorization).toBe('Bearer not-a-jwt');
    expect(reserveHeaders?.['x-device-id']).toBe('dev-1');
    expect(reserveHeaders?.['Idempotency-Key']).toContain('ai-reserve-');
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation'
    );
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      'http://localhost:8787/egress/report'
    );
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      'http://localhost:8787/usage/settle'
    );
    const settleOptions = fetchMock.mock.calls[4]?.[1] as
      | RequestInit
      | undefined;
    const settlePayload = JSON.parse(String(settleOptions?.body)) as
      Record<string, unknown>;
    expect(settlePayload).toMatchObject({
      usageIntentId: 'intent-1',
      provider: 'aliyun',
      mode: 'direct',
      finishReason: 'success',
      evidenceLevel: 'strong',
    });
    expect(typeof settlePayload.clientTraceId).toBe('string');
  });

  it('blocks provider call when reserve fails', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiServerReserveEstimates: {
        aliyun: {
          defaultAmount: 768,
          modelAmounts: {
            'qwen-flash': 1536,
          },
        },
      },
      aiProviderSource: {
        aliyun: 'server',
      },
      aliyunApiKey: '',
      aliyunBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      aliyunModel: 'qwen-flash',
    }, createTestAiBinding('aliyun', 'qwen-flash', 'server'));
    const authStore = createAuthSessionStore();
    authStore.setAuthenticated({
      userId: 'u-1',
      sessionId: 's-1',
      deviceId: 'dev-1',
      accessToken: 'not-a-jwt',
      refreshToken: 'refresh-1',
      lastAuthAt: Date.now(),
    });
    const fetchMock = createEgressAwareFetch(async (..._args: unknown[]) => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'RATE_LIMITED',
            details: {
              retryAfterSeconds: 3,
              retryAfterMode: 'upper_bound',
              retryAt: '2026-02-11T20:00:00.000Z',
              limitCategory: 'concurrency',
              limitSnapshot: {
                maxConcurrent: 1,
                current: 1,
              },
              policy: 'user_concurrency',
              reason: 'concurrency_limit',
            },
          },
        }),
        {
          status: 429,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'retryable',
      reason: 'rate_limited',
      retryAfterSeconds: 3,
      retryAfterMode: 'upper_bound',
      retryAt: '2026-02-11T20:00:00.000Z',
      limitCategory: 'concurrency',
      limitPolicy: 'user_concurrency',
      limitReason: 'concurrency_limit',
      limitSnapshot: {
        maxConcurrent: 1,
        current: 1,
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8787/usage/reserve'
    );
  });

  it('settles usage when provider transport is connection refused after authorize', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'server',
      },
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3',
    }, createTestAiBinding('ollama', 'llama3', 'server'));
    const authStore = createAuthenticatedStore();
    const providerError = new TypeError('fetch failed');
    (
      providerError as TypeError & { cause?: { code: string; message: string } }
    ).cause = {
      code: 'ECONNREFUSED',
      message: 'connect ECONNREFUSED 127.0.0.1:11434',
    };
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
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(
          JSON.stringify({ accepted: true }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({
            balance: 100,
            settledAmount: 1,
            replayed: false,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      throw providerError;
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'retryable',
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      'http://localhost:8787/egress/report'
    );
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      'http://localhost:8787/usage/settle'
    );
  });

  it('settles usage when provider throws Failed to fetch after authorize', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'server',
      },
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3',
    }, createTestAiBinding('ollama', 'llama3', 'server'));
    const authStore = createAuthenticatedStore();
    const providerError = new TypeError('Failed to fetch');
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
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(
          JSON.stringify({ accepted: true }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({
            balance: 100,
            settledAmount: 1,
            replayed: false,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      throw providerError;
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'ollama_connection_refused',
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      'http://localhost:8787/egress/report'
    );
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      'http://localhost:8787/usage/settle'
    );
  });

  it('uses settlement instead of cancellation when provider transport fails', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'server',
      },
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3',
    }, createTestAiBinding('ollama', 'llama3', 'server'));
    const authStore = createAuthenticatedStore();
    const providerError = new TypeError('fetch failed');
    (
      providerError as TypeError & { cause?: { code: string; message: string } }
    ).cause = {
      code: 'ECONNREFUSED',
      message: 'connect ECONNREFUSED 127.0.0.1:11434',
    };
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
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({
            balance: 100,
            settledAmount: 1,
            replayed: false,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      throw providerError;
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'retryable',
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      'http://localhost:8787/egress/report'
    );
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      'http://localhost:8787/usage/settle'
    );
    expect(fetchMock.mock.calls.map(call => call[0])).not.toContain(
      'http://localhost:8787/usage/cancel'
    );
  });
});
