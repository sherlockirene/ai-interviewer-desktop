// 中文：验证 Embedding 可用性变化前后创建的依赖快照各自遵循创建时的路由。
// 中文：设置同步替换运行时依赖的行为由 interviewRuntime 集成测试覆盖。

import { beforeEach, describe, expect, it, vi } from 'vitest';

const createVectorStore = vi.fn();

vi.mock('renderer/application/runtime/factories/createVectorStore', () => ({
  createVectorStore: (...args: unknown[]) => createVectorStore(...args),
  resolveCollectionName: (...args: unknown[]) => `collection-${args.join('-')}`,
}));

import {
  createEmbeddingGuardedAssembler,
  createMemoryRuntimeDeps,
} from '../memoryRuntime';
import { DefaultMemoryProvider } from 'lib/memory/providers/DefaultMemoryProvider';
import { LangChainMemoryProvider } from 'lib/memory/providers/LangChainMemoryProvider';
import type { EmbeddingProviderResolution } from 'renderer/application/runtime/factories/createEmbeddingProvider';

const QUESTION = '请根据知识库内容评估候选人的面试表现。';

describe('createMemoryRuntimeDeps — route-bound dependency snapshots', () => {
  describe('when embedding is UNAVAILABLE at startup', () => {
    const unavailableResolution = {
      status: 'unavailable',
      error: Object.assign(new Error('No embedding provider configured'), {
        code: 'provider_not_configured',
      }),
    } as EmbeddingProviderResolution;

    it('creates DefaultMemoryProvider (not LangChainMemoryProvider)', () => {
      const deps = createMemoryRuntimeDeps({
        embeddingProviderResolution: unavailableResolution,
        embeddingProvider: undefined,
      });

      expect(deps.memoryProvider).toBeInstanceOf(DefaultMemoryProvider);
      expect(deps.memoryProvider).not.toBeInstanceOf(LangChainMemoryProvider);
    });

    it('DefaultMemoryProvider.search() returns empty array — KB content never injected', async () => {
      const deps = createMemoryRuntimeDeps({
        embeddingProviderResolution: unavailableResolution,
        embeddingProvider: undefined,
      });

      const results = await deps.memoryProvider.search({
        question: QUESTION,
        topK: 3,
        knowledgeBaseIds: ['kb-1'],
      });

      expect(results).toEqual([]);
    });

    it('contextAssembler.assembleAsMessages THROWS provider_not_configured when longTermEnabled=true', async () => {
      const deps = createMemoryRuntimeDeps({
        embeddingProviderResolution: unavailableResolution,
        embeddingProvider: undefined,
      });

      await expect(
        deps.contextAssembler.assembleAsMessages!({
          question: QUESTION,
          shortTermEntries: [],
          memoryProvider: deps.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 5,
          longTermTopK: 3,
          knowledgeBaseIds: ['kb-1'],
        }),
      ).rejects.toMatchObject({ code: 'provider_not_configured' });
    });

    it('contextAssembler.assembleAsMessages does NOT throw when longTermEnabled=false (works for non-KB queries)', async () => {
      const deps = createMemoryRuntimeDeps({
        embeddingProviderResolution: unavailableResolution,
        embeddingProvider: undefined,
      });

      await expect(
        deps.contextAssembler.assembleAsMessages!({
          question: QUESTION,
          shortTermEntries: [],
          memoryProvider: deps.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermN: 5,
          longTermTopK: 3,
          knowledgeBaseIds: [],
        }),
      ).resolves.toBeDefined();
    });
  });

  describe('when embedding IS AVAILABLE at startup', () => {
    const fakeEmbeddingProvider = {
      embedQuery: vi.fn(async () => [0.1, 0.2, 0.3]),
      embedDocuments: vi.fn(async () => [[0.1]]),
    };
    const availableResolution: EmbeddingProviderResolution = {
      status: 'available',
      provider: fakeEmbeddingProvider as any,
      providerId: 'ollama',
      model: 'nomic-embed-text',
    };

    it('creates LangChainMemoryProvider (not DefaultMemoryProvider)', () => {
      const deps = createMemoryRuntimeDeps({
        embeddingProviderResolution: availableResolution,
        embeddingProvider: fakeEmbeddingProvider as any,
      });

      expect(deps.memoryProvider).toBeInstanceOf(LangChainMemoryProvider);
      expect(deps.memoryProvider).not.toBeInstanceOf(DefaultMemoryProvider);
    });

    it('contextAssembler does NOT throw when longTermEnabled=true', async () => {
      const deps = createMemoryRuntimeDeps({
        embeddingProviderResolution: availableResolution,
        embeddingProvider: fakeEmbeddingProvider as any,
      });

      // 中文：验证对外的组装行为，不绑定到内部装饰器/实现类。
      await expect(
        deps.contextAssembler.assembleAsMessages!({
          question: QUESTION,
          shortTermEntries: [],
          memoryProvider: deps.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 5,
          longTermTopK: 3,
          knowledgeBaseIds: ['kb-1'],
        }),
      ).resolves.toBeDefined();
    });

    it.each([
      { providerId: 'ollama', model: 'embeddinggemma:latest', source: 'byok' as const },
      { providerId: 'aliyun', model: 'text-embedding-v4', source: 'byok' as const },
      { providerId: 'aliyun', model: 'text-embedding-v4', source: 'server' as const },
      { providerId: 'future-local', model: 'local-model', source: 'local' as const },
    ])('applies the same minimum score for $providerId ($source)', ({ providerId, model, source }) => {
      createVectorStore.mockClear();
      const embeddingProvider = {
        embedQuery: vi.fn(async () => [0.1, 0.2, 0.3]),
        embedDocuments: vi.fn(async () => [[0.1, 0.2, 0.3]]),
      };

      createMemoryRuntimeDeps({
        embeddingProviderResolution: {
          status: 'available',
          provider: embeddingProvider as any,
          providerId,
          model,
          capabilityContext: { domain: 'embedding', providerId, source },
        },
        embeddingProvider: embeddingProvider as any,
      });

      expect(createVectorStore.mock.calls[0]?.[3]).toEqual({
        searchRelevancePolicy: { minimumScore: 0.47 },
      });
    });

    it('applies the same score policy to a previously unknown provider', () => {
      createVectorStore.mockClear();
      const embeddingProvider = {
        embedQuery: vi.fn(async () => [0.1, 0.2, 0.3]),
        embedDocuments: vi.fn(async () => [[0.1, 0.2, 0.3]]),
      };

      createMemoryRuntimeDeps({
        embeddingProviderResolution: {
          status: 'available',
          provider: embeddingProvider as any,
          providerId: 'openai',
          model: 'text-embedding-3-small',
        },
        embeddingProvider: embeddingProvider as any,
      });

      expect(createVectorStore.mock.calls[0]?.[3]).toEqual({
        searchRelevancePolicy: { minimumScore: 0.47 },
      });
    });
  });

  describe('a new embedding route creates a new dependency snapshot', () => {
    it('keeps the old snapshot bound to its original unavailable route', async () => {
      // Step 1: startup with no embedding
      const unavailableResolution = {
        status: 'unavailable',
        error: Object.assign(new Error('No embedding provider configured'), {
          code: 'provider_not_configured',
        }),
      } as EmbeddingProviderResolution;
      const startupDeps = createMemoryRuntimeDeps({
        embeddingProviderResolution: unavailableResolution,
        embeddingProvider: undefined,
      });

      // 中文：创建新快照模拟新路由解析结果；这里不模拟运行时同步器。
      const newEmbeddingProvider = {
        embedQuery: vi.fn(async () => [0.1, 0.2, 0.3]),
        embedDocuments: vi.fn(async () => [[0.1]]),
      };
      const newDeps = createMemoryRuntimeDeps({
        embeddingProviderResolution: {
          status: 'available',
          provider: newEmbeddingProvider as any,
          providerId: 'openai',
          model: 'text-embedding-3-small',
        },
        embeddingProvider: newEmbeddingProvider as any,
      });

      // 中文：新快照使用新 Provider；仅验证公开依赖形状，不断言具体装饰器类型。
      expect(newDeps.memoryProvider).toBeInstanceOf(LangChainMemoryProvider);
      expect(typeof newDeps.contextAssembler.assembleAsMessages).toBe('function');

      // 中文：已创建快照不会被后续路由解析原地改写，避免影响正在执行的请求。
      expect(startupDeps.memoryProvider).toBeInstanceOf(DefaultMemoryProvider);
      await expect(
        startupDeps.contextAssembler.assembleAsMessages!({
          question: QUESTION,
          shortTermEntries: [],
          memoryProvider: startupDeps.memoryProvider,
          shortTermEnabled: false,
          longTermEnabled: true,
          shortTermN: 5,
          longTermTopK: 3,
          knowledgeBaseIds: ['kb-1'],
        }),
      ).rejects.toMatchObject({ code: 'provider_not_configured' });

    });
  });
});
