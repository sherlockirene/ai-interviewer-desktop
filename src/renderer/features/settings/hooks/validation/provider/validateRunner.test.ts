import { describe, expect, it, vi } from 'vitest';
import {
  createValidateOllamaModelRunner,
  createValidateProviderRunner,
} from './validateRunner';

describe('createValidateProviderRunner', () => {
  const createRunnerInput = () => {
    const providerService = {
      validate: vi.fn(),
      getState: vi.fn(),
      markProviderStale: vi.fn(),
    };
    const setDomainProviderSource = vi.fn();
    const setProviderModelCatalog = vi.fn();
    const persistByokSecret = vi.fn();
    const setProviderModelCapabilities = vi.fn();
    const runner = createValidateProviderRunner({
      providerService: providerService as never,
      setDomainProviderSource,
      setProviderModelCatalog,
      resolveProviderSource: () => 'server',
      setProviderModelCapabilities,
      resolveByokSecretPayload: () => ({ apiKey: 'sk-test' }),
      persistByokSecret,
      providerRuntimeConfigs: {
        openai: {
          apiKey: 'sk-openai',
          baseUrl: 'https://api.openai.com',
          model: 'gpt-4o-mini',
        },
        ollama: {
          apiKey: 'ollama-key',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
    });
    return {
      providerService,
      setDomainProviderSource,
      setProviderModelCatalog,
      persistByokSecret,
      setProviderModelCapabilities,
      runner,
    };
  };

  it('保存 TTS-only 凭据时复用安全存储且不改选 AI 来源', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue({ ok: true, models: ['qwen3-tts-flash'],
      modelCatalogsByDomain: { ai: [], tts: ['qwen3-tts-flash'] } });
    input.providerService.getState.mockReturnValue({ validation: { aliyun: { status: 'available' } }, validatedModels: {} });
    input.persistByokSecret.mockResolvedValue({ ok: true });
    const result = await input.runner('aliyun', { persistByok: true, persistMeta: {
      operation: 'create', credentialId: 'tts-key', secretsProfileId: 'default',
    } });
    expect(result.ok).toBe(true);
    expect(input.persistByokSecret).toHaveBeenCalledOnce();
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
    expect(input.setProviderModelCatalog).toHaveBeenCalledWith('aliyun', 'byok',
      { ai: [], tts: ['qwen3-tts-flash'] }, { secretsProfileId: 'default', credentialId: 'tts-key' });
  });

  it('TTS-only 目录省略 ai 字段时不会改选 AI 来源', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue({
      ok: true,
      models: ['voice-v1'],
      // 中文：纯 TTS Provider 只声明自己的模型域，不返回 AI 目录字段。
      modelCatalogsByDomain: { tts: ['voice-v1'] },
    });
    input.providerService.getState.mockReturnValue({
      validation: { 'voice-only': { status: 'available' } },
      validatedModels: { 'voice-only': ['voice-v1'] },
    });
    input.persistByokSecret.mockResolvedValue({ ok: true });

    const result = await input.runner('voice-only', {
      persistByok: true,
      persistMeta: {
        operation: 'create',
        credentialId: 'voice-key',
        secretsProfileId: 'default',
      },
    });

    expect(result.ok).toBe(true);
    expect(input.setProviderModelCatalog).toHaveBeenCalledWith(
      'voice-only',
      'byok',
      { tts: ['voice-v1'] },
      { secretsProfileId: 'default', credentialId: 'voice-key' }
    );
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('publishes capabilities returned by generic provider validation', async () => {
    const input = createRunnerInput();
    const capabilities = {
      'qwen3:8b': {
        reasoning: { supported: true, defaultEnabled: true },
      },
    };
    input.providerService.validate.mockResolvedValue({
      ok: true,
      models: ['qwen3:8b'],
      modelCapabilities: capabilities,
    });
    input.providerService.getState.mockReturnValue({
      validation: {
        ollama: { status: 'available' },
      },
      validatedModels: {
        ollama: ['qwen3:8b'],
      },
    });

    await input.runner('ollama');

    expect(input.setProviderModelCapabilities).toHaveBeenCalledWith(
      'ollama',
      'server',
      capabilities,
      undefined
    );
  });

  it('publishes the Ollama model catalog even when listing is not required to validate credentials', async () => {
    const input = createRunnerInput();
    const models = ['openbmb/minicpm5:latest', 'embeddinggemma:latest'];
    input.providerService.validate.mockResolvedValue({
      ok: true,
      models,
      modelCatalogsByDomain: {
        ai: ['openbmb/minicpm5:latest'],
        embedding: ['embeddinggemma:latest'],
      },
    });
    input.persistByokSecret.mockResolvedValue({ ok: true });
    input.providerService.getState.mockReturnValue({
      validation: {
        ollama: { status: 'available' },
      },
      validatedModels: {
        ollama: models,
      },
    });

    await input.runner('ollama', {
      persistByok: true,
      persistMeta: {
        operation: 'create',
        credentialId: 'ollama-account-1',
        secretsProfileId: 'settings-profile-a',
      },
    });

    expect(input.setProviderModelCatalog).toHaveBeenCalledWith(
      'ollama',
      'byok',
      {
        ai: ['openbmb/minicpm5:latest'],
        embedding: ['embeddinggemma:latest'],
      },
      {
        credentialId: 'ollama-account-1',
        secretsProfileId: 'settings-profile-a',
      }
    );
  });

  it('clears cached capabilities when generic provider validation fails', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue({ ok: false });
    input.providerService.getState.mockReturnValue({
      validation: {
        ollama: { status: 'error', errorCode: 'retryable' },
      },
      validatedModels: {
        ollama: [],
      },
    });

    await input.runner('ollama');

    expect(input.setProviderModelCapabilities).toHaveBeenCalledWith(
      'ollama',
      'server',
      null,
      undefined
    );
  });

  it('persists byok secret after successful byok validation', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });
    input.persistByokSecret.mockResolvedValue({ ok: true, skipped: false });

    await input.runner('openai', { persistByok: true });

    expect(input.setDomainProviderSource).toHaveBeenCalledWith(
      'ai',
      'openai',
      'byok'
    );
    expect(input.persistByokSecret).toHaveBeenCalledWith('openai', {
      apiKey: 'sk-test',
      baseUrl: 'https://api.openai.com',
    }, undefined);
    expect(input.persistByokSecret.mock.invocationCallOrder[0]).toBeLessThan(
      input.setDomainProviderSource.mock.invocationCallOrder[0]
    );
    expect(input.setProviderModelCatalog.mock.invocationCallOrder[0]).toBeLessThan(
      input.setDomainProviderSource.mock.invocationCallOrder[0]
    );
  });

  it('编辑已选凭据时保留设置选择，只更新精确档案', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue({
      ok: true,
      models: ['gpt-4o-mini'],
    });
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });
    input.persistByokSecret.mockResolvedValue({ ok: true, skipped: false });

    const result = await input.runner('openai', {
      persistByok: true,
      persistMeta: {
        operation: 'update',
        credentialId: 'selected-openai-account',
        label: 'Work key',
        secretsProfileId: 'settings-profile-a',
      },
    });

    expect(result).toEqual({ ok: true });
    expect(input.persistByokSecret).toHaveBeenCalledWith(
      'openai',
      {
        apiKey: 'sk-test',
        baseUrl: 'https://api.openai.com',
      },
      {
        operation: 'update',
        credentialId: 'selected-openai-account',
        label: 'Work key',
        secretsProfileId: 'settings-profile-a',
      }
    );
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('fails openai validate when model list is empty', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: [],
      },
    });

    const result = await input.runner('openai');

    expect(result).toEqual({
      ok: false,
      errorCode: 'provider_not_configured',
    });
    expect(input.providerService.markProviderStale).toHaveBeenCalledWith(
      'openai'
    );
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('uses default OpenAI base url when input base url is empty', async () => {
    const providerService = {
      validate: vi.fn().mockResolvedValue(undefined),
      getState: vi.fn().mockReturnValue({
        validation: {
          openai: { status: 'available' },
        },
        validatedModels: {
          openai: ['gpt-4o-mini'],
        },
      }),
      markProviderStale: vi.fn(),
    };
    const runner = createValidateProviderRunner({
      providerService: providerService as never,
      setDomainProviderSource: vi.fn(),
      resolveByokSecretPayload: () => ({ apiKey: 'sk-test' }),
      providerRuntimeConfigs: {
        openai: {
          apiKey: 'sk-openai',
          baseUrl: '',
          model: 'gpt-4o-mini',
        },
        ollama: {
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: 'llama3',
        },
      },
    });

    await runner('openai');

    expect(providerService.validate).toHaveBeenCalledWith('openai', {
      providerConfigs: {
        openai: expect.objectContaining({
          baseUrl: 'https://api.openai.com/v1',
        }),
      },
    });
  });

  it('does not persist when validation does not pass', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'error' },
      },
      validatedModels: {
        openai: [],
      },
    });

    await input.runner('openai');

    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
    expect(input.persistByokSecret).not.toHaveBeenCalled();
  });

  it('reports secure-storage failure after provider validation instead of invalid credentials', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });
    input.persistByokSecret.mockResolvedValue({
      ok: false,
      code: 'encryption_unavailable',
    });

    const result = await input.runner('openai', { persistByok: true });

    expect(result).toEqual({
      ok: false,
      errorCode: 'credential_storage_unavailable',
    });
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('does not label a credential file write error as a Keychain availability error', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });
    input.persistByokSecret.mockResolvedValue({
      ok: false,
      code: 'io_error',
    });

    const result = await input.runner('openai', { persistByok: true });

    expect(result).toEqual({
      ok: false,
      errorCode: 'credential_save_failed',
    });
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('does not activate BYOK when secure persistence is unavailable', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });
    const runnerWithoutPersistence = createValidateProviderRunner({
      providerService: input.providerService as never,
      setDomainProviderSource: input.setDomainProviderSource,
      resolveByokSecretPayload: () => ({ apiKey: 'sk-test' }),
      providerRuntimeConfigs: {
        openai: { apiKey: '', baseUrl: 'https://api.openai.com', model: '' },
      },
    });

    const result = await runnerWithoutPersistence('openai', {
      persistByok: true,
    });

    expect(result).toEqual({
      ok: false,
      errorCode: 'credential_storage_unavailable',
    });
    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('does not persist when persistByok is false', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });

    await input.runner('openai');

    expect(input.setDomainProviderSource).not.toHaveBeenCalled();
    expect(input.persistByokSecret).not.toHaveBeenCalled();
  });

  it('applies provider-scoped config override without hardcoded resolver branches', async () => {
    const input = createRunnerInput();
    input.providerService.validate.mockResolvedValue(undefined);
    input.providerService.getState.mockReturnValue({
      validation: {
        openai: { status: 'available' },
      },
      validatedModels: {
        openai: ['gpt-4o-mini'],
      },
    });

    await input.runner('openai', {
      configOverride: {
        openai: {
          baseUrl: 'https://example-openai-proxy.test/v1',
        },
      },
    });

    expect(input.providerService.validate).toHaveBeenCalledWith('openai', {
      providerConfigs: {
        openai: expect.objectContaining({
          baseUrl: 'https://example-openai-proxy.test/v1',
        }),
      },
    });
  });

  it('persists in byok add flow when persistByok is true', async () => {
    const providerService = {
      validate: vi.fn().mockResolvedValue(undefined),
      getState: vi.fn().mockReturnValue({
        validation: {
          ollama: { status: 'available' },
        },
        validatedModels: {
          ollama: [],
        },
      }),
    };
    const setDomainProviderSource = vi.fn();
    const persistByokSecret = vi.fn().mockResolvedValue({
      ok: true,
      skipped: false,
    });
    const runner = createValidateProviderRunner({
      providerService: providerService as never,
      setDomainProviderSource,
      resolveByokSecretPayload: () => ({
        apiKey: 'ollama-key',
        baseUrl: 'http://localhost:11434',
      }),
      persistByokSecret,
      providerRuntimeConfigs: {
        openai: {
          apiKey: '',
          baseUrl: '',
          model: '',
        },
        ollama: {
          apiKey: 'ollama-key',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
    });

    await runner('ollama', { persistByok: true });

    expect(setDomainProviderSource).toHaveBeenCalledWith(
      'ai',
      'ollama',
      'byok'
    );
    expect(persistByokSecret).toHaveBeenCalledOnce();
  });
});

