/** 中文：通过本机 Aliyun Mock 与 Qdrant 验证检索等待边界及计费收口。 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Document } from '@langchain/core/documents';
import { QdrantVectorStore } from '@langchain/qdrant';

import { DefaultContextAssembler } from '../../context/DefaultContextAssembler';
import { createEmbeddingProviderRegistry } from 'preload/ai/request/embedding/embeddingProviderRegistry';
import { createOpenAiCompatibleEmbeddingAdapter } from 'preload/ai/request/embedding/openAiCompatibleEmbeddingAdapter';
import { createGenerateEmbeddingInternal } from 'preload/ai/request/aiGenerateEmbedding';
import type { EmbeddingProvider } from '../../contracts/EmbeddingProvider';
import type { MemoryProvider } from '../../contracts/MemoryProvider';
import { EmbeddingProviderEmbeddings } from '../langchain/EmbeddingProviderEmbeddings';
import {
  LangChainMemoryProvider,
  type LangChainVectorFilter,
  type LangChainVectorStore,
} from '../LangChainMemoryProvider';

const QDRANT_URL = process.env.QDRANT_URL;
const MOCK_EMBEDDING_BASE_URL =
  process.env.MOCK_EMBEDDING_BASE_URL ??
  'http://127.0.0.1:8788/mock/dashscope/compatible-mode/v1';
const COLLECTION = `test-aliyun-mock-qdrant-${Date.now()}`;
const describeWithServices =
  QDRANT_URL && process.env.MOCK_EMBEDDING_BASE_URL ? describe : describe.skip;

/** 中文：返回格式正确的控制面 Mock 响应，不包含真实用户或余额数据。 */
const jsonResponse = (
  /** 中文：本次控制面 Mock 响应的 HTTP 状态码。 */
  status: number,
  /** 中文：本次控制面 Mock 返回的 JSON 数据。 */
  payload: unknown
): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** 中文：为集合写入准备稳定向量，避免将随机 Mock 向量当成语义评测。 */
const createFixtureEmbedding = (dimension: number): EmbeddingProvider => ({
  embed: async text => {
    const vector = new Array(dimension).fill(0) as number[];
    for (let index = 0; index < text.length; index += 1) {
      vector[index % dimension] += text.charCodeAt(index) / 1000;
    }
    const magnitude =
      Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
    return vector.map(value => value / magnitude);
  },
  embedMany: async texts =>
    Promise.all(texts.map(text => createFixtureEmbedding(dimension).embed(text))),
});

