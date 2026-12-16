import { describe, expect, it, vi } from 'vitest';

import {
  createByokAddBindings,
  createEmbeddingSourceBindings,
} from '../settingsCore.viewBindings';

describe('createByokAddBindings', () => {
  it('syncs ollama draft fields when switching add provider to ollama', () => {
    const setByokAddProvider = vi.fn();
    const setByokAddLabel = vi.fn();
    const setByokAddFieldValue = vi.fn();
    const setByokAddStatus = vi.fn();
    const setByokAddErrorMessage = vi.fn();
    const bindings = createByokAddBindings({
      providerDefaults: {
        ollama: {
          baseUrl: 'http://localhost:11434',
        },
        volcengine: {
          baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
        },
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        },
      },
      byokAddFieldValues: {},
      setByokAddProvider,
      setByokAddLabel,
      setByokAddFieldValue,
      setByokAddStatus,
      setByokAddErrorMessage,
    });

    bindings.onByokAddProviderChange('ollama');

    expect(setByokAddProvider).toHaveBeenCalledWith('ollama');
    expect(setByokAddFieldValue).toHaveBeenCalledWith(
      'ollama.baseUrl',
      'http://localhost:11434'
    );
    expect(setByokAddStatus).toHaveBeenCalledWith('idle');
    expect(setByokAddErrorMessage).toHaveBeenCalledWith(null);
    expect(setByokAddLabel).not.toHaveBeenCalled();
  });

  it('does not sync draft fields for providers without defaults', () => {
    const setByokAddFieldValue = vi.fn();
    const bindings = createByokAddBindings({
      providerDefaults: {
        ollama: {
          baseUrl: 'http://localhost:11434',
        },
      },
      byokAddFieldValues: {},
      setByokAddProvider: vi.fn(),
      setByokAddLabel: vi.fn(),
      setByokAddFieldValue,
      setByokAddStatus: vi.fn(),
      setByokAddErrorMessage: vi.fn(),
    });

    bindings.onByokAddProviderChange('openai');

    expect(setByokAddFieldValue).not.toHaveBeenCalled();
  });

  it('syncs volcengine draft fields when switching add provider to volcengine', () => {
    const setByokAddFieldValue = vi.fn();
    const bindings = createByokAddBindings({
      providerDefaults: {
        ollama: {
          baseUrl: 'http://localhost:11434',
        },
        volcengine: {
          baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
        },
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        },
      },
      byokAddFieldValues: {},
      setByokAddProvider: vi.fn(),
      setByokAddLabel: vi.fn(),
      setByokAddFieldValue,
      setByokAddStatus: vi.fn(),
      setByokAddErrorMessage: vi.fn(),
    });

    bindings.onByokAddProviderChange('volcengine');

    expect(setByokAddFieldValue).toHaveBeenCalledWith(
      'volcengine.baseUrl',
      'https://ark.cn-beijing.volces.com/api/v3'
    );
  });

  it('keeps existing draft values when switching provider', () => {
    const setByokAddFieldValue = vi.fn();
    const bindings = createByokAddBindings({
      providerDefaults: {
        ollama: {
          baseUrl: 'http://localhost:11434',
        },
        volcengine: {
          baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
        },
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        },
      },
      byokAddFieldValues: {
        'ollama.baseUrl': 'http://custom-ollama:11434',
        'ollama.apiKey': 'custom-key',
      },
      setByokAddProvider: vi.fn(),
      setByokAddLabel: vi.fn(),
      setByokAddFieldValue,
      setByokAddStatus: vi.fn(),
      setByokAddErrorMessage: vi.fn(),
    });

    bindings.onByokAddProviderChange('ollama');

    expect(setByokAddFieldValue).not.toHaveBeenCalled();
  });
});

describe('createEmbeddingSourceBindings', () => {
  it('passes the selected BYOK credential ID when switching the active source', () => {
    const setDomainProviderSource = vi.fn();
    const bindings = createEmbeddingSourceBindings({
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: true },
      },
      selectedKeyIdByEmbeddingProvider: {
        openai: 'embedding-key-a',
      },
      setDomainProviderSource,
    });

    bindings.onEmbeddingProviderSourceChange('openai', 'byok');

    expect(setDomainProviderSource).toHaveBeenCalledWith(
      'embedding',
      'openai',
      'byok',
      'embedding-key-a'
    );
  });

  it('updates embedding source through domain setter when capability allows', () => {
    const setDomainProviderSource = vi.fn();
    const onSourceChangeCommitted = vi.fn();
    const setEmbeddingProviderSource = vi.fn();
    const bindings = createEmbeddingSourceBindings({
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: true },
      },
      selectedKeyIdByEmbeddingProvider: {},
      setDomainProviderSource,
      onSourceChangeCommitted,
    });

    bindings.onEmbeddingProviderSourceChange('openai', 'server');

    expect(setDomainProviderSource).toHaveBeenCalledWith(
      'embedding',
      'openai',
      'server'
    );
    expect(onSourceChangeCommitted).toHaveBeenCalledWith('openai', 'server');
    expect(setEmbeddingProviderSource).not.toHaveBeenCalled();
  });
});