describe('createValidateOllamaModelRunner', () => {
  it('验证期间切换凭据，结果仍交给发起验证时冻结的回写入口', async () => {
    let resolve!: (value: unknown) => void;
    const original = vi.fn();
    const replacement = vi.fn();
    let currentSink = original;
    const runner = createValidateOllamaModelRunner({ validationFacade: { validateProviderModel: () => new Promise(done => { resolve = done; }) } as never,
      resolveConfig: () => ({ apiKey: '', baseUrl: 'http://fixture' }),
      captureModelCapabilitySink: () => currentSink,
    });
    const pending = runner('model');
    currentSink = replacement;
    resolve({ ok: true, modelCapabilities: { model: { inputModalities: ['text'] } } });
    await pending;
    expect(original).toHaveBeenCalledWith('model', { inputModalities: ['text'] });
    expect(replacement).not.toHaveBeenCalled();
  });
  it('publishes capabilities discovered during single-model validation', async () => {
    const onModelCapability = vi.fn();
    const validationFacade = {
      validateProviderModel: vi.fn().mockResolvedValue({
        ok: true,
        modelCapabilities: {
          'qwen3:8b': {
            reasoning: { supported: true, defaultEnabled: true },
          },
        },
      }),
    };

    const runner = createValidateOllamaModelRunner({
      validationFacade: validationFacade as never,
      resolveConfig: () => ({
        apiKey: '',
        baseUrl: 'http://localhost:11434',
      }),
      onModelCapability,
    });

    await runner('qwen3:8b');

    expect(onModelCapability).toHaveBeenCalledWith('qwen3:8b', {
      reasoning: { supported: true, defaultEnabled: true },
    });
  });

  it('uses newly saved BYOK config when validating its default model', async () => {
    const validationFacade = {
      validateProviderModel: vi.fn().mockResolvedValue({ ok: true }),
    };
    const runner = createValidateOllamaModelRunner({
      validationFacade: validationFacade as never,
      resolveConfig: () => ({
        apiKey: 'stale-key',
        baseUrl: 'http://localhost:11434',
      }),
    });

    await runner('openbmb/minicpm5:latest', {
      configOverride: {
        apiKey: 'new-key',
        baseUrl: 'http://127.0.0.1:11435',
      },
    });

    expect(validationFacade.validateProviderModel).toHaveBeenCalledWith(
      'ollama',
      {
        providerConfigs: {
          ollama: {
            apiKey: 'new-key',
            baseUrl: 'http://127.0.0.1:11435',
            model: 'openbmb/minicpm5:latest',
          },
        },
      }
    );
  });
});
