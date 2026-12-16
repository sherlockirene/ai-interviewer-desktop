// memoryWriteRuntime wires MemoryWriteService for renderer usage.
import { MemoryWriteService } from 'renderer/application/domain/memory/MemoryWriteService';
import { createCurrentMemoryRuntimeSnapshot } from 'renderer/application/runtime/bootstrap/memoryRuntimeCoordinator';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { resolveEmbeddingProviderMetadata } from 'renderer/application/runtime/factories/createEmbeddingProvider';
import { getWindowLogger } from 'renderer/application/runtime/factories/runtimeHelpers';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

let runtimeInstance: MemoryWriteService | null = null;

export const getMemoryWriteService = (): MemoryWriteService => {
  if (runtimeInstance) {
    return runtimeInstance;
  }
  const memoryRuntime = createCurrentMemoryRuntimeSnapshot();
  const embeddingProviderMetadata = resolveEmbeddingProviderMetadata(
    memoryRuntime.resolution
  );
  const logger = getWindowLogger();
  const { memoryProvider } = memoryRuntime.deps;
  runtimeInstance = new MemoryWriteService({
    memoryProvider,
    logger,
    notificationCenter: getNotificationRuntime().center,
    onWriteSuccess: ({ knowledgeBaseId }) => {
      if (!embeddingProviderMetadata) {
        return;
      }
      useSettingsStore.getState().updateKnowledgeBase(knowledgeBaseId, {
        ...embeddingProviderMetadata,
      });
    },
  });
  return runtimeInstance;
};

/**
 * Resets the cached MemoryWriteService, forcing re-resolution on next access.
 * Call this when embedding provider settings change.
 */
export const resetMemoryWriteService = (): void => {
  runtimeInstance = null;
};
