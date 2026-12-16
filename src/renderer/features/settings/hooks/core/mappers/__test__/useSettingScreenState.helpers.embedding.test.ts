import { describe, expect, it, vi } from 'vitest';

import { createEmbeddingHandlers, isEmbeddingReadyForLongTermMemory } from
  '../useSettingScreenState.helpers';

describe('createEmbeddingHandlers', () => {
  it('accepts a model selected from the embedding catalog regardless of its name', () => {
    const setDomainSelectedModel = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['ollama'],
      embeddingProvider: 'openai',
      selectedEmbeddingModels: { ollama: '' },
      setEmbeddingCapabilityRoute: vi.fn(() => true),
      setEmbeddingModel: vi.fn(),
      setDomainSelectedModel,
      setEmbeddingModelErrorCode,
      validateModelByProvider: {},
    });

    handlers.handleEmbeddingModelSelect('ollama', 'vector-encoder-v2');

    expect(setDomainSelectedModel).toHaveBeenCalledWith(
      'embedding',
      'ollama',
      'vector-encoder-v2'
    );
    expect(setEmbeddingModelErrorCode).toHaveBeenCalledWith('ollama', null);
  });

  it('updates selected model for non-active provider without mutating active model', () => {
    const setEmbeddingModel = vi.fn();
    const setDomainSelectedModel = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['openai', 'ollama'],
      embeddingProvider: 'ollama',
      selectedEmbeddingModels: {
        openai: '',
        ollama: 'embeddinggemma',
      },
      setEmbeddingCapabilityRoute: vi.fn(() => true),
      setEmbeddingModel,
      setDomainSelectedModel,
      setEmbeddingModelErrorCode,
      validateModelByProvider: {
        ollama: vi.fn(),
      },
    });

    handlers.handleEmbeddingModelSelect('openai', 'text-embedding-3-small');

    expect(setDomainSelectedModel).toHaveBeenCalledWith(
      'embedding',
      'openai',
      'text-embedding-3-small'
    );
    expect(setEmbeddingModel).not.toHaveBeenCalled();
    expect(setEmbeddingModelErrorCode).toHaveBeenCalledWith('openai', null);
  });

  it('syncs active provider model when switching provider card', () => {
    const setEmbeddingModel = vi.fn();
    const setEmbeddingCapabilityRoute = vi.fn(() => true);
    const onSelectionCommitted = vi.fn();
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['openai', 'ollama'],
      embeddingProvider: 'ollama',
      selectedEmbeddingModels: {
        openai: 'text-embedding-3-large',
        ollama: 'embeddinggemma',
      },
      setEmbeddingCapabilityRoute,
      setEmbeddingModel,
      setDomainSelectedModel: vi.fn(),
      setEmbeddingModelErrorCode: vi.fn(),
      validateModelByProvider: {
        ollama: vi.fn(),
      },
      onSelectionCommitted,
    });

    handlers.handleEmbeddingProviderSelect('openai');

    expect(setEmbeddingCapabilityRoute).toHaveBeenCalledWith(
      'openai',
      'text-embedding-3-large'
    );
    expect(setEmbeddingModel).not.toHaveBeenCalled();
    expect(onSelectionCommitted).toHaveBeenCalledWith('openai');
  });

  it('does not mutate legacy selection when the target card has no model', () => {
    const setEmbeddingModel = vi.fn();
    const setEmbeddingCapabilityRoute = vi.fn(() => true);
    const setEmbeddingModelErrorCode = vi.fn();
    const onSelectionCommitted = vi.fn();
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['aliyun'],
      embeddingProvider: 'ollama',
      selectedEmbeddingModels: { aliyun: '' },
      setEmbeddingCapabilityRoute,
      setEmbeddingModel,
      setDomainSelectedModel: vi.fn(),
      setEmbeddingModelErrorCode,
      validateModelByProvider: {},
      onSelectionCommitted,
    });

    handlers.handleEmbeddingProviderSelect('aliyun');

    expect(setEmbeddingCapabilityRoute).not.toHaveBeenCalled();
    expect(setEmbeddingModel).not.toHaveBeenCalled();
    expect(setEmbeddingModelErrorCode).toHaveBeenCalledWith(
      'aliyun',
      'provider_source_not_selected'
    );
    expect(onSelectionCommitted).not.toHaveBeenCalled();
  });

  it('does not report a provider selection as committed when route binding is rejected', () => {
    const setEmbeddingModelErrorCode = vi.fn();
    const onSelectionCommitted = vi.fn();
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['aliyun'],
      embeddingProvider: 'ollama',
      selectedEmbeddingModels: { aliyun: 'text-embedding-v4' },
      setEmbeddingCapabilityRoute: vi.fn(() => false),
      setEmbeddingModel: vi.fn(),
      setDomainSelectedModel: vi.fn(),
      setEmbeddingModelErrorCode,
      validateModelByProvider: {},
      onSelectionCommitted,
    });

    handlers.handleEmbeddingProviderSelect('aliyun');

    // 中文：路由策略拥有具体健康原因，处理器不再追加第二份笼统错误。
    expect(setEmbeddingModelErrorCode).not.toHaveBeenCalled();
    expect(onSelectionCommitted).not.toHaveBeenCalled();
  });

  it('keeps provider-scoped validation failure on the same card', async () => {
    const setEmbeddingModel = vi.fn();
    const setDomainSelectedModel = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();
    const handlers = createEmbeddingHandlers({
      embeddingAvailableProviders: ['openai', 'ollama'],
      embeddingProvider: 'openai',
      selectedEmbeddingModels: {
        openai: 'text-embedding-3-small',
        ollama: '',
      },
      setEmbeddingCapabilityRoute: vi.fn(() => true),
      setEmbeddingModel,
      setDomainSelectedModel,
      setEmbeddingModelErrorCode,
      validateModelByProvider: {
        ollama: vi.fn().mockResolvedValue({
          ok: false,
          errorCode: 'provider_not_configured',
        }),
      },
    });

    handlers.handleEmbeddingModelSelect('ollama', 'embeddinggemma');
    await Promise.resolve();

    expect(setDomainSelectedModel).not.toHaveBeenCalled();
    expect(setEmbeddingModelErrorCode).toHaveBeenCalledWith(
      'ollama',
      'provider_not_configured'
    );
    expect(setEmbeddingModel).not.toHaveBeenCalledWith('');
  });
});

