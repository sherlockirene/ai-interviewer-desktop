import {
  type EmbeddingProviderResolution,
  resolveEmbeddingProvider,
} from '../factories/createEmbeddingProvider';
import { getWindowLogger } from '../factories/runtimeHelpers';
// Single assembly boundary for the current Memory/Embedding runtime snapshot.
import type { MemoryRuntimeDeps } from './memoryRuntime';
import { createMemoryRuntimeDeps } from './memoryRuntime';
import { getNotificationRuntime } from './notificationRuntime';

export type MemoryRuntimeSnapshot = {
  /** 中文：设置边界解析出的当前 Embedding 能力结果。 */
  resolution: EmbeddingProviderResolution;
  /** 中文：根据同一解析快照组装的读写记忆依赖。 */
  deps: MemoryRuntimeDeps;
};

/**
 * 在一个明确的组装入口读取当前设置并构造 Memory 依赖。
 * 该函数不缓存快照，避免设置改变后继续使用旧 Provider。
 */
export const createCurrentMemoryRuntimeSnapshot = (): MemoryRuntimeSnapshot => {
  const resolution = resolveEmbeddingProvider();
  const embeddingProvider =
    resolution.status === 'available' ? resolution.provider : undefined;
  const deps = createMemoryRuntimeDeps({
    notificationCenter: getNotificationRuntime().center,
    embeddingProviderResolution: resolution,
    embeddingProvider,
    logger: getWindowLogger(),
  });
  return { resolution, deps };
};
