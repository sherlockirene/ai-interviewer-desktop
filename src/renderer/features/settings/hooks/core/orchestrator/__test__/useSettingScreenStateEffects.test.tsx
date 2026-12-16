// @vitest-environment jsdom
import { act } from 'react';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingScreenStateEffects } from '../useSettingScreenStateEffects';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('useSettingScreenStateEffects', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    vi.restoreAllMocks();
  });

  it('does not clear embedding model when options are temporarily empty', async () => {
    const setOllamaModelErrorCode = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();

    const HookHost = () => {
      useSettingScreenStateEffects({
        ollamaBaseUrl: 'http://localhost:11434',
        ollamaAvailableModels: [],
        embeddingProvider: 'aliyun',
        embeddingAvailableProviders: ['aliyun'],
        embeddingSelectedModels: {
          aliyun: 'text-embedding-v4',
        },
        embeddingModelOptions: {
          openai: ['text-embedding-3-small'],
          ollama: [],
          aliyun: [],
        },
        embeddingModelErrorCodes: {},
        setOllamaModelErrorCode,
        setEmbeddingModelErrorCode,
      });

      useEffect(() => undefined, []);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(setEmbeddingModelErrorCode).not.toHaveBeenCalledWith(
      'aliyun',
      'provider_not_configured'
    );
  });

  it('Ollama Embedding 目录为空或加载中时保留已有失效错误', async () => {
    const setOllamaModelErrorCode = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();
    const embeddingModelErrorCodes = {
      ollama: 'provider_not_configured' as const,
    };
    const embeddingModelOptions = {
      openai: [],
      ollama: [],
      aliyun: [],
    };
    const embeddingSelectedModels = { ollama: 'embeddinggemma:latest' };

    const HookHost = () => {
      useSettingScreenStateEffects({
        ollamaBaseUrl: 'http://localhost:11434',
        ollamaAvailableModels: [],
        embeddingProvider: 'ollama',
        embeddingAvailableProviders: ['ollama'],
        embeddingSelectedModels,
        embeddingModelOptions,
        embeddingModelErrorCodes,
        setOllamaModelErrorCode,
        setEmbeddingModelErrorCode,
      });
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(setEmbeddingModelErrorCode).not.toHaveBeenCalledWith('ollama', null);
  });

  it('仅在成功目录确认所选 Ollama Embedding 模型后清除失效错误', async () => {
    const setOllamaModelErrorCode = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();
    const embeddingModelErrorCodes = {
      ollama: 'provider_not_configured' as const,
    };
    const embeddingModelOptions = {
      openai: [],
      ollama: ['embeddinggemma:latest'],
      aliyun: [],
    };
    const embeddingSelectedModels = { ollama: 'embeddinggemma:latest' };

    const HookHost = () => {
      useSettingScreenStateEffects({
        ollamaBaseUrl: 'http://localhost:11434',
        ollamaAvailableModels: ['llama3.1'],
        embeddingProvider: 'ollama',
        embeddingAvailableProviders: ['ollama'],
        embeddingSelectedModels,
        embeddingModelOptions,
        embeddingModelErrorCodes,
        setOllamaModelErrorCode,
        setEmbeddingModelErrorCode,
      });
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(setEmbeddingModelErrorCode).toHaveBeenCalledWith('ollama', null);
  });

  it('projects unavailable provider feedback without a route mutation port', async () => {
    const setOllamaModelErrorCode = vi.fn();
    const setEmbeddingModelErrorCode = vi.fn();

    const HookHost = () => {
      useSettingScreenStateEffects({
        ollamaBaseUrl: 'http://localhost:11434',
        ollamaAvailableModels: [],
        embeddingProvider: 'ollama',
        embeddingAvailableProviders: ['openai'],
        embeddingSelectedModels: {
          openai: 'text-embedding-3-small',
          ollama: 'embeddinggemma',
        },
        embeddingModelOptions: {
          openai: ['text-embedding-3-small'],
          ollama: ['embeddinggemma'],
          aliyun: [],
        },
        embeddingModelErrorCodes: {},
        setOllamaModelErrorCode,
        setEmbeddingModelErrorCode,
      });

      useEffect(() => undefined, []);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(setEmbeddingModelErrorCode).toHaveBeenCalledWith('ollama', 'provider_not_configured');
  });
});