describe('isEmbeddingReadyForLongTermMemory', () => {
  it('RED: aliyun-mock with valid model should be ready (currently fails due to hardcoded ollama check)', () => {
    const result = isEmbeddingReadyForLongTermMemory({
      embeddingProvider: 'aliyun-mock' as never,
      embeddingModel: 'text-embedding-v4-mock',
      embeddingAvailableProviders: ['aliyun-mock' as never],
      embeddingModelOptions: { 'aliyun-mock': ['text-embedding-v4-mock'] } as never,
    });
    // 红测：当前返回 false（因为硬编码 ollama 限制），修复后应返回 true
    expect(result).toBe(true);
  });

  it('ollama with valid model is ready', () => {
    const result = isEmbeddingReadyForLongTermMemory({
      embeddingProvider: 'ollama' as never,
      embeddingModel: 'embeddinggemma:latest',
      embeddingAvailableProviders: ['ollama' as never],
      embeddingModelOptions: { ollama: ['embeddinggemma:latest'] } as never,
    });
    expect(result).toBe(true);
  });

  it('returns false when provider is null', () => {
    const result = isEmbeddingReadyForLongTermMemory({
      embeddingProvider: null,
      embeddingModel: '',
      embeddingAvailableProviders: [],
      embeddingModelOptions: { openai: [], aliyun: [], ollama: [] },
    });
    expect(result).toBe(false);
  });

  it('returns false when model is empty', () => {
    const result = isEmbeddingReadyForLongTermMemory({
      embeddingProvider: 'ollama' as never,
      embeddingModel: '',
      embeddingAvailableProviders: ['ollama' as never],
      embeddingModelOptions: { ollama: ['embeddinggemma:latest'] } as never,
    });
    expect(result).toBe(false);
  });
});
