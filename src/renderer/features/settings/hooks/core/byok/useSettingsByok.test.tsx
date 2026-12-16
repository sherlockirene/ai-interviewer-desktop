// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import * as settingsByokModule from './useSettingsByok';
import { useSettingsByok } from './useSettingsByok';

describe('useSettingsByok', () => {
  it('不导出已无生产调用者的旧 BYOK 状态别名', () => {
    expect(Object.keys(settingsByokModule)).not.toContain(
      'useSettingCoreByokAddState'
    );
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'App');
    useSettingsStore.getState().setByokActiveProfileId('default');
  });

  it('取消尚未完成的凭据读取后，不把迟到的密钥写入编辑草稿', async () => {
    const fieldResolvers: Array<(result: { value: string }) => void> = [];
    const byokSecrets = {
      listCredentialSummaries: vi
        .fn()
        .mockResolvedValue([{ credentialId: 'credential-a' }]),
      revealCredentialField: vi.fn(
        () =>
          new Promise<{ value: string }>(resolve => {
            fieldResolvers.push(resolve);
          })
      ),
    };
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { byokSecrets },
    });
    const hook = renderHook(() =>
      useSettingsByok({
        initialOllamaBaseUrl: 'http://localhost:11434',
        initialOpenAiBaseUrl: 'https://api.openai.com/v1',
        initialVolcengineBaseUrl: '',
        initialAliyunBaseUrl: '',
        providerValidation: {
          handleValidateOllama: vi.fn().mockResolvedValue({ ok: true }),
          validateProvider: vi.fn().mockResolvedValue({ ok: true }),
        },
        sttValidation: {
          validateSttProviderById: vi.fn().mockResolvedValue({ ok: true }),
        },
        setProviderRuntimeConfigField: vi.fn(),
        onByokKeysRefresh: vi.fn(),
      })
    );

    let editPromise: Promise<boolean> | undefined;
    act(() => {
      editPromise = hook.result.current.handleByokCredentialEdit({
        domain: 'ai',
        providerId: 'openai',
        credentialId: 'credential-a',
        secretsProfileId: 'default',
      });
    });
    await waitFor(() => {
      expect(byokSecrets.revealCredentialField).toHaveBeenCalledTimes(2);
    });
    act(() => {
      hook.result.current.handleByokAddCancel();
    });
    await act(async () => {
      fieldResolvers.forEach((resolve, index) => {
        resolve({ value: `secret-${index}` });
      });
      await expect(editPromise).resolves.toBe(false);
    });

    expect(hook.result.current.editingCredentialId).toBeNull();
    expect(hook.result.current.byokAddFieldValues['openai.apiKey']).toBe('');
    expect(hook.result.current.byokAddFieldValues['openai.baseUrl']).toBe('');
  });

  it('取消新增表单时清除当前 Provider 的凭据草稿', () => {
    const hook = renderHook(() =>
      useSettingsByok({
        initialOllamaBaseUrl: 'http://localhost:11434',
        initialOpenAiBaseUrl: 'https://api.openai.com/v1',
        initialVolcengineBaseUrl: '',
        initialAliyunBaseUrl: '',
        providerValidation: {
          handleValidateOllama: vi.fn().mockResolvedValue({ ok: true }),
          validateProvider: vi.fn().mockResolvedValue({ ok: true }),
        },
        sttValidation: {
          validateSttProviderById: vi.fn().mockResolvedValue({ ok: true }),
        },
        setProviderRuntimeConfigField: vi.fn(),
        onByokKeysRefresh: vi.fn(),
      })
    );
    act(() => {
      hook.result.current.setByokAddFieldValue('openai.apiKey', 'sk-secret');
      hook.result.current.handleByokAddCancel();
    });

    expect(hook.result.current.byokAddFieldValues['openai.apiKey']).toBe('');
    expect(hook.result.current.byokAddFieldValues['openai.baseUrl']).toBe('');
  });

  it('BYOK 凭据验证并保存成功后清除当前 Provider 的敏感草稿', async () => {
    const validateProvider = vi.fn().mockResolvedValue({ ok: true });
    const hook = renderHook(() =>
      useSettingsByok({
        initialOllamaBaseUrl: 'http://localhost:11434',
        initialOpenAiBaseUrl: 'https://api.openai.com/v1',
        initialVolcengineBaseUrl: '',
        initialAliyunBaseUrl: '',
        providerValidation: {
          handleValidateOllama: vi.fn().mockResolvedValue({ ok: true }),
          validateProvider,
        },
        sttValidation: {
          validateSttProviderById: vi.fn().mockResolvedValue({ ok: true }),
        },
        setProviderRuntimeConfigField: vi.fn(),
        onByokKeysRefresh: vi.fn(),
      })
    );
    act(() => {
      hook.result.current.setByokAddFieldValue('openai.apiKey', 'sk-secret');
      hook.result.current.setByokAddFieldValue(
        'openai.baseUrl',
        'https://custom.example/v1'
      );
      hook.result.current.setByokAddLabel('Personal');
    });

    await act(async () => {
      await expect(hook.result.current.handleByokAddSubmit()).resolves.toMatchObject(
        { ok: true, secretsProfileId: 'default' }
      );
    });

    expect(validateProvider).toHaveBeenCalledOnce();
    expect(hook.result.current.byokAddFieldValues['openai.apiKey']).toBe('');
    expect(hook.result.current.byokAddFieldValues['openai.baseUrl']).toBe('');
    expect(hook.result.current.byokAddLabel).toBe('');
  });

  it('切换新增 Provider 时清除离开的 Provider 凭据草稿', () => {
    const hook = renderHook(() =>
      useSettingsByok({
        initialOllamaBaseUrl: 'http://localhost:11434',
        initialOpenAiBaseUrl: 'https://api.openai.com/v1',
        initialVolcengineBaseUrl: '',
        initialAliyunBaseUrl: '',
        providerValidation: {
          handleValidateOllama: vi.fn().mockResolvedValue({ ok: true }),
          validateProvider: vi.fn().mockResolvedValue({ ok: true }),
        },
        sttValidation: {
          validateSttProviderById: vi.fn().mockResolvedValue({ ok: true }),
        },
        setProviderRuntimeConfigField: vi.fn(),
        onByokKeysRefresh: vi.fn(),
      })
    );
    act(() => {
      hook.result.current.setByokAddFieldValue('openai.apiKey', 'sk-secret');
      hook.result.current.setByokAddProvider('ollama');
    });

    expect(hook.result.current.byokAddProvider).toBe('ollama');
    expect(hook.result.current.byokAddFieldValues['openai.apiKey']).toBe('');
  });

  it('验证调用意外抛错时收敛为表单错误态而不遗留 validating', async () => {
    const hook = renderHook(() =>
      useSettingsByok({
        initialOllamaBaseUrl: 'http://localhost:11434',
        initialOpenAiBaseUrl: 'https://api.openai.com/v1',
        initialVolcengineBaseUrl: '',
        initialAliyunBaseUrl: '',
        providerValidation: {
          handleValidateOllama: vi.fn().mockResolvedValue({ ok: true }),
          validateProvider: vi.fn().mockRejectedValue(
            new Error('unexpected provider validation failure')
          ),
        },
        sttValidation: {
          validateSttProviderById: vi.fn().mockResolvedValue({ ok: true }),
        },
        setProviderRuntimeConfigField: vi.fn(),
        onByokKeysRefresh: vi.fn(),
      })
    );
    act(() => {
      hook.result.current.setByokAddFieldValue('openai.apiKey', 'sk-secret');
    });

    await act(async () => {
      await expect(hook.result.current.handleByokAddSubmit()).resolves.toMatchObject(
        { ok: false }
      );
    });

    expect(hook.result.current.byokAddStatus).toBe('error');
    expect(hook.result.current.byokAddErrorMessage).toBeTruthy();
  });

  it('在提交开始时冻结全局档案并将同一身份交给验证保存', async () => {
    const validateProvider = vi.fn().mockResolvedValue({ ok: true });
    useSettingsStore.getState().setByokActiveProfileId('profile-at-submit');
    const hook = renderHook(() =>
      useSettingsByok({
        initialOllamaBaseUrl: 'http://localhost:11434',
        initialOpenAiBaseUrl: 'https://api.openai.com/v1',
        initialVolcengineBaseUrl: '',
        initialAliyunBaseUrl: '',
        providerValidation: {
          handleValidateOllama: vi.fn().mockResolvedValue({ ok: true }),
          validateProvider,
        },
        sttValidation: {
          validateSttProviderById: vi.fn().mockResolvedValue({ ok: true }),
        },
        setProviderRuntimeConfigField: vi.fn(),
        onByokKeysRefresh: vi.fn(),
      })
    );

    await act(async () => {
      hook.result.current.setByokAddFieldValue('openai.apiKey', 'sk-secret');
      const result = await hook.result.current.handleByokAddSubmit();
      expect(result).toMatchObject({
        ok: true,
        credentialId: expect.any(String),
        secretsProfileId: 'profile-at-submit',
      });
    });

    expect(validateProvider).toHaveBeenCalledWith(
      'openai',
      expect.objectContaining({
        persistMeta: expect.objectContaining({
          secretsProfileId: 'profile-at-submit',
        }),
      })
    );
  });
});
