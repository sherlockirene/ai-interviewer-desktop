import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  cacheValidatedSttCredentialSnapshot,
  getSttCredentialRuntimeConfigsByCredential,
  initializeSttCredentialRuntime,
  removeValidatedSttCredentialSnapshot,
  resetSttCredentialRuntimeForStories,
  restoreValidatedSttCredentials,
} from '../sttCredentialRuntime';

describe('STT 凭据运行时恢复', () => {
  it('生命周期复位后丢弃迟到的安全存储结果，不能重新填充已清空缓存', async () => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const restored = restoreValidatedSttCredentials({
      providerId: 'tencent-asr', source: 'byok', secretsProfileId: 'old-profile', credentialId: 'old-credential', bindingValidation: 'valid', requiredFields: ['secretId'],
      api: { revealCredentialField: async () => { await pending; return { value: 'late-secret-id' }; } },
    });
    resetSttCredentialRuntimeForStories();
    release();
    expect(await restored).toBeNull();
    expect(getSttCredentialRuntimeConfigsByCredential()).toEqual({});
  });
  beforeEach(() => {
    resetSttCredentialRuntimeForStories();
  });

  afterEach(() => {
    resetSttCredentialRuntimeForStories();
  });

  it('按 Provider、安全档案和凭据 ID 隔离缓存多个已验证配置', () => {
    cacheValidatedSttCredentialSnapshot({
      /** 中文：当前凭据所属 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：完整能力绑定引用的凭据档案。 */
      secretsProfileId: 'profile-a',
      credentialId: 'account-a',
      /** 中文：只保存在内存中的 Provider 专属配置。 */
      config: { appId: 'app-a', secretId: 'id-a', secretKey: 'key-a' },
    });
    cacheValidatedSttCredentialSnapshot({
      /** 中文：当前凭据所属 Provider。 */
      providerId: 'tencent-asr',
      /** 中文：第二套凭据必须与第一套独立保存。 */
      secretsProfileId: 'profile-b',
      credentialId: 'account-b',
      /** 中文：只保存在内存中的 Provider 专属配置。 */
      config: { appId: 'app-b', secretId: 'id-b', secretKey: 'key-b' },
    });

    expect(getSttCredentialRuntimeConfigsByCredential()).toEqual({
      'tencent-asr:profile-a:account-a': {
        appId: 'app-a',
        secretId: 'id-a',
        secretKey: 'key-a',
      },
      'tencent-asr:profile-b:account-b': {
        appId: 'app-b',
        secretId: 'id-b',
        secretKey: 'key-b',
      },
    });

    removeValidatedSttCredentialSnapshot({
      providerId: 'tencent-asr',
      secretsProfileId: 'profile-a',
      credentialId: 'account-a',
    });
    expect(getSttCredentialRuntimeConfigsByCredential()).toEqual({
      'tencent-asr:profile-b:account-b': {
        appId: 'app-b',
        secretId: 'id-b',
        secretKey: 'key-b',
      },
    });

    resetSttCredentialRuntimeForStories();
    expect(getSttCredentialRuntimeConfigsByCredential()).toEqual({});
  });

  it('设置页未挂载时，也能恢复已经验证过的 Tencent BYOK 凭据', async () => {
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(
          async (
            _providerId: string,
            _credentialId: string,
            field: string,
            _profileId: string
          ) => ({ value: field === 'secretId' ? 'AKID123456789012' : 'secret-key' })
        ),
    };

    const snapshot = await restoreValidatedSttCredentials({
      /** 中文：当前恢复的 STT Provider。 */
      providerId: 'tencent-asr',
      /** 中文：设置页已确认并保存的来源。 */
      source: 'byok',
      /** 中文：运行时只恢复正式 Binding 指定的凭据档案。 */
      secretsProfileId: 'profile-a',
      credentialId: 'default',
      /** 中文：设置页正式能力 Binding 已验证。 */
      bindingValidation: 'valid',
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(snapshot).toEqual({
      providerId: 'tencent-asr',
      secretsProfileId: 'profile-a',
      credentialId: 'default',
      config: {
        secretId: 'AKID123456789012',
        secretKey: 'secret-key',
      },
    });
    expect(api.revealCredentialField).toHaveBeenNthCalledWith(
      1,
      'tencent-asr',
      'default',
      'secretId',
      'profile-a'
    );
    expect(api.revealCredentialField).toHaveBeenNthCalledWith(
      2,
      'tencent-asr',
      'default',
      'secretKey',
      'profile-a'
    );
  });

  it('按 Binding 冻结的安全存储档案与凭据直接读取，不列举摘要或读取另一份档案', async () => {
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, _credentialId: string, field: string) => ({
          value: field === 'secretId' ? 'AKID-frozen' : 'secret-frozen',
        })),
    };

    const snapshot = await restoreValidatedSttCredentials({
      providerId: 'tencent-asr',
      source: 'byok',
      secretsProfileId: 'profile-frozen',
      credentialId: 'credential-frozen',
      bindingValidation: 'valid',
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(snapshot).toMatchObject({
      secretsProfileId: 'profile-frozen',
      credentialId: 'credential-frozen',
    });
    expect(api.revealCredentialField).toHaveBeenNthCalledWith(
      1,
      'tencent-asr',
      'credential-frozen',
      'secretId',
      'profile-frozen'
    );
    expect(api.revealCredentialField).toHaveBeenNthCalledWith(
      2,
      'tencent-asr',
      'credential-frozen',
      'secretKey',
      'profile-frozen'
    );
  });

  it('正式 Binding 已验证时，不依赖可能缺失的旧 Provider 验证时间戳恢复凭据', async () => {
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, _credentialId: string, field: string) => ({
          value: field === 'secretId' ? 'AKID123456789012' : 'secret-key',
        })),
    };

    const snapshot = await restoreValidatedSttCredentials({
      /** 中文：凭据只允许由已验证的正式 Binding 恢复。 */
      providerId: 'tencent-asr',
      /** 中文：用户冻结的是本地 BYOK 来源。 */
      source: 'byok',
      /** 中文：必须精确恢复该 Binding 指向的凭据档案。 */
      secretsProfileId: 'profile-a',
      credentialId: 'default',
      /** 中文：能力 Binding 已验证，但旧版 Provider 时间戳可能不存在。 */
      bindingValidation: 'valid',
      /** 中文：恢复字段来自当前 Tencent Service 能力声明。 */
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(snapshot?.config).toEqual({
      secretId: 'AKID123456789012',
      secretKey: 'secret-key',
    });
    expect(api.revealCredentialField).toHaveBeenCalledTimes(2);
  });

  it('Server 来源或未验证状态不读取 BYOK 凭据', async () => {
    const api = {
      revealCredentialField: vi.fn(),
    };

    await expect(
      restoreValidatedSttCredentials({
        /** 中文：Server 来源不得恢复任意 Provider 的 BYOK 凭据。 */
        providerId: 'tencent-asr',
        /** 中文：Server 来源不应读取或覆盖 BYOK 凭据。 */
        source: 'server',
        secretsProfileId: 'profile-a',
        credentialId: 'default',
        bindingValidation: 'valid',
        requiredFields: ['secretId', 'secretKey'],
        api,
      })
    ).resolves.toBeNull();

    await expect(
      restoreValidatedSttCredentials({
        /** 中文：没有设置页验证记录时，不能恢复安全存储中的任意凭据。 */
        providerId: 'tencent-asr',
        /** 中文：没有设置页验证记录时，运行时不能把密钥摘要当成有效凭据。 */
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId: 'default',
        bindingValidation: 'invalid',
        requiredFields: ['secretId', 'secretKey'],
        api,
      })
    ).resolves.toBeNull();

    expect(api.revealCredentialField).not.toHaveBeenCalled();
  });

  it('按正式能力绑定的凭据档案恢复对应 Tencent 凭据，不回退到默认档案', async () => {
    const revealedKeyIds: string[] = [];
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(
          async (
            _providerId: string,
            credentialId: string,
            field: string,
            _profileId: string
          ) => {
            revealedKeyIds.push(credentialId);
            return {
              value:
                field === 'secretId'
                  ? `AKID-${credentialId}`
                  : `secret-key-${credentialId}`,
            };
          }
        ),
    };

    const snapshot = await restoreValidatedSttCredentials({
      /** 中文：按 Provider 隔离安全存储读取。 */
      providerId: 'tencent-asr',
      /** 中文：设置页已冻结的完整 STT 能力来源。 */
      source: 'byok',
      /** 中文：该能力绑定对应的凭据档案，而不是默认凭据。 */
      secretsProfileId: 'profile-a',
      credentialId: 'account-b',
      /** 中文：设置页正式能力 Binding 已验证。 */
      bindingValidation: 'valid',
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(snapshot).toMatchObject({
      credentialId: 'account-b',
      config: {
        secretId: 'AKID-account-b',
        secretKey: 'secret-key-account-b',
      },
    });
    expect(revealedKeyIds).toEqual(['account-b', 'account-b']);
  });

  it('正式绑定的凭据不存在时直接读取失败，不列举或回退到 default', async () => {
    const api = {
      revealCredentialField: vi.fn().mockRejectedValue({ code: 'not_found' }),
    };

    const snapshot = await restoreValidatedSttCredentials({
      /** 中文：运行时必须严格恢复设置页选中的凭据档案。 */
      providerId: 'tencent-asr',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'account-b',
      bindingValidation: 'valid',
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(snapshot).toBeNull();
    expect(api.revealCredentialField).toHaveBeenCalledTimes(2);
    expect(api.revealCredentialField).toHaveBeenCalledWith(
      'tencent-asr',
      'account-b',
      expect.any(String),
      'profile-a'
    );
  });

  it('选中档案恢复后缓存到同一档案，供冻结路由读取', async () => {
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, credentialId: string, field: string) => ({
          value: field === 'secretId' ? `AKID-${credentialId}` : `secret-${credentialId}`,
        })),
    };

    await restoreValidatedSttCredentials({
      /** 中文：恢复的服务端路由来源仍由设置页选择的 Binding 决定。 */
      providerId: 'tencent-asr',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'account-b',
      bindingValidation: 'valid',
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(getSttCredentialRuntimeConfigsByCredential()).toEqual({
      'tencent-asr:profile-a:account-b': {
        secretId: 'AKID-account-b',
        secretKey: 'secret-account-b',
      },
    });
  });

  it('当前表单中的另一份完整凭据不能跳过所选档案恢复', async () => {
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, credentialId: string, field: string) => ({
          value: field === 'secretId' ? `AKID-${credentialId}` : `secret-${credentialId}`,
        })),
    };

    const snapshot = await restoreValidatedSttCredentials({
      /** 中文：设置表单字段可能还残留 default，但正式绑定已切到 account-b。 */
      providerId: 'tencent-asr',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'account-b',
      bindingValidation: 'valid',
      requiredFields: ['secretId', 'secretKey'],
      api,
    });

    expect(snapshot).toMatchObject({
      credentialId: 'account-b',
      config: {
        secretId: 'AKID-account-b',
        secretKey: 'secret-account-b',
      },
    });
  });

  it('restores a non-Tencent provider through the same generic contract', async () => {
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, _credentialId: string, field: string) => ({
          value: field === 'endpoint' ? 'http://127.0.0.1:9000' : 'model-a',
        })),
    };

    await expect(
      restoreValidatedSttCredentials({
        /** 中文：同一恢复契约可以承载未来的本地或云端 STT Provider。 */
        providerId: 'future-stt',
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId: 'local-model',
        bindingValidation: 'valid',
        requiredFields: ['endpoint', 'model'],
        api,
      })
    ).resolves.toEqual({
      providerId: 'future-stt',
      secretsProfileId: 'profile-a',
      credentialId: 'local-model',
      config: { endpoint: 'http://127.0.0.1:9000', model: 'model-a' },
    });
    expect(api.revealCredentialField).toHaveBeenCalledTimes(2);
  });

  it('应用级初始化没有正式 Tencent Binding 时不会从旧来源字段恢复凭据', async () => {
    await useSettingsStore.persist.rehydrate();
    const previous = useSettingsStore.getState();
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, _credentialId: string, field: string) => ({
          value: field === 'secretId' ? 'AKID123456789012' : 'secret-key',
        })),
    };

    try {
      vi.stubGlobal('window', { App: { byokSecrets: api } });
      useSettingsStore.setState({
        providerSourceByDomain: {
          ...previous.providerSourceByDomain,
          stt: {
            ...previous.providerSourceByDomain.stt,
            'tencent-asr': 'byok',
          },
        },
        capabilitySelectionByDomain: {
          ...previous.capabilitySelectionByDomain,
          // 中文：旧来源字段存在也不能替代正式能力选择。
          stt: undefined,
        },
        sttLastValidatedAt: {
          ...previous.sttLastValidatedAt,
          'tencent-asr': 1,
        },
        tencentAsrSecretId: '',
        tencentAsrSecretKey: '',
      });
      resetSttCredentialRuntimeForStories();

      await initializeSttCredentialRuntime();

      expect(useSettingsStore.getState()).toMatchObject({
        tencentAsrSecretId: '',
        tencentAsrSecretKey: '',
      });
    } finally {
      useSettingsStore.setState(previous);
      vi.unstubAllGlobals();
      resetSttCredentialRuntimeForStories();
    }
  });

  it('应用级初始化按当前 STT 能力选择恢复对应的凭据档案', async () => {
    await useSettingsStore.persist.rehydrate();
    const previous = useSettingsStore.getState();
    const api = {
      revealCredentialField: vi
        .fn()
        .mockImplementation(async (_providerId: string, credentialId: string, field: string) => ({
          value:
            field === 'secretId'
              ? `AKID-${credentialId}`
              : `secret-key-${credentialId}`,
        })),
    };

    try {
      vi.stubGlobal('window', { App: { byokSecrets: api } });
      useSettingsStore.setState({
        capabilityBindingsById: {
          ...previous.capabilityBindingsById,
          'stt:tencent-asr:tencent-sentence:byok:byok%3Atencent-asr%3Aaccount-b:': {
            bindingId:
              'stt:tencent-asr:tencent-sentence:byok:byok%3Atencent-asr%3Aaccount-b:',
            domain: 'stt',
            providerId: 'tencent-asr',
            serviceId: 'tencent-sentence',
            source: 'byok',
            secretsProfileId: 'profile-a',
            credentialId: 'account-b',
            validation: 'valid',
          },
        },
        capabilitySelectionByDomain: {
          ...previous.capabilitySelectionByDomain,
          stt: {
            domain: 'stt',
            bindingId:
              'stt:tencent-asr:tencent-sentence:byok:byok%3Atencent-asr%3Aaccount-b:',
          },
        },
        providerSourceByDomain: {
          ...previous.providerSourceByDomain,
          stt: {
            ...previous.providerSourceByDomain.stt,
            'tencent-asr': 'byok',
          },
        },
        sttLastValidatedAt: {
          ...previous.sttLastValidatedAt,
          // 中文：正式 Service Binding 有效时，不依赖旧 Provider 时间戳。
          'tencent-asr': null,
        },
        tencentAsrSecretId: '',
        tencentAsrSecretKey: '',
      });
      resetSttCredentialRuntimeForStories();

      await initializeSttCredentialRuntime();

      expect(api.revealCredentialField).toHaveBeenCalledWith(
        'tencent-asr',
        'account-b',
        'secretId',
        'profile-a'
      );
      expect(useSettingsStore.getState()).toMatchObject({
        tencentAsrSecretId: 'AKID-account-b',
        tencentAsrSecretKey: 'secret-key-account-b',
      });
    } finally {
      useSettingsStore.setState(previous);
      vi.unstubAllGlobals();
      resetSttCredentialRuntimeForStories();
    }
  });
});
