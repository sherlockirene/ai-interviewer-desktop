import { describe, expect, it, vi } from 'vitest';

import { parseProviderCatalogResponse } from 'preload/auth/authProviderCatalogParser';
import { createCapabilityBindingId } from 'shared/capabilities/capabilitySelection';
import { syncProviderCatalogOnAuthenticated } from '../providerCatalogSync';
import { syncSttProviderCatalog } from '../catalogSync/sttCatalogSync';
import { createSettingsMock, seedCapabilityRoute } from './helpers';

describe('syncProviderCatalogOnAuthenticated - STT Domain', () => {
  it('已有失效 STT 首选时保留选择，避免静默回落本地服务', async () => {
    const settings = createSettingsMock();
    const bindingId = createCapabilityBindingId({ domain: 'stt', providerId: 'tencent-asr', serviceId: 'tencent-sentence', source: 'byok', secretsProfileId: 'default', credentialId: 'test-key' });
    seedCapabilityRoute(settings, { bindingId, domain: 'stt', providerId: 'tencent-asr', serviceId: 'tencent-sentence', source: 'byok', secretsProfileId: 'default', credentialId: 'test-key', validation: 'invalid' });
    await syncProviderCatalogOnAuthenticated({ catalog: { aiProviders: [], sttProviders: [] }, settings, authenticatedUserId: 'u-1', runtimeSttServiceKeys: ['local-sherpa-onnx:streaming-zipformer-zh-int8'] });
    expect(settings.setCapabilitySelection).not.toHaveBeenCalled();
    expect(settings.clearCapabilitySelection).not.toHaveBeenCalledWith('stt', 'account_restore');
  });

  it('removes an undisclosed Server Service without removing the same provider BYOK binding', () => {
    const settings = createSettingsMock();
    const serverSentenceBindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
    });
    const serverRealtimeBindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'server',
    });
    const byokRealtimeBindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'tencent-default',
    });
    settings.capabilityBindingsById = {
      [serverSentenceBindingId]: {
        bindingId: serverSentenceBindingId,
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'server',
        validation: 'valid',
      },
      [serverRealtimeBindingId]: {
        bindingId: serverRealtimeBindingId,
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-realtime',
        source: 'server',
        validation: 'valid',
      },
      [byokRealtimeBindingId]: {
        bindingId: byokRealtimeBindingId,
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-realtime',
        source: 'byok',
        secretsProfileId: 'default',
        credentialId: 'tencent-default',
        validation: 'valid',
      },
    };

    syncSttProviderCatalog({
      catalog: {
        aiProviders: [],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            providers: ['tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {
              'tencent-asr': { serviceIds: ['tencent-sentence'] },
            },
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings,
      getLatestSettings: () => settings,
      serverSyncedAt: 1_700_000_000_000,
      /** 中文：运行时注册了腾讯两个适配器，但账户目录只授权 Server 一句话服务。 */
      runtimeSttServiceKeys: [
        'tencent-asr:tencent-sentence',
        'tencent-asr:tencent-realtime',
      ],
    });

    expect(settings.removeCapabilityBindingsById).toHaveBeenCalledWith([
      serverRealtimeBindingId,
    ]);
    expect(settings.removeCapabilityBindingsById).not.toHaveBeenCalledWith([
      byokRealtimeBindingId,
    ]);
  });

  it('keeps the packaged sherpa local Service visible from the runtime registry', () => {
    const settings = createSettingsMock();

    syncSttProviderCatalog({
      catalog: {
        aiProviders: [],
        sttProviders: [],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            /** 中文：账户目录没有本地 Provider；本地能力来自当前应用实例。 */
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings,
      getLatestSettings: () => settings,
      serverSyncedAt: 1_700_000_000_000,
      /** 中文：Preload Registry 已实际装配随包 sherpa Service。 */
      runtimeSttServiceKeys: [
        'local-sherpa-onnx:streaming-zipformer-zh-int8',
      ],
    });

    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      expect.arrayContaining(['local-sherpa-onnx'])
    );
    expect(settings.upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'stt',
        providerId: 'local-sherpa-onnx',
        serviceId: 'streaming-zipformer-zh-int8',
        source: 'local',
        validation: 'valid',
      })
    );
  });

  it('keeps a validated formal BYOK provider visible when the Server catalog omits it', () => {
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.stt = ['macos'];
    settings.capabilityBindingsById = {
      /** 中文：正式 Binding 代表设置页已经验证过 Tencent BYOK。 */
      'stt:tencent-asr:tencent-sentence:byok:profile-a': {
        bindingId: 'stt:tencent-asr:tencent-sentence:byok:profile-a',
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'profile-a',
        credentialId: 'tencent-key-a',
        validation: 'valid',
      },
    };

    syncSttProviderCatalog({
      catalog: {
        aiProviders: [],
        sttProviders: [],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            /** 中文：本次账户目录只提供 macOS，不提供 Tencent Server。 */
            providers: ['macos'],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings,
      getLatestSettings: () => settings,
      serverSyncedAt: 1_700_000_000_000,
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      expect.arrayContaining(['macos', 'tencent-asr'])
    );
  });

  it('keeps a dev server streaming mock in the server-managed STT catalog', async () => {
    const settings = createSettingsMock();

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: ['aliyun-stt-mock'],
        providersByDomain: {
          ai: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            /** 中文：开发 mock 由认证目录声明为 Server 能力。 */
            providers: ['aliyun-stt-mock'],
            serverManagedProviders: ['aliyun-stt-mock'],
            providerConfigs: {
              'aliyun-stt-mock': {
                /** 中文：服务端明确开放开发 Mock 的唯一 Service。 */
                serviceIds: ['aliyun-streaming-mock'],
                /** 中文：mock 长连接服务的开发地址。 */
                url: 'http://localhost:8788/mock/stt/v1',
                /** 中文：mock 服务用于设置展示的确定性模型。 */
                allowedModels: ['paraformer-stream-mock'],
                defaultModel: 'paraformer-stream-mock',
              },
            },
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user-dev-mock',
    });

    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith('stt', [
      'aliyun-stt-mock',
    ]);
    expect(settings.setDomainServerManagedProviders).toHaveBeenCalledWith(
      'stt',
      ['aliyun-stt-mock']
    );
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId:
        'stt:aliyun-stt-mock:aliyun-streaming-mock:server::',
    }, 'account_restore');
    expect(settings.upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'stt',
        providerId: 'aliyun-stt-mock',
        serviceId: 'aliyun-streaming-mock',
        source: 'server',
        validation: 'valid',
      })
    );
  });

  it('preserves an existing Tencent BYOK source when the Server catalog adds the provider', async () => {
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.stt = ['macos'];
    /** 中文：正式 Selection 已冻结 Tencent BYOK；目录刷新不得改成 Server。 */
    settings.providerSourceByDomain.stt = {
      macos: 'local',
      openai: 'byok',
      /** 中文：用户已经明确选择 Tencent BYOK，目录刷新不得改成 Server。 */
      'tencent-asr': 'byok',
    };
    settings.sttLastValidatedAt = {
      macos: null,
      openai: null,
      'tencent-asr': 1_700_000_000_000,
    };
    settings.capabilityBindingsById = {
      'stt:tencent-asr:tencent-sentence:byok:legacy': {
        /** 中文：目录同步恢复时使用的已验证 Tencent BYOK Binding。 */
        bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'legacy:tencent-asr:default',
        credentialId: 'tencent-default',
        validation: 'valid',
      },
    };
    settings.capabilitySelectionByDomain.stt = {
      /** 中文：用户之前已冻结 Tencent 一句话 BYOK 能力。 */
      domain: 'stt',
      bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
    };
    /** 中文：BYOK 凭据存在时，Tencent 是可恢复的个人来源。 */
    settings.tencentAsrSecretId = 'valid-secret-id';
    settings.tencentAsrSecretKey = 'valid-secret-key';

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            /** 中文：目录同时提供 Tencent Server，但不应覆盖已有 BYOK 来源。 */
            providers: ['tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user-with-tencent-byok',
    });

    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'server'
    );
    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'byok'
    );
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
    }, 'account_restore');
  });

  it('creates Server bindings only for Services explicitly returned by the Server catalog', async () => {
    const settings = createSettingsMock();

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            /** 中文：Server 明确只开放一句话识别，持续识别不可被客户端猜测生成。 */
            providers: ['tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {
              'tencent-asr': {
                /** 中文：服务端当前实际可用的 STT Service 清单。 */
                serviceIds: ['tencent-sentence'],
              },
            },
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user-tencent-server',
    });

    expect(settings.upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'server',
        validation: 'valid',
      })
    );
    expect(settings.upsertCapabilityBinding).not.toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'tencent-asr',
        serviceId: 'tencent-realtime',
        source: 'server',
      })
    );
  });

  it('carries parsed Tencent Server services through sync into both capability bindings', async () => {
    const settings = createSettingsMock();
    const catalog = parseProviderCatalogResponse({
      aiProviders: [],
      sttProviders: ['tencent-asr'],
      providersByDomain: {
        ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        embedding: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
        stt: {
          providers: ['tencent-asr'],
          serverManagedProviders: ['tencent-asr'],
          providerConfigs: {
            'tencent-asr': {
              serviceIds: ['tencent-sentence', 'tencent-realtime'],
            },
          },
        },
        tts: [],
        ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
      },
    });
    if (!catalog) {
      throw new Error('Expected a valid parsed provider catalog');
    }

    await syncProviderCatalogOnAuthenticated({
      catalog,
      settings: settings as never,
      authenticatedUserId: 'user-tencent-server',
    });

    expect(settings.upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'server',
        validation: 'valid',
      })
    );
    expect(settings.upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'tencent-asr',
        serviceId: 'tencent-realtime',
        source: 'server',
        validation: 'valid',
      })
    );
  });

  it('keeps tencent-asr visible for pro/max user with BYOK credentials when server catalog excludes it', async () => {
    // Bug: pro/max users can't use server-source tencent-asr, but BYOK should still work
    // Server catalog for pro/max should NOT include tencent-asr in serverManagedProviders,
    // and may NOT include it in providers list at all
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.stt = ['macos', 'tencent-asr'];
    settings.providerSourceByDomain.stt = {
      macos: 'local',
      openai: 'byok',
      'tencent-asr': 'byok',  // User has BYOK credentials
    };
    settings.sttLastValidatedAt = {
      macos: null,
      openai: null,
      'tencent-asr': 1_700_000_000_000,  // Previously validated
    };
    settings.capabilityBindingsById = {
      'stt:tencent-asr:tencent-sentence:byok:legacy': {
        /** 中文：迁移后的 Tencent BYOK 一句话有效绑定。 */
        bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'legacy:tencent-asr:default',
        credentialId: 'tencent-default',
        validation: 'valid',
      },
    };
    settings.capabilitySelectionByDomain.stt = {
      domain: 'stt',
      bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
    };
    settings.tencentAsrSecretId = 'valid-secret-id';
    settings.tencentAsrSecretKey = 'valid-secret-key';
    settings.setDomainProviderHealth = vi.fn();

    // Simulate pro/max user login - server does NOT include tencent-asr at all
    // (neither in serverManagedProviders nor in providers list)
    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            // Server completely excludes tencent-asr for pro/max
            providers: ['macos'],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user_pro_1',
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    // tencent-asr should remain visible as BYOK provider (user has credentials and was validated)
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      expect.arrayContaining(['macos', 'tencent-asr'])
    );
    // 中文：正式选择应直接引用迁移后的完整 BYOK Binding。
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
    }, 'account_restore');
    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'byok'
    );
    // Health should be valid (has BYOK credentials and was validated)
    expect(settings.setDomainProviderHealth).toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      expect.objectContaining({
        status: 'valid',
      })
    );
  });

  it('falls back to macos when remembered server STT is unavailable and no Tencent BYOK exists', async () => {
    // 中文：记忆的 Server 能力失效后，按规则先尝试其他 Server，再尝试有效 BYOK；
    // macOS 是本机始终可用的非计费 STT 能力，因此应选择 macOS，而不是保留失效路由。
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.stt = ['macos', 'tencent-asr'];
    settings.providerSourceByDomain.stt = {
      macos: 'local',
      openai: 'byok',
      'tencent-asr': 'server',  // Was server source from free tier
    };
    settings.sttLastValidatedAt = {
      macos: null,
      openai: null,
      'tencent-asr': 1_700_000_000_000,  // Was validated when on free tier (via server)
    };
    seedCapabilityRoute(
      settings,
      {
        /** 中文：记忆中的 Server STT 路由，用于验证服务失效后的回退。 */
        bindingId: 'stt:tencent-asr:tencent-sentence:server::',
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'server',
        validation: 'valid',
      }
    );
    // NO BYOK credentials
    settings.tencentAsrSecretId = '';
    settings.tencentAsrSecretKey = '';
    settings.setDomainProviderHealth = vi.fn();

    // Simulate pro/max user login - server no longer manages tencent-asr
    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            // Server does NOT include tencent-asr for pro/max
            providers: ['macos'],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user_pro_3',
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    // 中文：当前没有可用的其他 Server 或 Tencent BYOK，最终应冻结 macOS 完整能力绑定。
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: 'stt:macos:macos-native:local::',
    }, 'account_restore');
  });

  it('falls back to BYOK for tencent-asr when server source is no longer available and user has BYOK credentials', async () => {
    // Bug: pro/max user who was on free tier with server-source tencent-asr
    // When they upgrade to pro/max, server no longer provides tencent-asr as server-managed
    // But if they have BYOK credentials, it should fallback to BYOK instead of showing error
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.stt = ['macos', 'tencent-asr'];
    settings.providerSourceByDomain.stt = {
      macos: 'local',
      openai: 'byok',
      'tencent-asr': 'server',  // Was server source from free tier
    };
    settings.sttLastValidatedAt = {
      macos: null,
      openai: null,
      'tencent-asr': 1_700_000_000_000,  // Was validated when on free tier
    };
    settings.capabilityBindingsById = {
      'stt:tencent-asr:tencent-sentence:server::': {
        /** 中文：当前冻结但账户已不再提供的 Tencent Server 路由。 */
        bindingId: 'stt:tencent-asr:tencent-sentence:server::',
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'server',
        validation: 'valid',
      },
      'stt:tencent-asr:tencent-sentence:byok:legacy': {
        /** 中文：迁移后的 Tencent BYOK 一句话有效绑定。 */
        bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'byok',
        secretsProfileId: 'legacy:tencent-asr:default',
        credentialId: 'tencent-default',
        validation: 'valid',
      },
    };
    settings.capabilitySelectionByDomain.stt = {
      domain: 'stt',
      bindingId: 'stt:tencent-asr:tencent-sentence:server::',
    };
    settings.tencentAsrSecretId = 'valid-secret-id';
    settings.tencentAsrSecretKey = 'valid-secret-key';
    settings.setDomainProviderHealth = vi.fn();

    // Simulate pro/max user login - server no longer manages tencent-asr
    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            // Server does NOT include tencent-asr in serverManagedProviders for pro/max
            providers: ['macos'],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user_pro_2',
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    // tencent-asr should remain visible (has BYOK credentials)
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      expect.arrayContaining(['macos', 'tencent-asr'])
    );
    // 中文：Server 失效后仍引用同一份已验证 BYOK Binding，而不是重新拼接 Provider/Source。
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: 'stt:tencent-asr:tencent-sentence:byok:legacy',
    }, 'account_restore');
    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'byok'  // Should fallback to byok since server no longer provides it
    );
    // Health should be valid (has BYOK credentials and was validated)
    expect(settings.setDomainProviderHealth).toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      expect.objectContaining({
        status: 'valid',
      })
    );
  });

  it('clears formal STT selection instead of writing a legacy route when no Service binding exists', async () => {
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.stt = ['tencent-asr'];
    settings.providerSourceByDomain.stt = {
      macos: 'local',
      openai: 'byok',
      'tencent-asr': 'server',
    };
    settings.sttLastValidatedAt = {
      macos: null,
      openai: null,
      'tencent-asr': 1_700_000_000_000,
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            /** 中文：目录有 Provider，但没有声明任何可执行 Service。 */
            providers: ['tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user-without-stt-service',
    });

    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('stt', 'account_restore');
    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'server'
    );
  });
});
