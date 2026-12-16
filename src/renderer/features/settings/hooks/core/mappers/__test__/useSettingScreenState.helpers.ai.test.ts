import { describe, expect, it, vi } from 'vitest';

import { createAiModelSelectHandler } from
  '../useSettingScreenState.helpers';

describe('createAiModelSelectHandler', () => {
  it('notifies selection callback when model selection succeeds', async () => {
    const onSelectionCommitted = vi.fn();
    const setAiModelByProvider = vi.fn();
    const handler = createAiModelSelectHandler({
      setAiModelByProvider,
      setProviderModelErrorCode: vi.fn(),
      validateModelByProvider: {
        ollama: vi.fn().mockResolvedValue({ ok: true }),
      },
      onSelectionCommitted,
    });

    handler('ollama', 'llama3.1');
    await Promise.resolve();

    expect(setAiModelByProvider).toHaveBeenCalledWith('ollama', 'llama3.1');
    expect(onSelectionCommitted).toHaveBeenCalledWith('ollama');
  });

  it('updates runtime model immediately before async validation resolves', () => {
    const setAiModelByProvider = vi.fn();
    let resolveValidation: ((value: { ok: boolean }) => void) | null = null;
    const validator = vi.fn().mockImplementation(
      () =>
        new Promise<{ ok: boolean }>(resolve => {
          resolveValidation = resolve;
        })
    );
    const handler = createAiModelSelectHandler({
      setAiModelByProvider,
      setProviderModelErrorCode: vi.fn(),
      validateModelByProvider: {
        ollama: validator,
      },
      onSelectionCommitted: vi.fn(),
    });

    handler('ollama', 'gemma3:1b');

    expect(setAiModelByProvider).toHaveBeenCalledWith('ollama', 'gemma3:1b');
    expect(resolveValidation).not.toBeNull();
  });

  it('does not clear selected model when validation fails', async () => {
    const setAiModelByProvider = vi.fn();
    const setProviderModelErrorCode = vi.fn();
    const handler = createAiModelSelectHandler({
      setAiModelByProvider,
      setProviderModelErrorCode,
      validateModelByProvider: {
        ollama: vi.fn().mockResolvedValue({
          ok: false,
          errorCode: 'provider_not_configured',
        }),
      },
      onSelectionCommitted: vi.fn(),
    });

    handler('ollama', 'gemma3:1b');
    await Promise.resolve();

    expect(setAiModelByProvider).toHaveBeenCalledWith('ollama', 'gemma3:1b');
    expect(setAiModelByProvider).not.toHaveBeenCalledWith('ollama', '');
    expect(setProviderModelErrorCode).toHaveBeenCalledWith(
      'ollama',
      'provider_not_configured'
    );
  });

  it('ignores stale validation result from previous model selection', async () => {
    const setProviderModelErrorCode = vi.fn();
    const setAiModelByProvider = vi.fn();
    const createDeferred = () => {
      let resolve!: (value: {
        ok: boolean;
        errorCode?: 'provider_not_configured';
      }) => void;
      const promise = new Promise<{
        ok: boolean;
        errorCode?: 'provider_not_configured';
      }>(nextResolve => {
        resolve = nextResolve;
      });
      return { promise, resolve };
    };
    const firstValidation = createDeferred();
    const secondValidation = createDeferred();
    const validator = vi
      .fn()
      .mockImplementationOnce(() => firstValidation.promise)
      .mockImplementationOnce(() => secondValidation.promise);
    const handler = createAiModelSelectHandler({
      setAiModelByProvider,
      setProviderModelErrorCode,
      validateModelByProvider: {
        ollama: validator,
      },
      onSelectionCommitted: vi.fn(),
    });

    handler('ollama', 'gemma3:1b');
    handler('ollama', 'deepseek-r1:8b');
    firstValidation.resolve({
      ok: false,
      errorCode: 'provider_not_configured',
    });
    secondValidation.resolve({ ok: true });
    await Promise.resolve();
    await Promise.resolve();

    expect(setAiModelByProvider).toHaveBeenNthCalledWith(
      1,
      'ollama',
      'gemma3:1b'
    );
    expect(setAiModelByProvider).toHaveBeenNthCalledWith(
      2,
      'ollama',
      'deepseek-r1:8b'
    );
    expect(setProviderModelErrorCode).not.toHaveBeenCalledWith(
      'ollama',
      'provider_not_configured'
    );
  });
});