describeWithServices('Aliyun Mock + real Qdrant retrieval', () => {
  afterAll(async () => {
    if (!QDRANT_URL) return;
    await fetch(`${QDRANT_URL}/collections/${COLLECTION}`, {
      method: 'DELETE',
    }).catch(() => undefined);
  });

  it('serially measures full retrieval, timeout fallback, late settlement and provider failure', async () => {
    const dimension = 1536;
    const seedEmbeddings = new EmbeddingProviderEmbeddings(
      createFixtureEmbedding(dimension)
    );
    const vectorStore = await QdrantVectorStore.fromExistingCollection(
      seedEmbeddings,
      {
        url: QDRANT_URL as string,
        collectionName: COLLECTION,
      }
    );
    await vectorStore.addDocuments([
      new Document({
        pageContent: '目标知识库中的检索样本文档。',
        metadata: { id: 'target-doc', knowledgeBaseId: 'kb-target' },
      }),
      new Document({
        pageContent: '其他知识库中的隔离样本文档。',
        metadata: { id: 'other-doc', knowledgeBaseId: 'kb-other' },
      }),
    ]);

    const registry = createEmbeddingProviderRegistry({
      providerRegistrations: [
        {
          providerId: 'aliyun-mock',
          entry: {
            adapter: createOpenAiCompatibleEmbeddingAdapter('aliyun-mock'),
          },
        },
      ],
    });
    const requestRoute = {
      domain: 'embedding' as const,
      providerId: 'aliyun-mock',
      source: 'server' as const,
      model: 'text-embedding-v4-mock',
      baseUrl: MOCK_EMBEDDING_BASE_URL,
      selectionKey: 'embedding:aliyun-mock:server:text-embedding-v4-mock',
      fallbackReason: null,
    };
    const generateEmbedding = createGenerateEmbeddingInternal({
      reserveApiBaseUrl: 'http://control.mock',
      authStore: {
        getSnapshot: () => ({
          status: 'authenticated',
          userId: 'test-user',
          sessionId: 'test-session',
          deviceId: 'device-test',
          accessTokenExpiresAt: Date.now() + 60_000,
          lastAuthAt: Date.now(),
        }),
        getTokenState: () => ({ accessToken: 'test-token' }),
      } as never,
      embeddingProviderRegistry: registry,
    });
    const queryEmbeddings: EmbeddingProvider = {
      embed: async text =>
        (await generateEmbedding({ route: requestRoute, text })).embedding,
      embedMany: async texts =>
        Promise.all(
          texts.map(async text =>
            (await generateEmbedding({ route: requestRoute, text })).embedding
          )
        ),
    };
    const qdrantDurations: number[] = [];
    const measuredVectorStore: LangChainVectorStore = {
      similaritySearch: async (query, topK, filter) => {
        const startedAt = performance.now();
        const result = await vectorStore.similaritySearch(
          query,
          topK,
          filter as Parameters<typeof vectorStore.similaritySearch>[2]
        );
        qdrantDurations.push(performance.now() - startedAt);
        return result;
      },
      similaritySearchByVector: async (
        vector: number[],
        topK: number,
        filter?: LangChainVectorFilter
      ) => {
        const startedAt = performance.now();
        const result = await vectorStore.similaritySearchVectorWithScore(
          vector,
          topK,
          filter as Parameters<typeof vectorStore.similaritySearchVectorWithScore>[2]
        );
        qdrantDurations.push(performance.now() - startedAt);
        return result.map(([document]) => document);
      },
      addDocuments: documents => vectorStore.addDocuments(documents),
    };
    const baseMemoryProvider = new LangChainMemoryProvider({
      vectorStore: measuredVectorStore,
      embeddingProvider: queryEmbeddings,
    });
    const pendingSearches: Array<ReturnType<MemoryProvider['search']>> = [];
    /** 中文：记录底层检索从启动到最终完成的总时长，包含 UI 超时后的尾部处理。 */
    const searchCompletionDurations: number[] = [];
    let scenarioStartedAt = 0;
    const memoryProvider: MemoryProvider = {
      search: input => {
        const pending = baseMemoryProvider.search(input);
        pendingSearches.push(pending);
        void pending.then(
          () => searchCompletionDurations.push(performance.now() - scenarioStartedAt),
          () => searchCompletionDurations.push(performance.now() - scenarioStartedAt)
        );
        return pending;
      },
      write: input => baseMemoryProvider.write(input),
    };

    type Scenario = {
      /** 中文：场景名称只写入测试报告，不携带用户问题正文。 */
      name: 'normal' | 'near-timeout' | 'late' | 'provider-failure';
      /** 中文：转发到本机 Mock Provider 前增加的可控延迟。 */
      addedProviderDelayMs: number;
      /** 中文：授权返回的 Mock Endpoint，可用于安全注入 404 故障。 */
      providerBaseUrl: string;
      /** 中文：预期长期检索是否及时进入当前 AI 上下文。 */
      expectContext: boolean;
      /** 中文：预期 Provider 执行的公共结束原因。 */
      expectedFinishReason: 'success' | 'failed';
    };
    const scenarios: Scenario[] = [
      {
        name: 'normal',
        addedProviderDelayMs: 0,
        providerBaseUrl: MOCK_EMBEDDING_BASE_URL,
        expectContext: true,
        expectedFinishReason: 'success',
      },
      {
        name: 'near-timeout',
        addedProviderDelayMs: 900,
        providerBaseUrl: MOCK_EMBEDDING_BASE_URL,
        expectContext: true,
        expectedFinishReason: 'success',
      },
      {
        name: 'late',
        addedProviderDelayMs: 1600,
        providerBaseUrl: MOCK_EMBEDDING_BASE_URL,
        expectContext: false,
        expectedFinishReason: 'success',
      },
      {
        name: 'provider-failure',
        addedProviderDelayMs: 0,
        providerBaseUrl: `${MOCK_EMBEDDING_BASE_URL}/missing-route`,
        expectContext: false,
        expectedFinishReason: 'failed',
      },
    ];
    const requests: Array<{
      /** 中文：请求相对路径，用于核对控制面调用次数。 */
      path: string;
      /** 中文：已解析请求体，仅保留测试断言需要的非敏感字段。 */
      body: Record<string, unknown>;
    }> = [];
    const providerDurations: number[] = [];
    /** 中文：记录协议请求中实际选择的模型 ID，不保存问题文本。 */
    const providerModels: string[] = [];
    const originalFetch = globalThis.fetch.bind(globalThis);
    let currentScenario = scenarios[0] as Scenario;
    let currentIntentId = '';

    vi.stubGlobal(
      'fetch',
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        if (url.startsWith('http://control.mock/')) {
          const path = new URL(url).pathname;
          const body = init?.body
            ? (JSON.parse(String(init.body)) as Record<string, unknown>)
            : {};
          requests.push({ path, body });
          if (path.endsWith('/usage/reserve')) {
            currentIntentId = `intent-${currentScenario.name}`;
            return jsonResponse(200, {
              usageIntentId: currentIntentId,
              traceId: `trace-${currentScenario.name}`,
              reservedAmount: 200,
              effectiveExpiresInSeconds: 300,
            });
          }
          if (path.endsWith('/egress/authorize')) {
            return jsonResponse(200, {
              usageIntentId: currentIntentId,
              traceId: `trace-${currentScenario.name}`,
              egressTicket: `ticket-${currentScenario.name}`,
              nonce: `nonce-${currentScenario.name}`,
              expiresAt: new Date(Date.now() + 30_000).toISOString(),
              binding: {
                provider: 'aliyun-mock',
                method: 'POST',
                path: '/embeddings',
                endpoint: currentScenario.providerBaseUrl,
                hash: `hash-${currentScenario.name}`,
                providerType: 'EMBEDDING',
                providerId: 'aliyun-mock',
                operation: 'generate_embedding',
                requestDigest: `digest-v1:${currentScenario.name}`,
              },
              providerAuth: {
                delivery: 'headers',
                headers: {
                  Authorization: 'Bearer local-mock',
                  'x-egress-ticket': `ticket-${currentScenario.name}`,
                },
              },
            });
          }
          if (path.endsWith('/egress/report')) {
            return jsonResponse(200, { accepted: true });
          }
          if (path.endsWith('/usage/settle')) {
            return jsonResponse(200, {
              usageIntentId: currentIntentId,
              settledAmount: 1,
              balance: 999,
            });
          }
          return jsonResponse(404, { error: { code: 'unknown_mock_control' } });
        }

        if (url.startsWith(MOCK_EMBEDDING_BASE_URL)) {
          const providerStartedAt = performance.now();
          if (init?.body) {
            const providerBody = JSON.parse(String(init.body)) as { model?: unknown };
            providerModels.push(
              typeof providerBody.model === 'string' ? providerBody.model : ''
            );
          }
          if (currentScenario.addedProviderDelayMs > 0) {
            await new Promise(resolve =>
              setTimeout(resolve, currentScenario.addedProviderDelayMs)
            );
          }
          const response = await originalFetch(input, init);
          providerDurations.push(performance.now() - providerStartedAt);
          return response;
        }
        return originalFetch(input, init);
      }
    );

    try {
      const assembler = new DefaultContextAssembler();
      const observations: Array<{
        /** 中文：测试场景名称。 */
        name: Scenario['name'];
        /** 中文：界面等待到上下文构造结束的耗时。 */
        contextWaitMs: number;
        /** 中文：Provider 延迟到最终结果可用的完整耗时。 */
        retrievalCompleteMs: number;
        /** 中文：本机 Mock Provider HTTP 请求耗时，包含显式注入的延迟。 */
        embeddingMs?: number;
        /** 中文：为贴近截止线和超时场景加入的测试延迟。 */
        injectedDelayMs: number;
        /** 中文：Qdrant 本地向量查询耗时。 */
        qdrantMs?: number;
        /** 中文：当前回答是否及时包含目标知识库上下文。 */
        contextIncluded: boolean;
      }> = [];
      let requestOffset = 0;
      let providerOffset = 0;
      let qdrantOffset = 0;
      let completionOffset = 0;

      for (const scenario of scenarios) {
        currentScenario = scenario;
        const startedAt = performance.now();
        scenarioStartedAt = startedAt;
        const resultPromise = assembler.assembleStructured({
          question: '本地 Mock 检索验证问题',
          shortTermEntries: [],
          memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 0,
          longTermTopK: 5,
          knowledgeBaseIds: ['kb-target'],
          metadata: {
            requestId: observations.length + 1,
            longTermTimeoutMs: 1500,
          },
        });
        const context = await resultPromise;
        const contextWaitMs = performance.now() - startedAt;
        if (scenario.name === 'late') {
          expect(context.context).toBeUndefined();
          await pendingSearches[pendingSearches.length - 1];
        } else if (scenario.expectContext) {
          expect(context.context).toContain('目标知识库中的检索样本文档。');
        } else {
          expect(context.context).toBeUndefined();
        }

        const currentRequests = requests.slice(requestOffset);
        const currentReports = currentRequests.filter(({ path }) =>
          path.endsWith('/egress/report')
        );
        const currentSettles = currentRequests.filter(({ path }) =>
          path.endsWith('/usage/settle')
        );
        const currentProviders = providerDurations.slice(providerOffset);
        expect(currentProviders).toHaveLength(1);
        expect(providerModels.slice(providerOffset)).toEqual([
          'text-embedding-v4-mock',
        ]);
        expect(currentRequests.filter(({ path }) => path.endsWith('/usage/reserve'))).toHaveLength(1);
        expect(currentRequests.filter(({ path }) => path.endsWith('/egress/authorize'))).toHaveLength(1);
        await vi.waitFor(() => {
          expect(requests.slice(requestOffset).filter(({ path }) => path.endsWith('/egress/report'))).toHaveLength(1);
          expect(requests.slice(requestOffset).filter(({ path }) => path.endsWith('/usage/settle'))).toHaveLength(1);
        });
        expect(currentReports).toHaveLength(1);
        expect(currentSettles).toHaveLength(1);
        expect(currentReports[0]?.body).toMatchObject({
          providerId: 'aliyun-mock',
          finishReason: scenario.expectedFinishReason,
        });
        if (scenario.expectedFinishReason === 'success') {
          expect(currentReports[0]?.body.usage).toMatchObject({ unit: 'token' });
          expect(
            (currentReports[0]?.body.usage as { quantity?: number }).quantity
          ).toBeGreaterThan(0);
        } else {
          expect(currentReports[0]?.body).toMatchObject({
            failurePhase: 'provider_call',
          });
        }
        expect(currentSettles[0]?.body).toMatchObject({
          usageIntentId: `intent-${scenario.name}`,
          finishReason: scenario.expectedFinishReason,
        });

        const qdrantMs = qdrantDurations[qdrantOffset];
        const retrievalCompleteMs = searchCompletionDurations[completionOffset];
        expect(retrievalCompleteMs).toBeTypeOf('number');
        observations.push({
          name: scenario.name,
          contextWaitMs: Math.round(contextWaitMs),
          retrievalCompleteMs: Math.round(retrievalCompleteMs as number),
          embeddingMs: Math.round(currentProviders[0] as number),
          injectedDelayMs: scenario.addedProviderDelayMs,
          ...(qdrantMs === undefined ? {} : { qdrantMs: Math.round(qdrantMs) }),
          contextIncluded: context.context?.includes('目标知识库中的检索样本文档。') ?? false,
        });
        requestOffset = requests.length;
        providerOffset = providerDurations.length;
        qdrantOffset = qdrantDurations.length;
        completionOffset = searchCompletionDurations.length;
      }

      process.stdout.write(`aliyun-mock-qdrant ${JSON.stringify(observations)}\n`);
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  }, 30_000);
});
