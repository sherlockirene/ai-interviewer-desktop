// Unit tests for AI streaming contract - cancellation and suppression.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AiProviderRequest } from 'lib/ai/types';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import {
  createAiAPIWithRuntimeProvider,
} from './aiApiTestHarness';
import { createAuthenticatedStore, createEgressAwareFetch, flushMicrotasks } from './aiAPI.stream.fixtures';
import {
  createTestAiBinding,
  createTransportTestProvider,
  withTestAiBinding,
} from './aiAPI.fixtures';
import { preloadLogger } from '../../logger';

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
        apiKey: 'sk-test',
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

describe('createAiAPI streaming contract - cancellation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('suppresses late stream events after unsubscribe', async () => {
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
            usageIntentId: 'intent-stream-2',
            traceId: 'trace-stream-2',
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
          balance: 88,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    let resolveAnswer:
      | ((value: { answer: { summary: string; keyPoints: string[]; explanation: string } }) => void)
      | undefined;
    const provider = {
      generateAnswer: vi.fn(
        async (_request: AiProviderRequest) =>
          await new Promise(resolve => {
            resolveAnswer = resolve;
          })
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never),
      { authStore }
    );
    const onEvent = vi.fn();
    const session = api.streamAiTask('Delayed?', onEvent);
    expect(session.cancelMode).toBe('hard');
    session.unsubscribe();
    resolveAnswer?.({
      answer: {
        summary: 'Delayed summary',
        keyPoints: ['Delayed key point'],
        explanation: 'Delayed explanation',
      },
    });
    await flushMicrotasks();

    expect(onEvent).not.toHaveBeenCalled();
  });

  it('cancel suppresses late stream events and triggers cancellation path', async () => {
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
            usageIntentId: 'intent-stream-3',
            traceId: 'trace-stream-3',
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
          balance: 77,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    let resolveAnswer:
      | ((value: { answer: { summary: string; keyPoints: string[]; explanation: string } }) => void)
      | undefined;
    const provider = {
      generateAnswer: vi.fn(
        async (_request: AiProviderRequest) =>
          await new Promise(resolve => {
            resolveAnswer = resolve;
          })
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(createTransportTestProvider(provider) as never),
      { authStore }
    );
    const onEvent = vi.fn();
    const session = api.streamAiTask('Cancellable?', onEvent);
    expect(session.cancelMode).toBe('hard');
    session.cancel();
    resolveAnswer?.({
      answer: {
        summary: 'Cancelled summary',
        keyPoints: ['Cancelled key point'],
        explanation: 'Cancelled explanation',
      },
    });
    await flushMicrotasks();

    expect(onEvent).not.toHaveBeenCalled();
  });

  it('logs abort cancellation as info instead of error', async () => {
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
            usageIntentId: 'intent-stream-abort',
            traceId: 'trace-stream-abort',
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
            balance: 77,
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
    let rejectAnswer: ((reason?: unknown) => void) | undefined;
    const provider = {
      generateAnswer: vi.fn(
        async (_request: AiProviderRequest) =>
          await new Promise((_resolve, reject) => {
            rejectAnswer = reject;
          })
      ),
    };
    const createRuntimeProvider = vi.fn().mockReturnValue(
      createTransportTestProvider(provider) as never
    );
    const errorSpy = vi
      .spyOn(preloadLogger, 'error')
      .mockImplementation(() => undefined);
    const infoSpy = vi
      .spyOn(preloadLogger, 'info')
      .mockImplementation(() => undefined);

    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      createRuntimeProvider,
      { authStore }
    );
    const onEvent = vi.fn();
    const session = api.streamAiTask('Abort me', onEvent);
    await flushMicrotasks();
    session.cancel();
    const abortError = new Error('BodyStreamBuffer was aborted');
    abortError.name = 'AbortError';
    rejectAnswer?.(abortError);
    await flushMicrotasks();

    expect(onEvent).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalledWith(
      '[ai] generate answer failed',
      expect.anything()
    );
    const abortedCall = infoSpy.mock.calls.find(
      call => call[0] === '[ai] generate answer aborted'
    );
    expect(abortedCall).toBeDefined();
    expect(abortedCall?.[1]).toMatchObject({
      reason: 'cancelled',
    });
  });

  it('cancels before preload registration so the Provider request never starts', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    const providerCall = vi.fn(async () => ({
      answer: {
        summary: 'should not start',
        keyPoints: ['blocked'],
        explanation: 'blocked',
      },
    }));
    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      vi.fn().mockReturnValue(
        createTransportTestProvider({ generateAnswer: providerCall }) as never
      ),
      { authStore: createAuthenticatedStore() }
    );
    const session = api.streamAiTask(
      {
        question: 'Cancel immediately',
        requestMeta: { scopeKey: 'answer:cancel-before-start' },
      },
      vi.fn()
    );

    session.cancel();
    await flushMicrotasks();

    expect(providerCall).not.toHaveBeenCalled();
  });

  it('propagates hard cancellation to the Provider AbortSignal after registration', async () => {
    invokeMock = vi.fn();
    mockSettings({
      aiProvider: 'openai',
      aiAvailableProviders: ['openai'],
      aiProviderSource: { openai: 'byok' },
      openAiApiKey: 'sk-test',
      openAiBaseUrl: 'https://api.openai.com/v1',
      openAiModel: 'gpt-4o-mini',
    }, createTestAiBinding('openai', 'gpt-4o-mini'));
    let resolveAnswer:
      | ((value: {
          answer: {
            summary: string;
            keyPoints: string[];
            explanation: string;
          };
        }) => void)
      | undefined;
    let signalProvider: (() => AbortSignal | undefined) | undefined;
    const provider = {
      generateAnswer: vi.fn(
        async () =>
          await new Promise(resolve => {
            resolveAnswer = resolve;
          })
      ),
    };
    const createRuntimeProvider = vi.fn().mockImplementation(
      (_config, nextSignalProvider) => {
        signalProvider = nextSignalProvider;
        return createTransportTestProvider(provider) as never;
      }
    );

    const { api } = createAiAPIWithRuntimeProvider(
      'openai',
      createRuntimeProvider,
      { authStore: createAuthenticatedStore() }
    );
    const session = api.streamAiTask(
      {
        question: 'Cancel after registration',
        requestMeta: { scopeKey: 'answer:cancel-after-registration' },
      },
      vi.fn()
    );
    await flushMicrotasks();

    expect(signalProvider?.()?.aborted).toBe(false);
    session.cancel();
    expect(signalProvider?.()?.aborted).toBe(true);

    resolveAnswer?.({
      answer: {
        summary: 'late',
        keyPoints: ['late'],
        explanation: 'late',
      },
    });
    await flushMicrotasks();
  });
});
