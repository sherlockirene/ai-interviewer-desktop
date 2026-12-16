// @vitest-environment node
// TDD Red test: verify createEmbeddingGuardedAssembler exposes all ContextAssembler methods
// Bug: When embedding provider is unavailable, the guarded assembler only exposes assemble(),
// causing short-term memory to be lost when buildInterviewAnswerTaskInput tries to use assembleAsMessages

import { describe, expect, it, vi } from 'vitest';
import { createEmbeddingGuardedAssembler, createMemoryRuntimeDeps } from '../bootstrap/memoryRuntime';
import type { ShortTermEntry } from 'lib/memory/contracts/ContextAssembler';
import type { AppError, AppErrorCode } from 'shared/appError';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { getMemoryHealthKey, memoryHealthTracker } from '../factories/longTermMemoryHealth';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

describe('createEmbeddingGuardedAssembler', () => {
  it('共享记忆组装器将实际检索失败同步到健康状态', async () => {
    const provider = { embed: vi.fn(), embedMany: vi.fn() };
    const assembler = createEmbeddingGuardedAssembler({ status: 'available', provider, providerId: 'ollama', model: 'model' });
    await assembler.assemble({ question: 'test', shortTermEntries: [], shortTermEnabled: false, longTermEnabled: true, shortTermN: 0, longTermTopK: 3, memoryProvider: { search: vi.fn().mockRejectedValue(new Error('offline')), write: vi.fn() }, metadata: { requestId: 1 } });
    expect(memoryHealthTracker.get(getMemoryHealthKey(useSettingsStore.getState()), Date.now())).toBe('error');
  });
  const createMockLogger = () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  });

  const createUnavailableResolution = (code: AppErrorCode) => {
    const error: AppError = { code };
    return {
      status: 'unavailable' as const,
      error,
    };
  };

  const createShortTermEntries = (): ShortTermEntry[] => [
    { question: 'Previous question 1?', answer: 'Answer 1' },
    { question: 'Previous question 2?', answer: 'Answer 2' },
  ];

  const createBaseParams = (overrides: {
    longTermEnabled?: boolean;
    shortTermEnabled?: boolean;
    shortTermEntries?: ShortTermEntry[];
  } = {}) => ({
    question: 'Current question?',
    shortTermEntries: overrides.shortTermEntries ?? createShortTermEntries(),
    shortTermEnabled: overrides.shortTermEnabled ?? true,
    longTermEnabled: overrides.longTermEnabled ?? false,
    shortTermN: 3,
    longTermTopK: 3,
    memoryProvider: {
      search: vi.fn(async () => []),
      write: vi.fn(async () => undefined),
    },
  });

  it('should expose assembleAsMessages when embedding provider is unavailable', async () => {
    const resolution = createUnavailableResolution('provider_not_configured');
    const assembler = createEmbeddingGuardedAssembler(resolution, createMockLogger());

    // The bug: assembleAsMessages is undefined when embedding is unavailable
    expect(assembler.assembleAsMessages).toBeDefined();
  });

  it('should expose assembleStructured when embedding provider is unavailable', async () => {
    const resolution = createUnavailableResolution('provider_not_configured');
    const assembler = createEmbeddingGuardedAssembler(resolution, createMockLogger());

    expect(assembler.assembleStructured).toBeDefined();
  });

  it('should include short-term context in assembleAsMessages result', async () => {
    const resolution = createUnavailableResolution('provider_not_configured');
    const assembler = createEmbeddingGuardedAssembler(resolution, createMockLogger());

    const shortTermEntries = createShortTermEntries();
    const params = createBaseParams({ shortTermEntries, shortTermEnabled: true });

    // biome-ignore lint/style/noNonNullAssertion: Testing that the method exists after fix
    const result = await assembler.assembleAsMessages!(params);

    // Should have messages for short-term entries + current question
    // Each entry adds 2 messages (user question + assistant answer)
    // Plus 1 message for current question
    expect(result.messages.length).toBeGreaterThan(1);

    // Verify short-term entries are included as messages
    const userMessages = result.messages.filter(m => m.role === 'user');
    expect(userMessages.length).toBeGreaterThan(1); // Current + at least one short-term

    // Verify the short-term questions are in the messages
    const messageContents = result.messages.map(m => m.content);
    expect(messageContents).toContain('Previous question 1?');
    expect(messageContents).toContain('Previous question 2?');
    expect(messageContents).toContain('Answer 1');
    expect(messageContents).toContain('Answer 2');
  });

  it('should throw error when longTermEnabled but embedding unavailable', async () => {
    const resolution = createUnavailableResolution('provider_not_configured');
    const assembler = createEmbeddingGuardedAssembler(resolution, createMockLogger());

    const params = createBaseParams({ longTermEnabled: true });

    // biome-ignore lint/style/noNonNullAssertion: Testing that the method exists after fix
    await expect(assembler.assembleAsMessages!(params)).rejects.toThrow();
  });

  it('notifies the selected Embedding capability when long-term context cannot run', async () => {
    /** 中文：缺少可执行 Embedding 路由时应保留的稳定错误。 */
    const error: AppError = {
      code: 'provider_not_configured',
      reason: 'embedding_model_not_configured',
    };
    /** 中文：模拟设置页冻结的 Embedding BYOK 选择摘要。 */
    const resolution = {
      status: 'unavailable' as const,
      error,
      capabilityContext: {
        domain: 'embedding' as const,
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok' as const,
      },
    };
    const notificationCenter = new NotificationCenter();
    const assembler = createEmbeddingGuardedAssembler(
      resolution,
      createMockLogger(),
      notificationCenter
    );

    await expect(
      assembler.assembleAsMessages!({
        ...createBaseParams({ longTermEnabled: true }),
      })
    ).rejects.toMatchObject(error);

    expect(notificationCenter.getState().messages).toHaveLength(1);
    expect(notificationCenter.getState().messages[0]).toMatchObject({
      capabilityContext: {
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok',
      },
      action: {
        id: 'open_settings',
        settingsTarget: {
          section: 'provider',
          domain: 'embedding',
          providerId: 'aliyun',
        },
      },
    });
  });

  it('maps a configured Embedding Provider error with its frozen route context', async () => {
    /** 中文：模拟 Provider 在实际向量检索时返回的配置错误。 */
    const error: AppError = {
      code: 'provider_not_configured',
      reason: 'embedding_credential_invalid',
    };
    /** 中文：模拟运行中的 Provider 与其冻结来源/服务上下文。 */
    const resolution = {
      status: 'available' as const,
      provider: {
        embed: vi.fn(async () => []),
        embedMany: vi.fn(async () => []),
      },
      providerId: 'aliyun',
      model: 'text-embedding-v3',
      capabilityContext: {
        domain: 'embedding' as const,
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok' as const,
      },
    };
    const notificationCenter = new NotificationCenter();
    const assembler = createEmbeddingGuardedAssembler(
      resolution,
      createMockLogger(),
      notificationCenter
    );
    const params = {
      ...createBaseParams({ longTermEnabled: true }),
      memoryProvider: {
        search: vi.fn(async () => {
          throw error;
        }),
        write: vi.fn(async () => undefined),
      },
    };

    await expect(assembler.assembleAsMessages!(params)).rejects.toMatchObject(
      error
    );

    expect(notificationCenter.getState().messages[0]).toMatchObject({
      capabilityContext: {
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok',
      },
      action: { id: 'open_settings' },
    });
  });

  it('should throw error when longTermEnabled in assembleStructured', async () => {
    const resolution = createUnavailableResolution('provider_not_configured');
    const assembler = createEmbeddingGuardedAssembler(resolution, createMockLogger());

    const params = createBaseParams({ longTermEnabled: true });

    // biome-ignore lint/style/noNonNullAssertion: Testing that the method exists after fix
    await expect(assembler.assembleStructured!(params)).rejects.toThrow();
  });

  it('should still work with assemble when longTerm is disabled', async () => {
    const resolution = createUnavailableResolution('provider_not_configured');
    const notificationCenter = new NotificationCenter();
    const assembler = createEmbeddingGuardedAssembler(
      resolution,
      createMockLogger(),
      notificationCenter
    );

    const shortTermEntries = createShortTermEntries();
    const params = createBaseParams({ shortTermEntries, longTermEnabled: false });

    const result = await assembler.assemble(params);

    // Result should include short-term context
    expect(result).toContain('Previous question 1?');
    expect(result).toContain('Answer 1');
    expect(notificationCenter.getState().messages).toEqual([]);
  });

  it('should expose all three methods when embedding is available', async () => {
    const resolution = {
      status: 'available' as const,
      provider: {
        embed: vi.fn(async (_text: string) => [] as number[]),
        embedMany: vi.fn(async (_texts: string[]) => [] as number[][]),
      },
      providerId: 'ollama',
      model: 'nomic-embed-text',
    };
    const assembler = createEmbeddingGuardedAssembler(resolution, createMockLogger());

    expect(assembler.assemble).toBeDefined();
    expect(assembler.assembleStructured).toBeDefined();
    expect(assembler.assembleAsMessages).toBeDefined();
  });
});

