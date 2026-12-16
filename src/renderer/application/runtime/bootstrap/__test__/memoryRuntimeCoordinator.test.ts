import { beforeEach, describe, expect, it, vi } from 'vitest';

const resolveEmbeddingProvider = vi.fn();
const createMemoryRuntimeDeps = vi.fn();
const notificationCenter = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock(
  'renderer/application/runtime/factories/createEmbeddingProvider',
  () => ({
    resolveEmbeddingProvider: (...args: unknown[]) =>
      resolveEmbeddingProvider(...args),
  })
);
vi.mock('renderer/application/runtime/bootstrap/memoryRuntime', () => ({
  createMemoryRuntimeDeps: (...args: unknown[]) =>
    createMemoryRuntimeDeps(...args),
}));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => ({ center: notificationCenter }),
}));

import { createCurrentMemoryRuntimeSnapshot } from '../memoryRuntimeCoordinator';

describe('createCurrentMemoryRuntimeSnapshot', () => {
  beforeEach(() => {
    resolveEmbeddingProvider.mockReset();
    createMemoryRuntimeDeps.mockReset();
    createMemoryRuntimeDeps.mockReturnValue({
      memoryProvider: { search: vi.fn(), write: vi.fn() },
      contextAssembler: { assemble: vi.fn() },
    });
  });

  it('只在组装入口解析一次当前设置并生成 Memory 依赖快照', () => {
    const resolution = {
      status: 'unavailable' as const,
      error: { code: 'provider_not_configured' as const },
    };
    resolveEmbeddingProvider.mockReturnValue(resolution);

    const snapshot = createCurrentMemoryRuntimeSnapshot();

    expect(resolveEmbeddingProvider).toHaveBeenCalledOnce();
    expect(createMemoryRuntimeDeps).toHaveBeenCalledWith({
      notificationCenter,
      embeddingProviderResolution: resolution,
      embeddingProvider: undefined,
      logger: undefined,
    });
    expect(snapshot.resolution).toBe(resolution);
    expect(snapshot.deps).toBe(createMemoryRuntimeDeps.mock.results[0].value);
  });
});
