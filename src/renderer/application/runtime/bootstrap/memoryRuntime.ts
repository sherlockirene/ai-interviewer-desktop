// Shared memory runtime helpers for renderer services.
import type { Logger } from 'lib/logger/Logger';
import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import { DefaultMemoryProvider } from 'lib/memory/providers/DefaultMemoryProvider';
import { LangChainMemoryProvider } from 'lib/memory/providers/LangChainMemoryProvider';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { mapErrorToNotification } from 'renderer/application/domain/notification/mappings/shared/notificationMappings';
import type { EmbeddingProviderResolution } from 'renderer/application/runtime/factories/createEmbeddingProvider';
import {
  createVectorStore,
  resolveCollectionName,
} from 'renderer/application/runtime/factories/createVectorStore';
import { DEFAULT_MEMORY_SEARCH_RELEVANCE_POLICY } from './memorySearchRelevanceProfile';
import {
  getMemoryHealthKey,
  memoryHealthTracker,
} from '../factories/longTermMemoryHealth';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export type MemoryRuntimeDeps = {
  memoryProvider: MemoryProvider;
  contextAssembler: ContextAssembler;
};

export type MemoryRuntimeInput = {
  /** 中文：设置不可用时向公共消息中心发出能力级修复指引。 */
  notificationCenter?: Pick<NotificationCenter, 'notify'>;
  /** 中文：当前 Embedding 路由解析结果及其不可用原因。 */
  embeddingProviderResolution: EmbeddingProviderResolution;
  /** 中文：可执行时与解析结果相同路由绑定的 Embedding Provider。 */
  embeddingProvider?: EmbeddingProvider;
  /** 中文：记忆运行时日志器，不记录凭据或用户密钥。 */
  logger?: Logger;
};

export const createMemoryRuntimeDeps = (
  input: MemoryRuntimeInput
): MemoryRuntimeDeps => {
  const collectionName =
    input.embeddingProviderResolution.status === 'available'
      ? resolveCollectionName(
          input.embeddingProviderResolution.providerId,
          input.embeddingProviderResolution.model
        )
      : 'ai-interviewer-memory-unconfigured';

  const memoryProvider = input.embeddingProvider
    ? new LangChainMemoryProvider({
        logger: input.logger,
        embeddingProvider: input.embeddingProvider,
        vectorStore: createVectorStore(
          input.embeddingProvider,
          collectionName,
          input.logger,
          { searchRelevancePolicy: DEFAULT_MEMORY_SEARCH_RELEVANCE_POLICY }
        ),
      })
    : new DefaultMemoryProvider({ logger: input.logger });
  const contextAssembler = createEmbeddingGuardedAssembler(
    input.embeddingProviderResolution,
    input.logger,
    input.notificationCenter
  );
  return { memoryProvider, contextAssembler };
};

// Ensures missing embeddings surface as provider_not_configured during assembly.
export const createEmbeddingGuardedAssembler = (
  /** 中文：当前 Embedding 设置边界解析出的可用或不可用结果。 */
  resolution: EmbeddingProviderResolution,
  /** 中文：记忆上下文组装日志器。 */
  logger?: Logger,
  /** 中文：仅在用户实际请求长期记忆但 Embedding 不可用时发送公共提示。 */
  notificationCenter?: Pick<NotificationCenter, 'notify'>
): ContextAssembler => {
  const assembler = new DefaultContextAssembler({
    logger,
    restoreContext: async chunk => {
      const metadata = chunk.metadata;
      if (
        !metadata?.knowledgeBaseId ||
        !metadata.documentVersion ||
        typeof window === 'undefined'
      )
        return null;
      return (
        window.App?.knowledgeImports?.restoreContext?.({
          knowledgeBaseId: metadata.knowledgeBaseId,
          documentVersion: metadata.documentVersion,
          chunkId: chunk.id,
          matchedContent: chunk.content,
        }) ?? null
      );
    },
  });
  const unavailableError =
    resolution.status === 'unavailable' ? resolution.error : null;
  const capabilityContext =
    resolution.capabilityContext ??
    (resolution.status === 'available'
      ? { domain: 'embedding' as const, providerId: resolution.providerId }
      : { domain: 'embedding' as const });
  const notifyConfigurationError = (error: unknown): void => {
    const hasProviderConfigurationError =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'provider_not_configured';
    if (!unavailableError && !hasProviderConfigurationError) {
      return;
    }
    const notification = mapErrorToNotification({
      source: 'ai',
      error,
      capabilityContext,
      logger,
    }).notification;
    if (notification) {
      notificationCenter?.notify(notification);
    }
  };
  const runAssembly = async <T>(
    operation: (params: Parameters<typeof assembler.assemble>[0]) => Promise<T>,
    params: Parameters<typeof assembler.assemble>[0]
  ): Promise<T> => {
    const key = getMemoryHealthKey(useSettingsStore.getState());
    let searched = false;
    let degraded = false;
    const metadata = params.metadata;
    const trackedParams = {
      ...params,
      metadata: {
        ...metadata,
        requestId: metadata?.requestId ?? 0,
        setLongTermBlockCount: (count: number) => {
          searched = true;
          metadata?.setLongTermBlockCount?.(count);
        },
        setLongTermDegradedReason: (reason: string) => {
          degraded = true;
          metadata?.setLongTermDegradedReason?.(reason);
        },
      },
    };
    try {
      if (params.longTermEnabled && unavailableError) {
        throw unavailableError;
      }
      const result = await operation(trackedParams);
      if (params.longTermEnabled && (searched || degraded))
        memoryHealthTracker.record(key, degraded ? 'error' : 'ok', Date.now());
      return result;
    } catch (error) {
      if (params.longTermEnabled)
        memoryHealthTracker.record(key, 'error', Date.now());
      notifyConfigurationError(error);
      throw error;
    }
  };
  return {
    assemble: async (params: Parameters<typeof assembler.assemble>[0]) => {
      return runAssembly(tracked => assembler.assemble(tracked), params);
    },
    assembleStructured: async (
      params: Parameters<typeof assembler.assembleStructured>[0]
    ) => {
      return runAssembly(
        tracked => assembler.assembleStructured(tracked),
        params
      );
    },
    assembleAsMessages: async (
      params: Parameters<typeof assembler.assembleAsMessages>[0]
    ) => {
      return runAssembly(
        tracked => assembler.assembleAsMessages(tracked),
        params
      );
    },
  };
};
