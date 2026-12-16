// Unit tests for the preload AI API egress authorize/report behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AiProviderRequest } from 'lib/ai/types';
import { estimateTextTokens } from 'lib/ai/estimateTextTokens';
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
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';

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
  const snapshot = binding ? withTestAiBinding(state, binding) : state;
  invokeMock.mockResolvedValueOnce(
    JSON.stringify({ state: snapshot, version: 1 })
  );
  invokeMock.mockImplementation(async (channel: string, ...args: unknown[]) => {
    if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
      const providerId = String(args[0] ?? '');
      return {
        apiKey: providerId === 'ollama' ? '' : 'sk-test',
        baseUrl: String(args[2] ?? ''),
      };
    }
    return undefined;
  });
};

describe('createAiAPI - Egress Authorize/Report', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('calls egress authorize and report on successful generation', async () => {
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
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-egress-1',
            traceId: 'trace-egress-1',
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
            egressTicket: 'ticket-1',
            nonce: 'nonce-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'openai',
              method: 'POST',
              path: '/v1/chat/completions',
              hash: 'hash-egress-1',
              providerType: 'LLM',
              providerId: 'openai',
              operation: 'generate_answer',
              requestDigest: 'digest-from-test',
            },
            providerAuth: {
              headers: {
                'x-egress-ticket': 'ticket-1',
                'x-egress-nonce': 'nonce-1',
              },
            },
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
          JSON.stringify({ settledAmount: 1, balance: 99 }),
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

    expect(
      fetchMock.mock.calls.some(
        call => call[0] === 'http://localhost:8787/egress/authorize'
      )
    ).toBe(true);
    expect(
      fetchMock.mock.calls.some(
        call => call[0] === 'http://localhost:8787/egress/report'
      )
    ).toBe(true);
  });

  it('uses query-only egress auth for ollama to avoid browser extra-header CORS failure', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'server',
      },
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.1',
    }, createTestAiBinding('ollama', 'llama3.1', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-ollama-query-1',
            traceId: 'trace-ollama-query-1',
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
            egressTicket: 'ticket-ollama-1',
            nonce: 'nonce-ollama-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'ollama',
              method: 'POST',
              path: '/api/generate',
              endpoint: 'http://server-ollama:11434',
              hash: 'hash-ollama-1',
              providerType: 'LLM',
              providerId: 'ollama',
              operation: 'generate_answer',
              requestDigest: 'digest-ollama-1',
            },
            providerAuth: {
              delivery: 'query',
              query: {
                'x-egress-ticket': 'ticket-ollama-1',
                'x-egress-nonce': 'nonce-ollama-1',
                'x-egress-binding-hash': 'hash-ollama-1',
              },
            },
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
          JSON.stringify({ settledAmount: 1, balance: 88 }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const captured: AiProviderRequest[] = [];
    const provider = {
      generateAnswer: vi.fn(async (request: AiProviderRequest) => {
        captured.push(request);
        return {
          answer: {
            summary: 'Ollama summary',
            keyPoints: ['A'],
            explanation: 'B',
          },
        };
      }),
      generateAnswerStream: vi.fn(async (request: AiProviderRequest) => {
        captured.push(request);
        return {
          answer: {
            summary: 'Ollama summary',
            keyPoints: ['A'],
            explanation: 'B',
          },
        };
      }),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      createRuntimeProvider,
      {
        authStore,
        reserveApiBaseUrl: '/relative-base',
      }
    );
    await api.executeAiTask('Question?');

    expect(captured).toHaveLength(1);
    expect(captured[0].egressAuth?.headers).toBeUndefined();
    expect(captured[0].egressAuth?.query).toMatchObject({
      'x-egress-ticket': 'ticket-ollama-1',
      'x-egress-nonce': 'nonce-ollama-1',
    });
    expect(createRuntimeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://server-ollama:11434',
      }),
      expect.any(Function)
    );
  });

  it('keeps local ollama endpoint when ollama source is byok', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'byok',
      },
      aiLastValidatedAt: {
        ollama: 1_700_000_000_000,
      },
      aiServerReservePolicies: {
        ollama: {
          defaultOutputTokens: 320,
          modelOutputTokens: {
            'llama3.1': 320,
          },
        },
      },
      aiServerDualChannelPricingProviders: ['ollama'],
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      ollamaModel: 'llama3.1',
    }, createTestAiBinding('ollama', 'llama3.1'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Local',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Local',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      createRuntimeProvider,
      {
        authStore,
        reserveApiBaseUrl: '/relative-base',
      }
    );
    await api.executeAiTask('Question?');

    expect(createRuntimeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://localhost:11434',
      }),
      expect.any(Function)
    );
    expect(
      fetchMock.mock.calls.some(
        call => {
          const url = (call as unknown[])[0];
          return (
            typeof url === 'string' &&
            (url.endsWith('/usage/reserve') ||
              url.endsWith('/egress/authorize'))
          );
        }
      )
    ).toBe(false);
  });

  it('keeps byok control-plane when ollama source is byok even if validation is stale', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'byok',
      },
      aiLastValidatedAt: {
        ollama: null,
      },
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.1',
    }, createTestAiBinding('ollama', 'llama3.1'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-source-corrected-1',
            traceId: 'trace-source-corrected-1',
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
            egressTicket: 'ticket-source-corrected-1',
            nonce: 'nonce-source-corrected-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'ollama',
              method: 'POST',
              path: '/api/generate',
              endpoint: 'http://server-ollama:11434',
              hash: 'hash-source-corrected-1',
              providerType: 'LLM',
              providerId: 'ollama',
              operation: 'generate_answer',
              requestDigest: 'digest-source-corrected-1',
            },
            providerAuth: {
              delivery: 'query',
              query: {
                'x-egress-ticket': 'ticket-source-corrected-1',
                'x-egress-nonce': 'nonce-source-corrected-1',
                'x-egress-binding-hash': 'hash-source-corrected-1',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(JSON.stringify({ settledAmount: 1, balance: 88 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server corrected',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server corrected',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      createRuntimeProvider,
      { authStore }
    );
    await api.executeAiTask('Question?');

    expect(createRuntimeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://localhost:11434',
      }),
      expect.any(Function)
    );
    expect(
      fetchMock.mock.calls.some(call =>
        call[0] === 'http://localhost:8787/usage/reserve'
      )
    ).toBe(false);
    expect(
      fetchMock.mock.calls.some(call =>
        call[0] === 'http://localhost:8787/egress/authorize'
      )
    ).toBe(false);
  });

  it('uses server ollama base url when source is server and authorize has no binding endpoint', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'server',
      },
      aiLastValidatedAt: {
        ollama: 1_700_000_000_000,
      },
      aiServerReservePolicies: {
        ollama: {
          defaultOutputTokens: 320,
          modelOutputTokens: {
            'llama3.1': 320,
          },
        },
      },
      aiServerDualChannelPricingProviders: ['ollama'],
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      ollamaModel: 'llama3.1',
    }, createTestAiBinding('ollama', 'llama3.1', 'server'));
    const authStore = createAuthenticatedStore();
    type ReservePayload = {
      reservedAmount?: number;
      estimatedInputTokens?: number;
      estimatedOutputTokens?: number;
    };
    let reserveBody: ReservePayload | null = null;
    const fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        reserveBody = JSON.parse(String(init?.body ?? '{}')) as ReservePayload;
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-server-url-1',
            traceId: 'trace-server-url-1',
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
            egressTicket: 'ticket-server-url-1',
            nonce: 'nonce-server-url-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'ollama',
              method: 'POST',
              path: '/api/generate',
              hash: 'hash-server-url-1',
              providerType: 'LLM',
              providerId: 'ollama',
              operation: 'generate_answer',
              requestDigest: 'digest-server-url-1',
            },
            providerAuth: {
              delivery: 'query',
              query: {
                'x-egress-ticket': 'ticket-server-url-1',
                'x-egress-nonce': 'nonce-server-url-1',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(JSON.stringify({ settledAmount: 1, balance: 88 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      createRuntimeProvider,
      { authStore }
    );
    await api.executeAiTask('Question?');

    expect(createRuntimeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://server-ollama:11434',
      }),
      expect.any(Function)
    );
    expect(reserveBody).not.toBeNull();
    const parsedReserveBody = reserveBody as unknown as ReservePayload;
    expect(parsedReserveBody.reservedAmount).toBeUndefined();
    expect(parsedReserveBody.estimatedInputTokens).toBeGreaterThan(0);
    expect(parsedReserveBody.estimatedOutputTokens).toBeGreaterThan(0);
  });

  it('fails with provider_not_configured when server binding endpoint is missing and request url is not absolute', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun-mock',
      aiAvailableProviders: ['aliyun-mock'],
      aiServerManagedProviders: ['aliyun-mock'],
      aiProviderSource: {
        'aliyun-mock': 'server',
      },
      providerConfigs: {
        'aliyun-mock': {
          model: 'qwen-vl-max',
          baseUrl: '',
        },
      },
    }, createTestAiBinding('aliyun-mock', 'qwen-vl-max', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-mock-missing-endpoint-1',
            traceId: 'trace-mock-missing-endpoint-1',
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
            egressTicket: 'ticket-mock-missing-endpoint-1',
            nonce: 'nonce-mock-missing-endpoint-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'aliyun-mock',
              method: 'POST',
              path: '/direct/provider-call',
              hash: 'hash-mock-missing-endpoint-1',
              providerType: 'LLM',
              providerId: 'aliyun-mock',
              operation: 'generate_answer',
              requestDigest: 'digest-mock-missing-endpoint-1',
            },
            providerAuth: {
              headers: {
                Authorization: 'Bearer st-token',
              },
            },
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

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Should not be called',
          keyPoints: ['X'],
          explanation: 'Y',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Should not be called',
          keyPoints: ['X'],
          explanation: 'Y',
        },
      })),
    };
    const createProviderSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun-mock',
      createProviderSpy,
      {
        authStore,
        reserveApiBaseUrl: '/relative-base',
      }
    );
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'egress_binding_missing',
    });
    expect(createProviderSpy).not.toHaveBeenCalled();
  });

  it('derives server binding endpoint from reserve api base url when authorize endpoint is missing', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun-mock',
      aiAvailableProviders: ['aliyun-mock'],
      aiServerManagedProviders: ['aliyun-mock'],
      aiProviderSource: {
        'aliyun-mock': 'server',
      },
      providerConfigs: {
        'aliyun-mock': {
          model: 'qwen-vl-max',
          baseUrl: 'http://localhost:8787/direct/provider-call',
        },
      },
    }, createTestAiBinding('aliyun-mock', 'qwen-vl-max', 'server'));
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-mock-derived-endpoint-1',
            traceId: 'trace-mock-derived-endpoint-1',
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
            egressTicket: 'ticket-mock-derived-endpoint-1',
            nonce: 'nonce-mock-derived-endpoint-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'aliyun-mock',
              method: 'POST',
              path: '/direct/provider-call',
              hash: 'hash-mock-derived-endpoint-1',
              providerType: 'LLM',
              providerId: 'aliyun-mock',
              operation: 'generate_answer',
              requestDigest: 'digest-mock-derived-endpoint-1',
            },
            providerAuth: {
              headers: {
                Authorization: 'Bearer st-token',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(JSON.stringify({ settledAmount: 1, balance: 88 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server mock',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server mock',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const createProviderSpy = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun-mock',
      createProviderSpy,
      { authStore }
    );
    await expect(api.executeAiTask('Question?')).resolves.toMatchObject({
      rawText: expect.stringContaining('"Server mock"'),
    });
    expect(createProviderSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://localhost:8787/direct/provider-call',
      }),
      expect.any(Function)
    );
  });

  it('falls back to single-channel reserve when reserve policy exists without dual-channel capability', async () => {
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
          defaultOutputTokens: 800,
          modelOutputTokens: {
            'qwen-flash': 600,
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
    const authStore = createAuthenticatedStore();
    type ReservePayload = {
      reservedAmount?: number;
      estimatedInputTokens?: number;
      estimatedOutputTokens?: number;
    };
    let reserveBody: ReservePayload | null = null;
    const fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        reserveBody = JSON.parse(String(init?.body ?? '{}')) as ReservePayload;
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-aliyun-single-channel-1',
            traceId: 'trace-aliyun-single-channel-1',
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
            egressTicket: 'ticket-aliyun-single-channel-1',
            nonce: 'nonce-aliyun-single-channel-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'aliyun',
              method: 'POST',
              path: '/chat/completions',
              endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              hash: 'hash-aliyun-single-channel-1',
              providerType: 'LLM',
              providerId: 'aliyun',
              operation: 'generate_answer',
              requestDigest: 'digest-aliyun-single-channel-1',
            },
            providerAuth: {
              delivery: 'headers',
              headers: {
                Authorization: 'Bearer st-token',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(JSON.stringify({ settledAmount: 1, balance: 88 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server',
          keyPoints: ['A'],
          explanation: 'B',
        },
      })),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never),
      { authStore }
    );
    await api.executeAiTask('Question?');

    expect(reserveBody).not.toBeNull();
    const parsedReserveBody = reserveBody as unknown as ReservePayload;
    expect(parsedReserveBody.reservedAmount).toBe(1536);
    expect(parsedReserveBody.estimatedInputTokens).toBeUndefined();
    expect(parsedReserveBody.estimatedOutputTokens).toBeUndefined();
  });

  it('allows aliyun server source without local api key', async () => {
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
          defaultOutputTokens: 800,
          modelOutputTokens: {
            'qwen-flash': 600,
          },
        },
      },
      aiServerDualChannelPricingProviders: ['aliyun'],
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
            usageIntentId: 'intent-aliyun-server-1',
            traceId: 'trace-aliyun-server-1',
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
            egressTicket: 'ticket-aliyun-server-1',
            nonce: 'nonce-aliyun-server-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'aliyun',
              method: 'POST',
              path: '/chat/completions',
              endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              hash: 'hash-aliyun-server-1',
              providerType: 'LLM',
              providerId: 'aliyun',
              operation: 'generate_answer',
              requestDigest: 'digest-aliyun-server-1',
            },
            providerAuth: {
              delivery: 'headers',
              headers: {
                Authorization: 'Bearer st-token',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(JSON.stringify({ accepted: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(JSON.stringify({ settledAmount: 1, balance: 88 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server Aliyun',
          keyPoints: ['A'],
          explanation: 'B',
        },
        usage: {
          unit: 'token',
          quantity: 42,
          inputQuantity: 12,
          outputQuantity: 30,
        },
      })),
      generateAnswerStream: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Server Aliyun',
          keyPoints: ['A'],
          explanation: 'B',
        },
        usage: {
          unit: 'token',
          quantity: 42,
          inputQuantity: 12,
          outputQuantity: 30,
        },
      })),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      createRuntimeProvider,
      { authStore }
    );
    await expect(api.executeAiTask('Question?')).resolves.toMatchObject({
      rawText: expect.stringContaining('"Server Aliyun"'),
    });
    expect(
      fetchMock.mock.calls.some(call =>
        call[0] === 'http://localhost:8787/usage/reserve'
      )
    ).toBe(true);
    const reserveCall = fetchMock.mock.calls.find(
      call => call[0] === 'http://localhost:8787/usage/reserve'
    );
    expect(reserveCall).toBeDefined();
    const reserveRequest = reserveCall
      ? ((reserveCall as unknown as unknown[])[1] as
          | RequestInit
          | undefined)
      : undefined;
    const reserveBody = JSON.parse(
      String(reserveRequest?.body)
    ) as {
      model?: string;
      reservedAmount?: number;
      estimatedInputTokens?: number;
      estimatedOutputTokens?: number;
    };
    expect(reserveBody.model).toBe('qwen-flash');
    expect(reserveBody.reservedAmount).toBeUndefined();
    expect(reserveBody.estimatedInputTokens).toBeGreaterThan(0);
    expect(reserveBody.estimatedOutputTokens).toBeGreaterThan(0);
    expect(createRuntimeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        apiKey: '',
      }),
      expect.any(Function)
    );
    const providerRequest =
      (provider.generateAnswerStream.mock.calls[0]?.[0] ??
        provider.generateAnswer.mock.calls[0]?.[0]) as
        | AiProviderRequest
        | undefined;
    expect(providerRequest?.prompt).toBeDefined();
    expect(reserveBody.estimatedInputTokens).toBe(
      estimateTextTokens(String(providerRequest?.prompt).trim())
    );
    await vi.waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          call => call[0] === 'http://localhost:8787/usage/settle'
        )
      ).toBe(true);
    });
    const settleCall = fetchMock.mock.calls.find(
      call => call[0] === 'http://localhost:8787/usage/settle'
    );
    expect(settleCall).toBeDefined();
    const settleRequest = settleCall
      ? ((settleCall as unknown as unknown[])[1] as
          | RequestInit
          | undefined)
      : undefined;
    const settleBody = JSON.parse(
      String(settleRequest?.body)
    ) as {
      usageUnit?: string;
      usageInputQuantity?: number;
      usageOutputQuantity?: number;
    };
    expect(settleBody.usageUnit).toBeUndefined();
    expect(settleBody.usageInputQuantity).toBeUndefined();
    expect(settleBody.usageOutputQuantity).toBeUndefined();
    const reportCall = fetchMock.mock.calls.find(
      call => call[0] === 'http://localhost:8787/egress/report'
    );
    expect(reportCall).toBeDefined();
    const reportRequest = reportCall
      ? ((reportCall as unknown as unknown[])[1] as RequestInit | undefined)
      : undefined;
    const reportBody = JSON.parse(String(reportRequest?.body)) as {
      usageSource?: string;
    };
    expect(reportBody.usageSource).toBe('client_observed_provider_response');
  });

  it('publishes live token telemetry for aliyun server stream', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'aliyun',
      aiAvailableProviders: ['aliyun'],
      aiProviderSource: {
        aliyun: 'server',
      },
      aiServerDualChannelPricingProviders: ['aliyun'],
      aiServerReservePolicies: {
        aliyun: {
          defaultOutputTokens: 640,
        },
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
            usageIntentId: 'intent-aliyun-live-1',
            traceId: 'trace-aliyun-live-1',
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
            egressTicket: 'ticket-aliyun-live-1',
            nonce: 'nonce-aliyun-live-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'aliyun',
              method: 'POST',
              path: '/chat/completions',
              endpoint:
                'https://dashscope.aliyuncs.com/compatible-mode/v1',
              hash: 'hash-aliyun-live-1',
              providerType: 'LLM',
              providerId: 'aliyun',
              operation: 'generate_answer',
              requestDigest: 'digest-aliyun-live-1',
            },
            providerAuth: {
              headers: {
                Authorization: 'Bearer st-token',
              },
            },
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
          JSON.stringify({ settledAmount: 1, balance: 99 }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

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
          onDelta({ summary: 'aliyun partial' });
          return {
            answer: {
              summary: 'Hi',
              keyPoints: ['A'],
              explanation: 'Greeting',
            },
            usage: {
              unit: 'token',
              quantity: 44,
              inputQuantity: 12,
              outputQuantity: 32,
            },
          };
        }
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never),
      { authStore }
    );
    const snapshots: Array<import('lib/ai/types').AiTokenTelemetrySnapshot> =
      [];
    const unsubscribe = api.onTokenTelemetryStateChange?.(snapshot => {
      snapshots.push(snapshot);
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

    expect(
      snapshots.some(
        snapshot =>
          !!snapshot &&
          snapshot.source === 'estimated' &&
          typeof snapshot.estimatedOutputTokens === 'number' &&
          snapshot.estimatedOutputTokens > 0
      )
    ).toBe(true);
    expect(snapshots.at(-1)).toMatchObject({
      source: 'provider_usage',
    });
    expect(snapshots.at(-1)?.estimatedInputTokens).toBeGreaterThan(0);
    expect(snapshots.at(-1)?.estimatedOutputTokens).toBeGreaterThan(0);
    unsubscribe?.();
  });

  it('publishes live token telemetry for ollama byok stream', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: {
        ollama: 'byok',
      },
      aiLastValidatedAt: {
        ollama: 1_700_000_000_000,
      },
      ollamaBaseUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.1',
    }, createTestAiBinding('ollama', 'llama3.1'));
    const fetchMock = createEgressAwareFetch(async (_url: unknown) => {
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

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
          onDelta({ summary: 'ollama stream partial text' });
          onDelta({
            summary: 'ollama stream partial text',
            explanation: 'more output',
          });
          return {
            answer: {
              summary: 'Hi',
              keyPoints: ['A'],
              explanation: 'Greeting',
            },
          };
        }
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never)
    );
    const snapshots: Array<import('lib/ai/types').AiTokenTelemetrySnapshot> =
      [];
    const unsubscribe = api.onTokenTelemetryStateChange?.(snapshot => {
      snapshots.push(snapshot);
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

    expect(
      fetchMock.mock.calls.some(
        ([url]) =>
          typeof url === 'string' && url.endsWith('/usage/reserve')
      )
    ).toBe(false);
    const finalSnapshot = snapshots.at(-1);
    expect(finalSnapshot?.source).toMatch(/^(estimated|provider_usage)$/);
    expect(finalSnapshot?.estimatedOutputTokens).toBeGreaterThan(0);
    unsubscribe?.();
  });

  it('uses the synchronized domain route when the legacy source mirror is unsupported', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: {
        /** 中文：旧来源镜像仍是 Server，但它不应覆盖设置同步后的领域路由。 */
        openai: 'server',
      },
      providerSourceByDomain: {
        /** 中文：设置同步已经把可执行的 OpenAI BYOK 路由写入唯一领域快照。 */
        ai: {
          openai: 'byok',
        },
      },
      openAiApiKey: 'sk-live-key',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    /** 中文：新链路从安全凭据 IPC 读取 BYOK Key，测试需显式模拟该读取。 */
    invokeMock.mockResolvedValueOnce({
      apiKey: 'sk-live-key',
      baseUrl: 'https://api.openai.com/v1',
    });
    const fetchMock = vi.fn(async (url: unknown) => {
      if (
        typeof url === 'string' &&
        url.startsWith('https://api.openai.com/v1/chat/completions')
      ) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    summary: 'BYOK OpenAI',
                    keyPoints: ['A'],
                    explanation: 'B',
                  }),
                },
              },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    await expect(api.executeAiTask('Question?')).resolves.toMatchObject({
      rawText: expect.stringContaining('"BYOK OpenAI"'),
    });
    expect(
      fetchMock.mock.calls.some(call =>
        call[0] === 'http://localhost:8787/usage/reserve'
      )
    ).toBe(false);
    expect(
      fetchMock.mock.calls.some(call =>
        call[0] === 'http://localhost:8787/egress/authorize'
      )
    ).toBe(false);
  });

  it('blocks provider call when egress authorize returns fatal', async () => {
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
            usageIntentId: 'intent-egress-fatal',
            traceId: 'trace-egress-fatal',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/authorize')) {
        return new Response(
          JSON.stringify({ error: { code: 'session_revoked' } }),
          {
            status: 423,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'fatal',
      reason: 'session_revoked',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8787/usage/reserve'
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://localhost:8787/egress/authorize'
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'http://localhost:8787/usage/cancel'
    );
  });

  it('blocks provider call when egress authorize returns retryable', async () => {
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
            usageIntentId: 'intent-egress-retryable',
            traceId: 'trace-egress-retryable',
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

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'retryable',
      reason: 'rate_limited',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8787/usage/reserve'
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://localhost:8787/egress/authorize'
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'http://localhost:8787/usage/cancel'
    );
  });

  it('surfaces reserve auth session_revoked as fatal with reason', async () => {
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
    const fetchMock = createEgressAwareFetch(async (..._args: unknown[]) => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'session_revoked',
            message: 'Session revoked.',
          },
        }),
        {
          status: 423,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'fatal',
      reason: 'session_revoked',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://localhost:8787/usage/reserve'
    );
  });

  it('blocks generation in anonymous session', async () => {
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
    const authStore = createAuthSessionStore();
    const fetchMock = createEgressAwareFetch(async (..._args: unknown[]) => {
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI({ authStore });
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'permission_denied',
      reason: 'auth_required',
      requestContext: {
        requestKey: 'ai-request-1',
        source: 'server',
        providerId: 'aliyun',
        model: 'qwen-flash',
      },
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