describe('createMemoryRuntimeDeps', () => {
  it('creates memory provider and context assembler when embedding is available', () => {
    const mockProvider = {
      embed: vi.fn(async () => []),
      embedMany: vi.fn(async () => []),
    };

    const deps = createMemoryRuntimeDeps({
      embeddingProviderResolution: {
        status: 'available',
        provider: mockProvider,
        providerId: 'ollama',
        model: 'nomic-embed-text',
      },
      embeddingProvider: mockProvider,
    });

    expect(deps.memoryProvider).toBeDefined();
    expect(deps.memoryProvider.write).toBeDefined();
    expect(deps.contextAssembler).toBeDefined();
  });

  it('creates memory provider and context assembler when resolution is unavailable', () => {
    const mockProvider = {
      embed: vi.fn(async () => []),
      embedMany: vi.fn(async () => []),
    };

    const deps = createMemoryRuntimeDeps({
      embeddingProviderResolution: {
        status: 'unavailable',
        error: { code: 'provider_not_configured' },
      },
      embeddingProvider: mockProvider,
    });

    expect(deps.memoryProvider).toBeDefined();
    expect(deps.contextAssembler).toBeDefined();
  });

  it('creates deps without embedding provider', () => {
    const deps = createMemoryRuntimeDeps({
      embeddingProviderResolution: {
        status: 'available',
        provider: { embed: vi.fn(async () => []), embedMany: vi.fn(async () => []) },
        providerId: 'openai',
        model: 'text-embedding-3-small',
      },
    });

    expect(deps.memoryProvider).toBeDefined();
    expect(deps.contextAssembler).toBeDefined();
  });
});
