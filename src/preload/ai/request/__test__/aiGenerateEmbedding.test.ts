import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import { createEgressRequestDigest } from '../../egress/aiEgressDigest';
import {
  createGenerateEmbeddingInternal,
  createGenerateEmbeddingsInternal,
} from '../aiGenerateEmbedding';
import { executeEmbeddingProviderCall } from '../aiGenerateEmbeddingProvider';
import { createAiCapabilityRuntime } from '../../aiCapabilityRuntime';
import { boundedMemorySearch } from 'lib/memory/context/boundedMemorySearch';

let invokeMock: ReturnType<typeof vi.fn>;
/** 中文：所有 Embedding 测试请求共用显式注入的协议 Registry。 */
const embeddingProviderRegistry =
  createAiCapabilityRuntime().embeddingProviderRegistry;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const jsonResponse = (status: number, payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const createAuthStore = () =>
  ({
    getSnapshot: () => ({
      status: 'authenticated',
      userId: 'user-1',
      sessionId: 'session-1',
      deviceId: 'device-1',
      accessTokenExpiresAt: Date.now() + 60_000,
      lastAuthAt: Date.now(),
    }),
    getTokenState: () => ({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      accessTokenExpiresAt: Date.now() + 60_000,
    }),
  }) as never;

/** 中文：模拟运行时根 API 为 requestKey 注入的取消信号参数。 */
const executeWithSignal = <TInput, TResult>(
  execute: (input: TInput) => Promise<TResult>,
  input: TInput,
  signal: AbortSignal
): Promise<TResult> =>
  (
    execute as unknown as (
      request: TInput,
      cancelSignal: AbortSignal
    ) => Promise<TResult>
  )(input, signal);

/** 中文：构造测试使用的完整 Embedding 请求路由，模拟设置层冻结后的输入。 */
const createEmbeddingRoute = (
  /** 中文：覆盖默认 Provider、来源、模型或地址的路由字段。 */
  overrides: Partial<EmbeddingCapabilityRoute> = {}
): EmbeddingCapabilityRoute =>
  Object.freeze({
    /** 中文：本次请求所属的 Embedding 能力域。 */
    domain: 'embedding',
    /** 中文：本次请求使用的 Provider 标识。 */
    providerId: 'aliyun',
    /** 中文：本次请求使用 BYOK 直连还是 Server 计费来源。 */
    source: 'byok',
    /** 中文：本次请求使用的 Embedding 模型。 */
    model: 'text-embedding-v4',
    /** 中文：BYOK 请求从指定安全档案读取密钥。 */
    secretsProfileId: 'default',
    /** 中文：BYOK 请求从指定安全凭据读取密钥。 */
    credentialId: 'default',
    /** 中文：本次请求使用的 Provider 基础地址。 */
    baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
    /** 中文：本次选择的稳定关联键。 */
    selectionKey: 'embedding:aliyun:byok:text-embedding-v4',
    /** 中文：设置层没有对本次路由做自动修正。 */
    fallbackReason: null,
    ...overrides,
  });

describe('createGenerateEmbeddingInternal', () => {
  beforeEach(() => {
    invokeMock = vi.fn(async (channel: string) => {
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        return {
          apiKey: 'aliyun-byok-key',
          baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        };
      }
      return undefined;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each(['success', 'failed'] as const)('面试停止等待后 Server Embedding 迟到%s仍收口，且不重复出站', async outcome => {
    let releaseProvider!: (response: Response) => void;
    const requests: Array<{ url: string; body?: unknown }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
      requests.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.endsWith('/usage/reserve')) return jsonResponse(200, { usageIntentId: 'intent-late', traceId: 'trace-late' });
      if (url.endsWith('/egress/authorize')) return jsonResponse(200, {
        usageIntentId: 'intent-late', traceId: 'trace-late', egressTicket: 'ticket-late', nonce: 'nonce-late', expiresAt: new Date(Date.now() + 30000).toISOString(),
        binding: { provider: 'aliyun', method: 'POST', path: '/services/embeddings/text-embedding/text-embedding', endpoint: 'https://dashscope.aliyuncs.com/api/v1', hash: 'hash', providerType: 'EMBEDDING', providerId: 'aliyun', operation: 'generate_embedding', requestDigest: 'digest-v1:late' },
        providerAuth: { delivery: 'headers', headers: { Authorization: 'Bearer mock' } },
      });
      if (url.includes('dashscope.aliyuncs.com')) return new Promise(resolve => { releaseProvider = resolve; });
      if (url.endsWith('/egress/report')) return jsonResponse(200, { accepted: true });
      if (url.endsWith('/usage/settle')) return jsonResponse(200, { usageIntentId: 'intent-late', settledAmount: 1, balance: 99 });
      return jsonResponse(500, { error: { code: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generate = createGenerateEmbeddingInternal({ reserveApiBaseUrl: 'http://localhost:8787', authStore: createAuthStore(), embeddingProviderRegistry });
    const underlying = generate({ route: createEmbeddingRoute({ source: 'server' }), text: '计费测试' });
    await vi.waitFor(() => expect(releaseProvider).toBeTypeOf('function'));
    await expect(boundedMemorySearch(underlying, 5)).rejects.toThrow('memory_search_timeout');
    releaseProvider(outcome === 'success'
      ? jsonResponse(200, { output: { embeddings: [{ embedding: [0.5, 0.6], text_index: 0 }] }, usage: { prompt_tokens: 8, total_tokens: 8 } })
      : jsonResponse(500, { code: 'InternalError', message: 'mock failure' }));
    if (outcome === 'success') await expect(underlying).resolves.toMatchObject({ embedding: [0.5, 0.6] });
    else await expect(underlying).rejects.toBeDefined();
    await vi.waitFor(() => expect(requests.filter(item => item.url.endsWith('/usage/settle'))).toHaveLength(1));
    expect(requests.filter(item => item.url.includes('dashscope.aliyuncs.com'))).toHaveLength(1);
    expect(requests.filter(item => item.url.endsWith('/usage/reserve'))).toHaveLength(1);
    expect(requests.filter(item => item.url.endsWith('/egress/report'))).toHaveLength(1);
    expect(requests.filter(item => item.url.endsWith('/usage/cancel'))).toHaveLength(0);
    if (outcome === 'success') {
      const report = requests.find(item => item.url.endsWith('/egress/report'))?.body as { usage?: { quantity?: number } };
      expect(report.usage?.quantity).toBe(8);
      const settle = requests.find(item => item.url.endsWith('/usage/settle'))?.body as { usageIntentId?: string; finishReason?: string };
      expect(settle.usageIntentId).toBe('intent-late');
      expect(settle.finishReason).toBe('success');
    } else {
      const settle = requests.find(item => item.url.endsWith('/usage/settle'))?.body as { failurePhase?: string; finishReason?: string };
      expect(settle).toMatchObject({ finishReason: 'failed', failurePhase: 'provider_call' });
    }
  });

  it('串行测量 Server Mock 低延迟、临界及迟到响应，同时保持单次结算', async () => {
    const observations: Array<{ providerMs: number; controlMs: number; waitMs: number; timedOut: boolean; completeMs: number }> = [];
    for (const { providerMs, controlMs } of [{ providerMs: 100, controlMs: 0 }, { providerMs: 800, controlMs: 200 }, { providerMs: 1800, controlMs: 0 }]) {
      const requests: string[] = [];
      vi.stubGlobal('fetch', vi.fn(async (url: string): Promise<Response> => {
        requests.push(url);
        if (url.endsWith('/usage/reserve')) {
          if (controlMs) await new Promise(resolve => setTimeout(resolve, controlMs));
          return jsonResponse(200, { usageIntentId: `intent-${providerMs}`, traceId: `trace-${providerMs}` });
        }
        if (url.endsWith('/egress/authorize')) {
          if (controlMs) await new Promise(resolve => setTimeout(resolve, controlMs));
          return jsonResponse(200, {
          usageIntentId: `intent-${providerMs}`, traceId: `trace-${providerMs}`, egressTicket: `ticket-${providerMs}`, nonce: `nonce-${providerMs}`, expiresAt: new Date(Date.now() + 30000).toISOString(),
          binding: { provider: 'aliyun', method: 'POST', path: '/services/embeddings/text-embedding/text-embedding', endpoint: 'https://dashscope.aliyuncs.com/api/v1', hash: 'hash', providerType: 'EMBEDDING', providerId: 'aliyun', operation: 'generate_embedding', requestDigest: 'digest-v1:latency' },
          providerAuth: { delivery: 'headers', headers: { Authorization: 'Bearer mock' } },
          });
        }
        if (url.includes('dashscope.aliyuncs.com')) {
          await new Promise(resolve => setTimeout(resolve, providerMs));
          return jsonResponse(200, { output: { embeddings: [{ embedding: [0.5, 0.6], text_index: 0 }] }, usage: { prompt_tokens: 8, total_tokens: 8 } });
        }
        if (url.endsWith('/egress/report')) return jsonResponse(200, { accepted: true });
        if (url.endsWith('/usage/settle')) return jsonResponse(200, { usageIntentId: `intent-${providerMs}`, settledAmount: 1, balance: 99 });
        return jsonResponse(500, { error: { code: 'unexpected' } });
      }));
      const generate = createGenerateEmbeddingInternal({ reserveApiBaseUrl: 'http://localhost:8787', authStore: createAuthStore(), embeddingProviderRegistry });
      const start = performance.now();
      const underlying = generate({ route: createEmbeddingRoute({ source: 'server' }), text: '模拟检索问题' });
      let timedOut = false;
      try { await boundedMemorySearch(underlying, 1500); } catch (error) {
        expect(error).toMatchObject({ message: 'memory_search_timeout' });
        timedOut = true;
      }
      const waitMs = performance.now() - start;
      await underlying;
      const completeMs = performance.now() - start;
      await vi.waitFor(() => expect(requests.filter(url => url.endsWith('/usage/settle'))).toHaveLength(1));
      expect(requests.filter(url => url.includes('dashscope.aliyuncs.com'))).toHaveLength(1);
      expect(timedOut).toBe(providerMs + 2 * controlMs > 1500);
      observations.push({ providerMs, controlMs, waitMs: Math.round(waitMs), timedOut, completeMs: Math.round(completeMs) });
    }
    process.stdout.write(`embedding-mock-latency ${JSON.stringify(observations)}\n`);
  }, 15000);

  it('runs aliyun byok embedding without reserve/authorize/settle', async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      jsonResponse(200, {
        output: {
          embeddings: [{ embedding: [0.1, 0.2, 0.3], text_index: 0 }],
        },
        usage: { prompt_tokens: 12, total_tokens: 12 },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    const result = await generateEmbedding({
      route: createEmbeddingRoute(),
      text: 'hello embedding',
    });

    expect(result.embedding).toEqual([0.1, 0.2, 0.3]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding'
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer aliyun-byok-key',
      }),
    });
  });

  it('按 Route 冻结的凭据引用从安全存储读取 BYOK 密钥', async () => {
    invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        expect(args).toEqual([
          'aliyun',
          'default',
          'https://dashscope.aliyuncs.com/api/v1',
          'default',
        ]);
        return {
          apiKey: 'secure-aliyun-key',
          baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        };
      }
      return undefined;
    });
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer secure-aliyun-key',
      });
      return jsonResponse(200, {
        output: { embeddings: [{ embedding: [0.2, 0.3], text_index: 0 }] },
        usage: { prompt_tokens: 2, total_tokens: 2 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    await expect(
      generateEmbedding({
        route: createEmbeddingRoute(),
        text: 'secure embedding request',
      })
    ).resolves.toMatchObject({ embedding: [0.2, 0.3] });
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'aliyun',
      'default',
      'https://dashscope.aliyuncs.com/api/v1',
      'default'
    );
  });

  it('Embedding 请求使用冻结凭据自己的地址而不是 Provider 全局地址', async () => {
    invokeMock = vi.fn(async (channel: string, ..._args: unknown[]) => {
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        return {
          apiKey: 'credential-specific-key',
          baseUrl: 'https://credential-specific.example/api/v1',
        };
      }
      return undefined;
    });
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse(200, {
        output: { embeddings: [{ embedding: [0.3, 0.4], text_index: 0 }] },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    await expect(
      generateEmbedding({
        route: createEmbeddingRoute({
          baseUrl: 'https://provider-global.example/api/v1',
        }),
        text: 'credential-specific endpoint',
      })
    ).resolves.toMatchObject({ embedding: [0.3, 0.4] });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://credential-specific.example/api/v1/services/embeddings/text-embedding/text-embedding'
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: expect.objectContaining({
        Authorization: 'Bearer credential-specific-key',
      }),
    });
  });

  it('请求只使用 Binding 冻结的凭据档案和 key，不跟随后续活动选择变化', async () => {
    invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        if (args[1] === 'key-A' && args[3] === 'profile-A') {
          return {
            apiKey: 'frozen-credential-A',
            baseUrl: 'https://credential-a.example/api/v1',
          };
        }
        return {
          apiKey: 'newly-active-credential-B',
          baseUrl: 'https://credential-b.example/api/v1',
        };
      }
      return undefined;
    });
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer frozen-credential-A',
      });
      return jsonResponse(200, {
        output: { embeddings: [{ embedding: [0.4, 0.5], text_index: 0 }] },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });
    const frozenRoute = {
      ...createEmbeddingRoute(),
      /** 中文：Binding 冻结的安全凭据档案 ID。 */
      secretsProfileId: 'profile-A',
      /** 中文：Binding 冻结的安全存储凭据 ID。 */
      credentialId: 'key-A',
    } as EmbeddingCapabilityRoute;

    await expect(
      generateEmbedding({ route: frozenRoute, text: 'frozen route' })
    ).resolves.toMatchObject({ embedding: [0.4, 0.5] });

    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'aliyun',
      'key-A',
      'https://dashscope.aliyuncs.com/api/v1',
      'profile-A'
    );
    expect(invokeMock).not.toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId,
      expect.anything(),
      expect.anything()
    );
  });

  it('在请求开始时复制并冻结 Route，等待凭据期间的外部改写不影响本次请求', async () => {
    const route = { ...createEmbeddingRoute() };
    invokeMock = vi.fn(async (channel: string) => {
      if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
        route.model = 'changed-model';
        route.baseUrl = 'https://changed.example/v1';
        return {
          apiKey: 'secure-aliyun-key',
          baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        };
      }
      return undefined;
    });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe(
        'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding'
      );
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer secure-aliyun-key',
      });
      return jsonResponse(200, {
        output: { embeddings: [{ embedding: [0.25, 0.35], text_index: 0 }] },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    await expect(
      generateEmbedding({ route, text: 'route snapshot' })
    ).resolves.toMatchObject({ embedding: [0.25, 0.35] });
  });

  it('runs server embedding with reserve -> authorize -> report -> settle', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.endsWith('/usage/reserve')) {
        return jsonResponse(200, {
          usageIntentId: 'intent-1',
          traceId: 'trace-1',
        });
      }
      if (url.endsWith('/egress/authorize')) {
        return jsonResponse(200, {
          usageIntentId: 'intent-1',
          traceId: 'trace-1',
          egressTicket: 'ticket-1',
          nonce: 'nonce-1',
          expiresAt: new Date(Date.now() + 30_000).toISOString(),
          binding: {
            provider: 'aliyun',
            method: 'POST',
            path: '/services/embeddings/text-embedding/text-embedding',
            endpoint: 'https://dashscope.aliyuncs.com/api/v1',
            hash: 'binding-hash-1',
            providerType: 'EMBEDDING',
            providerId: 'aliyun',
            operation: 'generate_embedding',
            requestDigest: 'digest-v1:embedding',
          },
          providerAuth: {
            delivery: 'headers',
            headers: {
              Authorization: 'Bearer st-token',
            },
          },
        });
      }
      if (url === 'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding') {
        return jsonResponse(200, {
          output: {
            embeddings: [{ embedding: [0.5, 0.6], text_index: 0 }],
          },
          usage: { prompt_tokens: 8, total_tokens: 8 },
        });
      }
      if (url.endsWith('/egress/report')) {
        return jsonResponse(200, { accepted: true });
      }
      if (url.endsWith('/usage/settle')) {
        return jsonResponse(200, {
          usageIntentId: 'intent-1',
          settledAmount: 1,
          balance: 99,
        });
      }
      return jsonResponse(500, { error: { code: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    const result = await generateEmbedding({
      route: createEmbeddingRoute({
        /** 中文：本次测试走 Server 计费来源。 */
        source: 'server',
      }),
      text: 'server embedding request',
    });

    expect(result.embedding).toEqual([0.5, 0.6]);
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
        'http://localhost:8787/usage/reserve',
        'http://localhost:8787/egress/authorize',
        'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding',
        'http://localhost:8787/egress/report',
        'http://localhost:8787/usage/settle',
      ]);
    });
    const reportBody = JSON.parse(
      String(fetchMock.mock.calls[3]?.[1]?.body)
    ) as { usage?: { quantity?: number } };
    expect(reportBody.usage?.quantity).toBe(8);
    const authorizeBody = JSON.parse(
      String(fetchMock.mock.calls[1]?.[1]?.body)
    ) as { requestDigest?: string };
    expect(authorizeBody.requestDigest).toBe(
      createEgressRequestDigest({
        usageIntentId: 'intent-1',
        providerType: 'EMBEDDING',
        providerId: 'aliyun',
        operation: 'generate_embedding',
        model: 'text-embedding-v4',
        apiUrl: 'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding',
        question: 'server embedding request',
      })
    );
  });

  it('uses the shared control-plane client for server embedding control-plane calls', async () => {
    const controlPlaneClient = {
      request: vi.fn(async ({ execute }) =>
        execute({
          headers: {
            Authorization: 'Bearer shared-token',
            'x-device-id': 'device-1',
          },
          attempt: 1,
        })
      ),
    };
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.endsWith('/usage/reserve')) {
        return jsonResponse(200, {
          usageIntentId: 'intent-2',
          traceId: 'trace-2',
        });
      }
      if (url.endsWith('/egress/authorize')) {
        return jsonResponse(200, {
          egressTicket: 'ticket-2',
          nonce: 'nonce-2',
          expiresAt: new Date(Date.now() + 30_000).toISOString(),
          binding: {
            provider: 'aliyun',
            method: 'POST',
            path: '/services/embeddings/text-embedding/text-embedding',
            endpoint: 'https://dashscope.aliyuncs.com/api/v1',
            hash: 'binding-hash-2',
            providerType: 'EMBEDDING',
            providerId: 'aliyun',
            operation: 'generate_embedding',
            requestDigest: 'digest-v1:embedding',
          },
          providerAuth: {
            delivery: 'headers',
            headers: {
              Authorization: 'Bearer provider-token',
            },
          },
        });
      }
      if (url === 'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding') {
        return jsonResponse(200, {
          output: {
            embeddings: [{ embedding: [0.7, 0.8], text_index: 0 }],
          },
          usage: { prompt_tokens: 5, total_tokens: 5 },
        });
      }
      return jsonResponse(200, { ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      controlPlaneClient,
      embeddingProviderRegistry,
    });

    await generateEmbedding({
      route: createEmbeddingRoute({
        /** 中文：本次测试走 Server 计费来源。 */
        source: 'server',
      }),
      text: 'server embedding request',
    });

    await vi.waitFor(() => {
      expect(controlPlaneClient.request).toHaveBeenCalledTimes(4);
    });
    const reserveHeaders = fetchMock.mock.calls[0]?.[1]?.headers as
      | Record<string, string>
      | undefined;
    expect(reserveHeaders?.Authorization).toBe('Bearer shared-token');
  });

  it('rejects an unregistered embedding provider before sending a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    await expect(
      generateEmbedding({
        route: createEmbeddingRoute({
          /** 中文：测试未注册 Provider 必须在发请求前失败。 */
          providerId: 'volcengine',
          /** 中文：未注册 Provider 使用独立模型。 */
          model: 'embedding-model',
          /** 中文：未注册 Provider 使用独立地址。 */
          baseUrl: 'https://volcengine.example/v1',
          /** 中文：未注册 Provider 使用独立稳定选择键。 */
          selectionKey: 'embedding:volcengine:byok:embedding-model',
        }),
        text: 'unsupported provider',
      })
    ).rejects.toMatchObject({
      /** 中文：Registry 缺少 Adapter 必须返回统一配置错误，而不是裸协议异常。 */
      code: 'provider_not_configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps query authorization on the adapter-built endpoint', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(200, {
        output: { embeddings: [{ embedding: [0.9, 0.8], text_index: 0 }] },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      executeEmbeddingProviderCall({
        route: createEmbeddingRoute(),
        providerRegistry: embeddingProviderRegistry,
        text: 'query auth',
        baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        query: { token: 'temporary-token' },
      })
    ).resolves.toMatchObject({ value: { embedding: [0.9, 0.8] } });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding?token=temporary-token',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('通过公共执行核心保留 Embedding 批量请求语义', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      expect(url).toBe(
        'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding'
      );
      return jsonResponse(200, {
        output: {
          embeddings: [
            { embedding: [0.1, 0.2], text_index: 0 },
            { embedding: [0.3, 0.4], text_index: 1 },
          ],
        },
        usage: { prompt_tokens: 12, total_tokens: 12 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbeddings = createGenerateEmbeddingsInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    const result = await generateEmbeddings({
      route: createEmbeddingRoute(),
      /** 中文：一次业务批量操作交给 Provider 的全部文本。 */
      text: ['hello one', 'hello two'],
    });

    expect(result.embeddings).toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('在 Embedding Adapter 内保留 Ollama 空向量降级，不让其他 Provider 隐式降级', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue({ code: 'retryable' });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      executeEmbeddingProviderCall({
        route: createEmbeddingRoute({
          /** 中文：测试 Ollama 的现有空向量降级分支。 */
          providerId: 'ollama',
          /** 中文：Ollama 测试使用的模型。 */
          model: 'embeddinggemma',
          /** 中文：Ollama 测试使用的稳定选择键。 */
          selectionKey: 'embedding:ollama:byok:embeddinggemma',
        }),
        providerRegistry: embeddingProviderRegistry,
        text: 'ollama degradation',
        baseUrl: 'http://localhost:11434',
      })
    ).resolves.toMatchObject({
      /** 中文：保留现有记忆能力的空向量降级结果。 */
      value: { embedding: [] },
      /** 中文：公共计费生命周期仍能识别 Provider 失败终态。 */
      finishReason: 'failed',
      /** 中文：降级结果仍保留 Provider 错误分类。 */
      errorCode: 'retryable',
    });

    fetchMock.mockRejectedValue(new Error('embedding provider unavailable'));
    await expect(
      executeEmbeddingProviderCall({
        route: createEmbeddingRoute(),
        providerRegistry: embeddingProviderRegistry,
        text: 'aliyun failure',
        baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
      })
    ).rejects.toThrow('embedding provider unavailable');
  });

  it('aborts an embedding fetch when the common capability timeout expires', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      async (_url: string, init?: RequestInit): Promise<Response> =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });

    const pending = generateEmbedding({
      route: createEmbeddingRoute(),
      text: 'slow embedding',
      timeoutMs: 10,
    }).then(
      value => ({ value }),
      error => ({ error })
    );
    await vi.advanceTimersByTimeAsync(10);

    const result = await pending;
    expect(result).toMatchObject({
      error: {
        name: 'AbortError',
        __aiTimeout: true,
        timeoutMs: 10,
      },
    });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      signal: expect.objectContaining({ aborted: true }),
    });
  });

  it('propagates caller cancellation through BYOK Embedding to its provider', async () => {
    const controller = new AbortController();
    let resolveProvider!: (response: Response) => void;
    const fetchMock = vi.fn(
      async (_url: string, init?: RequestInit): Promise<Response> =>
        new Promise((resolve, reject) => {
          resolveProvider = resolve;
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('aborted', 'AbortError')),
            { once: true }
          );
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });
    const request = {
      route: createEmbeddingRoute(),
      text: 'cancel BYOK embedding',
    } as Parameters<typeof generateEmbedding>[0];
    const pending = executeWithSignal(
      generateEmbedding,
      request,
      controller.signal
    ).then(
      value => ({ value }),
      error => ({ error })
    );

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const providerSignal = fetchMock.mock.calls[0]?.[1]?.signal;
    controller.abort();
    await Promise.resolve();
    const providerWasAborted = providerSignal?.aborted === true;
    if (!providerWasAborted) {
      resolveProvider(
        jsonResponse(200, {
          output: { embeddings: [{ embedding: [0.1], text_index: 0 }] },
        })
      );
    }

    const result = await pending;
    expect(providerWasAborted).toBe(true);
    expect(result).toMatchObject({ error: { name: 'AbortError' } });
  });

  it('propagates caller cancellation through Server batch Embedding', async () => {
    const controller = new AbortController();
    let providerSignal: AbortSignal | null | undefined;
    let resolveProvider!: (response: Response) => void;
    const fetchMock = vi.fn(
      async (url: string, init?: RequestInit): Promise<Response> => {
        if (url.endsWith('/usage/reserve')) {
          return jsonResponse(200, {
            usageIntentId: 'cancel-intent',
            traceId: 'cancel-trace',
          });
        }
        if (url.endsWith('/egress/authorize')) {
          return jsonResponse(200, {
            usageIntentId: 'cancel-intent',
            traceId: 'cancel-trace',
            egressTicket: 'cancel-ticket',
            nonce: 'cancel-nonce',
            expiresAt: new Date(Date.now() + 30_000).toISOString(),
            binding: {
              provider: 'aliyun',
              method: 'POST',
              path: '/services/embeddings/text-embedding/text-embedding',
              endpoint: 'https://dashscope.aliyuncs.com/api/v1',
              hash: 'cancel-binding-hash',
              providerType: 'EMBEDDING',
              providerId: 'aliyun',
              operation: 'generate_embedding',
              requestDigest: 'digest-v1:cancel-embedding',
            },
            providerAuth: {
              delivery: 'headers',
              headers: { Authorization: 'Bearer server-token' },
            },
          });
        }
        if (url.includes('dashscope.aliyuncs.com')) {
          providerSignal = init?.signal;
          return new Promise((resolve, reject) => {
            resolveProvider = resolve;
            init?.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('aborted', 'AbortError')),
              { once: true }
            );
          });
        }
        if (url.endsWith('/egress/report')) {
          return jsonResponse(200, { accepted: true });
        }
        if (url.endsWith('/usage/settle')) {
          return jsonResponse(200, {
            usageIntentId: 'cancel-intent',
            settledAmount: 0,
            balance: 100,
          });
        }
        return jsonResponse(500, { error: { code: 'unexpected' } });
      }
    );
    vi.stubGlobal('fetch', fetchMock);
    const generateEmbeddings = createGenerateEmbeddingsInternal({
      reserveApiBaseUrl: 'http://localhost:8787',
      authStore: createAuthStore(),
      embeddingProviderRegistry,
    });
    const request = {
      route: createEmbeddingRoute({ source: 'server' }),
      text: ['cancel batch one', 'cancel batch two'],
    } as Parameters<typeof generateEmbeddings>[0];
    const pending = executeWithSignal(
      generateEmbeddings,
      request,
      controller.signal
    ).then(
      value => ({ value }),
      error => ({ error })
    );

    await vi.waitFor(() => expect(providerSignal).toBeInstanceOf(AbortSignal));
    controller.abort();
    await Promise.resolve();
    const providerWasAborted = providerSignal?.aborted === true;
    if (!providerWasAborted) {
      resolveProvider(
        jsonResponse(200, {
          output: {
            embeddings: [
              { embedding: [0.1], text_index: 0 },
              { embedding: [0.2], text_index: 1 },
            ],
          },
        })
      );
    }

    const result = await pending;
    expect(providerWasAborted).toBe(true);
    expect(result).toMatchObject({ error: { name: 'AbortError' } });
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/usage/settle'))).toHaveLength(1);
    });
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/egress/report'))).toHaveLength(1);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/usage/cancel'))).toHaveLength(0);
  });
});
