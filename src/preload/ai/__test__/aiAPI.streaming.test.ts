// Unit tests for the preload AI API streaming behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AiProviderRequest } from 'lib/ai/types';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import {
  createAiAPI,
  createAiAPIWithRuntimeProvider,
} from './aiApiTestHarness';
import {
  createEgressAwareFetch,
  createAuthenticatedStore,
  createTestAiBinding,
  createTransportTestProvider,
  withTestAiBinding,
} from './aiAPI.fixtures';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const mockSettings = (
  state: Record<string, unknown>,
  binding?: ReturnType<typeof createTestAiBinding>
) => {
  invokeMock.mockImplementation(async (channel: string, ...args: unknown[]) => {
    if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
      return {
        apiKey: String(args[0] ?? '') === 'ollama' ? '' : 'sk-test',
        baseUrl: String(args[2] ?? ''),
      };
    }
    return undefined;
  });
  invokeMock.mockResolvedValueOnce(
    JSON.stringify({
      state: binding ? withTestAiBinding(state, binding) : state,
      version: 1,
    })
  );
};

describe('createAiAPI - Streaming', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses non-stream one-shot path for generateAnswerResult', async () => {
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
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-stream-default',
            traceId: 'trace-stream-default',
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
          balance: 98,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Fallback summary',
          keyPoints: ['Fallback point'],
          explanation: 'Fallback explanation',
        },
      })),
      generateAnswerStream: vi.fn(async (_request, emitDelta) => {
        emitDelta({ explanation: 'partial' });
        return {
          answer: {
            summary: 'Stream summary',
            keyPoints: ['Stream point'],
            explanation: 'Stream explanation',
          },
        };
      }),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(
        createTransportTestProvider(provider) as never
      ),
      { authStore }
    );
    const result = await api.executeAiTask('Question?');

    expect(provider.generateAnswer).toHaveBeenCalledOnce();
    expect(provider.generateAnswerStream).not.toHaveBeenCalled();
    expect(result.usage?.unit).toBe('token');
    expect(result.usage?.inputQuantity).toBeGreaterThan(0);
    expect(result.usage?.outputQuantity).toBeGreaterThan(0);
  });

  it('applies stored Ollama reasoning preference to string stream requests', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: { ollama: 'byok' },
      selectedModelByDomain: {
        ai: { ollama: 'openbmb/minicpm5:latest' },
      },
      providerConfigs: {
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: 'openbmb/minicpm5:latest',
        },
      },
      aiDefaultReasoning: { mode: 'enabled' },
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [createCapabilityCredentialKey({
              secretsProfileId: 'default',
              credentialId: 'default',
            })]: {
              'openbmb/minicpm5:latest': {
                reasoning: { supported: true, defaultEnabled: false },
              },
            },
          },
        },
      },
    }, createTestAiBinding('ollama', 'openbmb/minicpm5:latest'));
    const authStore = createAuthenticatedStore();
    const fetchMock = createEgressAwareFetch(async (url: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-ollama-reasoning',
            traceId: 'trace-ollama-reasoning',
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
          balance: 98,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = {
      generateAnswer: vi.fn(async (_request: AiProviderRequest) => ({
        answer: {
          summary: 'Fallback summary',
          keyPoints: ['Fallback point'],
          explanation: 'Fallback explanation',
        },
      })),
      generateAnswerStream: vi.fn(async (request: AiProviderRequest) => ({
        answer: {
          summary: request.reasoning?.enabled ? 'Reasoning on' : 'Missing',
          keyPoints: ['Stream point'],
          explanation: 'Stream explanation',
        },
      })),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'ollama',
      vi.fn().mockReturnValue(
        createTransportTestProvider(provider) as never
      ),
      { authStore }
    );
    const session = api.streamAiTask('Question?', () => undefined);
    await vi.waitFor(() => {
      expect(provider.generateAnswerStream).toHaveBeenCalledOnce();
    });
    session.unsubscribe();

    expect(provider.generateAnswerStream).toHaveBeenCalledWith(
      expect.objectContaining({
        reasoning: { enabled: true },
      }),
      expect.any(Function)
    );
  });

  it('sends explicit Ollama think field from stored reasoning preference', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'ollama',
      aiAvailableProviders: ['ollama'],
      aiProviderSource: { ollama: 'byok' },
      selectedModelByDomain: {
        ai: { ollama: 'openbmb/minicpm5:latest' },
      },
      providerConfigs: {
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: 'openbmb/minicpm5:latest',
        },
      },
      aiDefaultReasoning: { mode: 'enabled' },
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [createCapabilityCredentialKey({
              secretsProfileId: 'default',
              credentialId: 'default',
            })]: {
              'openbmb/minicpm5:latest': {
                reasoning: { supported: true, defaultEnabled: false },
              },
            },
          },
        },
      },
    }, createTestAiBinding('ollama', 'openbmb/minicpm5:latest'));
    const fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => {
      if (
        typeof url === 'string' &&
        url === 'http://localhost:11434/api/chat'
      ) {
        return new Response(
          `${JSON.stringify({
            model: 'openbmb/minicpm5:latest',
            message: {
              role: 'assistant',
              content:
                '{"summary":"ok","keyPoints":["point"],"explanation":"```txt\\ndone\\n```"}',
            },
            done: true,
          })}\n`,
          {
            status: 200,
            headers: { 'content-type': 'application/x-ndjson' },
          }
        );
      }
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
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = createAiAPI();
    const done = new Promise<void>((resolve, reject) => {
      api.streamAiTask('Question?', event => {
        if (event.type === 'done') {
          resolve();
        }
        if (event.type === 'error') {
          reject(new Error(event.error.message ?? event.error.code));
        }
      });
    });
    await done;

    const chatCall = fetchMock.mock.calls.find(([url]) => {
      return url === 'http://localhost:11434/api/chat';
    });
    const body = JSON.parse(String(chatCall?.[1]?.body)) as {
      think?: unknown;
    };
    expect(body.think).toBe(true);
  });

  it('does not fallback to one-shot when openai stream fails with 429', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: {
        openai: 'byok',
      },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const fetchMock = vi.fn(async (url: unknown) => {
      if (
        typeof url === 'string' &&
        url.startsWith('https://api.openai.com/v1/chat/completions')
      ) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'quota',
              code: 'insufficient_quota',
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

    const api = createAiAPI();
    await expect(api.executeAiTask('Question?')).rejects.toMatchObject({
      code: 'retryable',
    });
    const chatCalls = fetchMock.mock.calls.filter(call => {
      const url = call[0];
      return (
        typeof url === 'string' &&
        url.startsWith('https://api.openai.com/v1/chat/completions')
      );
    });
    expect(chatCalls).toHaveLength(1);
  });
});
