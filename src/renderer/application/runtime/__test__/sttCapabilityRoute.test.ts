import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  resolveSttCapabilityRoute as resolveSttCapabilityRouteResult,
  getSelectedSttCapabilityRoute,
  type SttCapabilityRequirement,
  type SttCapabilitySettingsSnapshot,
} from '../factories/sttCapabilityRoute';
import { STT_LIVE_CAPABILITY_REQUIREMENT } from 'shared/stt/capabilityRoute';
import {
  STT_PROVIDER_CAPABILITIES,
  getSttServiceCapabilityForRoute,
  type SttProviderCapability,
} from 'shared/stt/providerCapabilities';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityBindingId } from 'shared/capabilities/capabilitySelection';
import type { SttProviderId } from 'shared/stt/types';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  createSttCredentialRuntimeKey,
  resetSttCredentialRuntimeForStories,
} from '../bootstrap/sttCredentialRuntime';

beforeEach(() => {
  vi.stubGlobal('window', {
    App: {
      capabilities: {
        /** 中文：模拟 Preload 已注册的 Tencent 两种 STT Service。 */
        getSnapshot: () => ({
          providersByDomain: { ai: [], embedding: [], ocr: [] },
          sttServiceKeys: [
            'tencent-asr:tencent-sentence',
            'tencent-asr:tencent-realtime',
          ],
        }),
      },
    },
  });
});

afterEach(() => {
  useSettingsStore.setState(DEFAULT_SETTINGS);
  resetSttCredentialRuntimeForStories();
  vi.unstubAllGlobals();
});

const resolveSttCapabilityRoute = (
  /** 中文：测试使用的 STT 设置快照。 */
  settings: SttCapabilitySettingsSnapshot,
  /** 中文：测试使用的业务执行意图。 */
  requirement?: SttCapabilityRequirement
) => {
  const result = resolveSttCapabilityRouteResult(settings, requirement);
  return result.status === 'available' ? result.route : null;
};

type LegacyRouteTestOverrides = {
  /** 中文：旧测试快照的 Provider 覆盖，只用于构造新的完整 Binding。 */
  selectedProvider?: string | null;
  /** 中文：旧测试快照的来源覆盖，只用于构造新的完整 Binding。 */
  providerSourceByProvider?: Record<string, 'local' | 'byok' | 'server'>;
  /** 中文：旧测试快照的模型覆盖，只用于构造新的完整 Binding。 */
  selectedModelByProvider?: Record<string, string>;
  /** 中文：旧测试快照的 Service 覆盖，只用于构造新的完整 Binding。 */
  selectedServiceByProvider?: Record<string, string>;
  /** 中文：旧测试中的健康状态覆盖，转换为绑定验证状态。 */
  healthStatus?: 'valid' | 'invalid' | null;
};

const testCredentialId = 'test-credential';
const testSecretsProfileId = 'test-profile';

const createTencentCredentialConfig = (
  /** 中文：模拟安全存储已按冻结凭据身份恢复的腾讯配置。 */
  config: Readonly<Record<string, unknown>>
): SttCapabilitySettingsSnapshot['providerConfigByCredential'] => ({
  [createSttCredentialRuntimeKey({
    providerId: 'tencent-asr',
    secretsProfileId: testSecretsProfileId,
    credentialId: testCredentialId,
  })]: config,
});

const createSettings = (
  /** 中文：覆盖当前 STT 设置的最小路由快照。 */
  overrides: Partial<SttCapabilitySettingsSnapshot> & LegacyRouteTestOverrides = {}
): SttCapabilitySettingsSnapshot => {
  const {
    selectedProvider,
    providerSourceByProvider,
    selectedModelByProvider,
    selectedServiceByProvider,
    healthStatus,
    ...routeOverrides
  } = overrides;
  const defaultBinding: CapabilityBinding = {
    bindingId: 'stt:openai:openai-window:byok:test-profile:test-credential',
    domain: 'stt',
    providerId: 'openai',
    serviceId: 'openai-window',
    source: 'byok',
    secretsProfileId: 'test-profile',
    credentialId: testCredentialId,
    modelId: 'whisper-1',
    validation: 'valid',
  };
  const hasLegacyOverride =
    selectedProvider !== undefined ||
    providerSourceByProvider !== undefined ||
    selectedModelByProvider !== undefined ||
    selectedServiceByProvider !== undefined ||
    healthStatus !== undefined;
  let capabilitySelection: CapabilitySelection | null = {
    domain: 'stt' as const,
    bindingId: defaultBinding.bindingId,
  };
  let capabilityBindingsById: Record<string, CapabilityBinding> = {
    [defaultBinding.bindingId]: defaultBinding,
  };

  if (hasLegacyOverride) {
    const providerId = selectedProvider ?? 'openai';
    const source = providerSourceByProvider?.[providerId] ?? 'byok';
    const serviceId =
      selectedServiceByProvider?.[providerId] ??
      (providerId === defaultBinding.providerId
        ? defaultBinding.serviceId
        : undefined);
    if (selectedProvider === null || !serviceId) {
      capabilitySelection = null;
      capabilityBindingsById = {};
    } else {
      const secretsProfileId = source === 'byok' ? testSecretsProfileId : undefined;
      const credentialId = source === 'byok' ? testCredentialId : undefined;
      const bindingId = createCapabilityBindingId({
        domain: 'stt',
        providerId,
        serviceId,
        source,
        secretsProfileId,
        credentialId,
        modelId: selectedModelByProvider?.[providerId],
      });
      const binding: CapabilityBinding = {
        bindingId,
        domain: 'stt',
        providerId,
        serviceId,
        source,
        ...(secretsProfileId ? { secretsProfileId } : {}),
        ...(credentialId ? { credentialId } : {}),
        ...(selectedModelByProvider?.[providerId]
          ? { modelId: selectedModelByProvider[providerId] }
          : {}),
        validation: healthStatus === 'invalid' ? 'invalid' : 'valid',
      };
      capabilitySelection = { domain: 'stt', bindingId };
      capabilityBindingsById = { [bindingId]: binding };
    }
  }

  return {
    capabilitySelection,
    capabilityBindingsById,
    /** 中文：默认测试运行时确实注册了 OpenAI 当前窗口 Service。 */
    runtimeAvailableServiceKeys: ['openai:openai-window'],
    ...routeOverrides,
  };
};

describe('STT 能力路由设置边界', () => {
  it('已选择的安全 BYOK 档案未恢复时拒绝路由，不从旧设置字段重建凭据', () => {
    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'credential-profile-a',
      credentialId: 'credential-a',
    });
    const binding: CapabilityBinding = {
      /** 中文：测试绑定代表设置页已经验证并冻结的一句话能力。 */
      bindingId,
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'credential-profile-a',
      credentialId: 'credential-a',
      validation: 'valid',
    };
    useSettingsStore.setState({
      capabilityBindingsById: { [bindingId]: binding },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId },
      },
      tencentAsrAppId: '1234567890',
      tencentAsrSecretId: 'legacy-secret-id',
      tencentAsrSecretKey: 'legacy-secret-key',
    });

    const route = getSelectedSttCapabilityRoute();

    expect(route).toBeNull();
  });

  it('BYOK Binding 指向凭据档案但档案未恢复时，不回退到 Provider 级旧配置', () => {
    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'byok:tencent-asr:credential-a',
      credentialId: 'credential-a',
    });
    const binding: CapabilityBinding = {
      /** 中文：该选择明确冻结到 credential-a，不能借用其他凭据。 */
      bindingId,
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'byok:tencent-asr:credential-a',
      credentialId: 'credential-a',
      validation: 'valid',
    };

    const result = resolveSttCapabilityRouteResult(
      {
        capabilitySelection: { domain: 'stt', bindingId },
        capabilityBindingsById: { [bindingId]: binding },
        /** 中文：安全档案尚未恢复；该选择必须 fail-closed。 */
        providerConfigByCredential: {},
        /** 中文：模拟另一条旧 Provider 级配置中仍残留的凭据。 */
        providerConfigByProvider: {
          'tencent-asr': {
            appId: 'stale-app-id',
            secretId: 'stale-secret-id',
            secretKey: 'stale-secret-key',
          },
        },
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-realtime'],
      },
      STT_LIVE_CAPABILITY_REQUIREMENT
    );

    expect(result.status).toBe('unavailable');
    expect(result).not.toHaveProperty('route');
  });

  it('设置快照缺少正式能力字段时按未配置处理，不让运行时崩溃', () => {
    // 中文：旧测试替身或迁移中的快照可能暂时没有正式能力字段；不能因此回退到旧选择。
    useSettingsStore.setState({
      capabilitySelectionByDomain: undefined as never,
      capabilityBindingsById: undefined as never,
    });

    expect(getSelectedSttCapabilityRoute()).toBeNull();
  });

  it('用统一结果封装暴露 STT 路由不可用原因', () => {
    const result = resolveSttCapabilityRouteResult(createSettings());

    expect(result).toMatchObject({
      status: 'available',
      route: {
        domain: 'stt',
        providerId: 'openai',
      },
    });
  });

  it('把 macOS 本地能力映射为 local 来源', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'macos',
        providerSourceByProvider: { macos: 'local' },
        selectedModelByProvider: { macos: '' },
        selectedServiceByProvider: { macos: 'macos-native' },
        /** 中文：macOS 本地 Service 已由当前运行时 Registry 显式装配。 */
        runtimeAvailableServiceKeys: ['macos:macos-native'],
      })
    );

    expect(route).toEqual({
      domain: 'stt',
      providerId: 'macos',
      serviceId: 'macos-native',
      executionKind: 'local_session',
      /** 中文：macOS 当前服务使用连续音频调度模式。 */
      mode: 'continuous_stream',
      /** 中文：默认启动来源冻结为应用内系统音频。 */
      audioSource: 'system_audio',
      source: 'local',
      model: null,
      /** 中文：macOS Service 只声明语音识别权限，采集权限由 Audio Source 补充。 */
      requiredPermissions: ['speech'],
      /** 中文：外部音频来源负责补充麦克风或系统音频权限。 */
      capturePermissionPolicy: 'declared_plus_input',
      selectionKey: 'stt:macos:local::macos-native:system_audio',
      fallbackReason: null,
    });
  });

  it('本地来源必须来自设置快照，不能由 macOS Provider ID 自动注入', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'macos',
        /** 中文：没有保存来源时，设置边界不能凭 Provider 名称猜测 local。 */
        providerSourceByProvider: {},
        selectedModelByProvider: { macos: '' },
        selectedServiceByProvider: { macos: 'macos-native' },
      })
    );

    expect(route).toBeNull();
  });

  it('Provider 健康状态无效时不产生可执行路由', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({ healthStatus: 'invalid' })
    );

    expect(route).toBeNull();
  });

  it('云端 Provider 沿用设置页选择的来源和模型', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        providerSourceByProvider: { openai: 'byok' },
        selectedModelByProvider: { openai: 'gpt-4o-transcribe' },
      })
    );

    expect(route).toEqual({
      domain: 'stt',
      providerId: 'openai',
      serviceId: 'openai-window',
      executionKind: 'unary',
      /** 中文：OpenAI 当前窗口服务使用连续音频调度模式。 */
      mode: 'continuous_stream',
      /** 中文：OpenAI Service 不声明采集权限，由 Audio Source 统一提供。 */
      requiredPermissions: [],
      /** 中文：不同音频输入方式的权限由公共 Audio Source 补充。 */
      capturePermissionPolicy: 'declared_plus_input',
      /** 中文：默认启动来源冻结为应用内系统音频。 */
      audioSource: 'system_audio',
      source: 'byok',
      model: 'gpt-4o-transcribe',
      selectionKey:
        'stt:openai:byok:gpt-4o-transcribe:openai-window:system_audio',
      fallbackReason: null,
    });
  });

  it('不为能力描述不支持的 Provider/source 生成可执行路由', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        providerSourceByProvider: { openai: 'server' },
        selectedModelByProvider: { openai: 'gpt-4o-transcribe' },
      })
    );

    expect(route).toBeNull();
  });

  it('路由在设置边界显式冻结具体 Service 和执行形态', () => {
    const route = resolveSttCapabilityRoute(createSettings());

    expect(route).toMatchObject({
      /** 中文：测试路由必须冻结 OpenAI 当前单次窗口服务。 */
      serviceId: 'openai-window',
      /** 中文：当前 OpenAI 窗口请求属于单次执行形态。 */
      executionKind: 'unary',
      /** 中文：当前 OpenAI 窗口请求冻结连续识别调度模式。 */
      mode: 'continuous_stream',
    });
  });

  it('路由必须同时冻结中性的音频来源', () => {
    const route = resolveSttCapabilityRoute(createSettings());

    expect(route).toMatchObject({
      /** 中文：没有额外设备配置时，默认冻结应用内系统音频来源。 */
      audioSource: 'system_audio',
    });
  });

  it('腾讯云实时意图选择长连接 Service，不回退为一句话协议', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'server' },
        selectedModelByProvider: { 'tencent-asr': '' },
        selectedServiceByProvider: { 'tencent-asr': 'tencent-realtime' },
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-realtime'],
      }),
      STT_LIVE_CAPABILITY_REQUIREMENT
    );

    expect(route).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      executionKind: 'streaming',
      mode: 'continuous_stream',
      source: 'server',
    });
  });

  it('已冻结的阿里云 Mock Server 长连接选择可以生成实时 STT 路由', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        /** 中文：使用设置中保存的独立开发 Mock Provider 身份。 */
        selectedProvider: 'aliyun-stt-mock',
        /** 中文：Mock 只支持平台 Server 来源，不需要 BYOK 凭据。 */
        providerSourceByProvider: { 'aliyun-stt-mock': 'server' },
        /** 中文：Mock 模型由服务端测试目录固定，不由用户输入。 */
        selectedModelByProvider: { 'aliyun-stt-mock': '' },
        /** 中文：必须执行设置冻结的流式 Mock Service。 */
        selectedServiceByProvider: {
          'aliyun-stt-mock': 'aliyun-streaming-mock',
        },
        /** 中文：只有 Preload Registry 已装配该 Service 才允许启动。 */
        runtimeAvailableServiceKeys: [
          'aliyun-stt-mock:aliyun-streaming-mock',
        ],
      }),
      STT_LIVE_CAPABILITY_REQUIREMENT
    );

    expect(route).toMatchObject({
      /** 中文：路由应完整保留设置页选择的 Mock Provider 与 Server 来源。 */
      providerId: 'aliyun-stt-mock',
      source: 'server',
      serviceId: 'aliyun-streaming-mock',
      executionKind: 'streaming',
      mode: 'continuous_stream',
    });
  });

  it('腾讯云同时存在两种 Service 且未显式选择时，不擅自猜选 Service', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'server' },
        selectedModelByProvider: { 'tencent-asr': '' },
        /** 中文：模拟设置页展示的一句话和持续识别两张能力卡都已装配。 */
        runtimeAvailableServiceKeys: [
          'tencent-asr:tencent-sentence',
          'tencent-asr:tencent-realtime',
        ],
      }),
      STT_LIVE_CAPABILITY_REQUIREMENT
    );

    expect(route).toBeNull();
  });

  it('完整 Binding 决定腾讯实时路由，凭据字段由 Service Adapter 防御性校验', () => {
    const routeWithoutAppId = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'byok' },
        selectedModelByProvider: { 'tencent-asr': '' },
        selectedServiceByProvider: { 'tencent-asr': 'tencent-realtime' },
        providerConfigByCredential: createTencentCredentialConfig({
          appId: '',
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        }),
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-realtime'],
      }),
      STT_LIVE_CAPABILITY_REQUIREMENT
    );
    expect(routeWithoutAppId).toMatchObject({
      serviceId: 'tencent-realtime',
      source: 'byok',
      providerConfig: { appId: '' },
    });

    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'byok' },
        selectedModelByProvider: { 'tencent-asr': '' },
        selectedServiceByProvider: { 'tencent-asr': 'tencent-realtime' },
        providerConfigByCredential: createTencentCredentialConfig({
          appId: '1234567890',
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        }),
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-realtime'],
      }),
      STT_LIVE_CAPABILITY_REQUIREMENT
    );
    expect(route).toMatchObject({
      serviceId: 'tencent-realtime',
      source: 'byok',
      providerConfig: { appId: '1234567890' },
    });
  });

  it('BYOK 腾讯一句话路由只依赖已验证 Binding，不在 Route 工厂重复校验密钥', () => {
    const routeWithoutSecrets = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'byok' },
        selectedModelByProvider: { 'tencent-asr': '' },
        selectedServiceByProvider: { 'tencent-asr': 'tencent-sentence' },
        /** 中文：模拟主页面尚未完成安全凭据恢复。 */
        providerConfigByCredential: createTencentCredentialConfig({
          appId: '1234567890',
          secretId: '',
          secretKey: '',
        }),
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-sentence'],
      })
    );

    expect(routeWithoutSecrets).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
    });

    const availableRoute = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'byok' },
        selectedModelByProvider: { 'tencent-asr': '' },
        selectedServiceByProvider: { 'tencent-asr': 'tencent-sentence' },
        /** 中文：设置初始化已恢复验证成功的安全凭据。 */
        providerConfigByCredential: createTencentCredentialConfig({
          appId: '1234567890',
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        }),
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-sentence'],
      })
    );

    expect(availableRoute).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
    });
  });

  it('BYOK 路由使用当前完整绑定引用的凭据档案配置', () => {
    const settings = createSettings({
      selectedProvider: 'tencent-asr',
      providerSourceByProvider: { 'tencent-asr': 'byok' },
      selectedServiceByProvider: { 'tencent-asr': 'tencent-sentence' },
      runtimeAvailableServiceKeys: ['tencent-asr:tencent-sentence'],
    });
    settings.providerConfigByCredential = createTencentCredentialConfig({
      secretId: 'AKID-selected-profile',
      secretKey: 'selected-secret-key',
    });
    settings.providerConfigByProvider = {
      'tencent-asr': {
        secretId: 'AKID-stale-provider-config',
        secretKey: 'stale-secret-key',
      },
    };

    const route = resolveSttCapabilityRoute(settings);

    expect(route?.providerConfig).toEqual({
      secretId: 'AKID-selected-profile',
      secretKey: 'selected-secret-key',
    });
  });

  it('腾讯云保存音频意图仍选择一句话 Service', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'server' },
        selectedModelByProvider: { 'tencent-asr': '' },
        selectedServiceByProvider: { 'tencent-asr': 'tencent-sentence' },
        runtimeAvailableServiceKeys: ['tencent-asr:tencent-sentence'],
      }),
      {
        executionKinds: ['unary'],
        audioSource: 'recording',
      }
    );

    expect(route).toMatchObject({
      serviceId: 'tencent-sentence',
      executionKind: 'unary',
      mode: 'sentence_window_commit',
      audioSource: 'recording',
    });
  });

  it('尊重设置页保存的腾讯云 Service 选择，不因能力存在多个服务而产生歧义', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        selectedProvider: 'tencent-asr',
        providerSourceByProvider: { 'tencent-asr': 'server' },
        selectedModelByProvider: { 'tencent-asr': '' },
        runtimeAvailableServiceKeys: [
          'tencent-asr:tencent-sentence',
          'tencent-asr:tencent-realtime',
        ],
        // 中文：这里模拟设置页持久化的 Provider→Service 选择投影。
        selectedServiceByProvider: { 'tencent-asr': 'tencent-sentence' },
      } as unknown as SttCapabilitySettingsSnapshot),
      {}
    );

    expect(route).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      executionKind: 'unary',
      mode: 'sentence_window_commit',
    });
  });

  it('运行时没有对应 Service Adapter 时不创建 STT 执行路由', () => {
    expect(
      resolveSttCapabilityRoute(
        createSettings({
          runtimeAvailableServiceKeys: [],
        })
      )
    ).toBeNull();
  });

  it('运行时能力快照缺失时不创建 STT 执行路由', () => {
    expect(
      resolveSttCapabilityRoute(
        createSettings({
          /** 中文：模拟 preload 能力目录未注入到 Renderer 的异常边界。 */
          runtimeAvailableServiceKeys: undefined as never,
        })
      )
    ).toBeNull();
  });

  it('路由会深度冻结 Provider 专属配置，避免请求期间设置对象发生漂移', () => {
    const route = resolveSttCapabilityRoute(
      createSettings({
        providerConfigByProvider: {
          openai: {
            endpoint: {
              path: '/transcribe',
            },
          },
        },
      })
    );

    expect(route).not.toBeNull();
    expect(route && Object.isFrozen(route.providerConfig)).toBe(true);
    expect(
      route &&
        Object.isFrozen(
          (route.providerConfig as { endpoint: object }).endpoint
        )
    ).toBe(true);
  });

  it('按来源选择同一 Provider 下真正支持该来源的 Service', () => {
    const providerId = 'test-dual-source' as const;
    const capabilities = STT_PROVIDER_CAPABILITIES as Record<
      string,
      SttProviderCapability
    >;
    const previous = capabilities[providerId];
    capabilities[providerId] = {
      /** 中文：模拟一个同时提供按次 BYOK 与 Server Service 的 Provider。 */
      displayName: '测试双来源 Provider',
      services: [
        {
          /** 中文：第一个 Service 只支持 BYOK，故不能被 Server 路由选中。 */
          serviceId: 'byok-window',
          executionKind: 'unary',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
        {
          /** 中文：第二个 Service 支持 Server，应该成为实际路由目标。 */
          serviceId: 'server-window',
          executionKind: 'unary',
          supportedSources: ['server'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: 'per_request',
          /** 中文：测试 Server 文件请求沿用按次计费声明。 */
          storedAudio: {
            executionKind: 'common_audio',
            serverBillingKind: 'per_request',
          },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
      ],
    };

    try {
      const route = resolveSttCapabilityRoute(
        createSettings({
          selectedProvider: providerId as SttProviderId,
          providerSourceByProvider: { [providerId]: 'server' },
          selectedModelByProvider: { [providerId]: 'test-model' },
          /** 中文：设置明确选择支持 Server 的 Service。 */
          selectedServiceByProvider: { [providerId]: 'server-window' },
          /** 中文：测试 Registry 中确实注册了该 Server Service。 */
          runtimeAvailableServiceKeys: [
            `${providerId}:server-window`,
          ],
        })
      );

      expect(route).toMatchObject({
        providerId,
        serviceId: 'server-window',
        source: 'server',
      });
    } finally {
      if (previous) {
        capabilities[providerId] = previous;
      } else {
        delete capabilities[providerId];
      }
    }
  });

  it('同一 Provider 存在多个执行形态且未设置 Service 时不可执行', () => {
    const providerId = 'test-dual-shape' as const;
    const capabilities = STT_PROVIDER_CAPABILITIES as Record<
      string,
      SttProviderCapability
    >;
    const previous = capabilities[providerId];
    capabilities[providerId] = {
      /** 中文：模拟同一 Provider 同时提供单次窗口和长连接服务。 */
      displayName: '测试双执行形态 Provider',
      services: [
        {
          /** 中文：第一个服务不能因为注册顺序而被隐式选中。 */
          serviceId: 'window-transcribe',
          executionKind: 'unary',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
        {
          /** 中文：第二个服务代表同 Provider 的云端长连接能力。 */
          serviceId: 'persistent-session',
          executionKind: 'streaming',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
      ],
    };

    try {
      const route = resolveSttCapabilityRoute(
        createSettings({
          selectedProvider: providerId as SttProviderId,
          providerSourceByProvider: { [providerId]: 'byok' },
          selectedModelByProvider: { [providerId]: 'test-model' },
          /** 中文：两个候选 Service 都已装配，但设置没有冻结其中一个。 */
          runtimeAvailableServiceKeys: [
            `${providerId}:window-transcribe`,
            `${providerId}:persistent-session`,
          ],
        })
      );

      expect(route).toBeNull();
    } finally {
      if (previous) {
        capabilities[providerId] = previous;
      } else {
        delete capabilities[providerId];
      }
    }
  });

  it('同一 Provider 显式声明执行意图时选择对应 Service', () => {
    const providerId = 'test-dual-shape' as const;
    const capabilities = STT_PROVIDER_CAPABILITIES as Record<
      string,
      SttProviderCapability
    >;
    const previous = capabilities[providerId];
    capabilities[providerId] = {
      /** 中文：显式意图测试复用双执行形态能力目录。 */
      displayName: '测试双执行形态 Provider',
      services: [
        {
          /** 中文：按次窗口服务。 */
          serviceId: 'window-transcribe',
          executionKind: 'unary',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
        {
          /** 中文：长连接会话服务。 */
          serviceId: 'persistent-session',
          executionKind: 'streaming',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
      ],
    };

    try {
      const route = resolveSttCapabilityRoute(
        createSettings({
          selectedProvider: providerId as SttProviderId,
          providerSourceByProvider: { [providerId]: 'byok' },
          selectedModelByProvider: { [providerId]: 'test-model' },
          selectedServiceByProvider: { [providerId]: 'persistent-session' },
          /** 中文：显式长连接测试的目标 Service 已真实注册。 */
          runtimeAvailableServiceKeys: [
            `${providerId}:persistent-session`,
          ],
        }),
        {
          /** 中文：业务明确要求云端长连接执行形态。 */
          executionKind: 'streaming',
          /** 中文：业务明确要求持续音频调度模式。 */
          mode: 'continuous_stream',
        }
      );

      expect(route).toMatchObject({
        providerId,
        serviceId: 'persistent-session',
        executionKind: 'streaming',
        mode: 'continuous_stream',
      });
    } finally {
      if (previous) {
        capabilities[providerId] = previous;
      } else {
        delete capabilities[providerId];
      }
    }
  });

  it('展示能力必须跟随 Route 冻结的 Service，而不是 Provider 的第一个 Service', () => {
    const providerId = 'test-dual-display' as const;
    const capabilities = STT_PROVIDER_CAPABILITIES as Record<
      string,
      SttProviderCapability
    >;
    const previous = capabilities[providerId];
    capabilities[providerId] = {
      /** 中文：模拟同一 Provider 同时提供不同展示限制的两种服务。 */
      displayName: '测试双展示 Provider',
      services: [
        {
          /** 中文：第一个服务是单次窗口，不能代表长连接服务。 */
          serviceId: 'window-transcribe',
          executionKind: 'unary',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          maxWindowSec: 10,
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
        {
          /** 中文：Route 显式选择的长连接服务，展示限制应来自这里。 */
          serviceId: 'persistent-session',
          executionKind: 'streaming',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          maxWindowSec: 180,
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
      ],
    };

    try {
      const route = resolveSttCapabilityRoute(
        createSettings({
          selectedProvider: providerId as SttProviderId,
          providerSourceByProvider: { [providerId]: 'byok' },
          selectedModelByProvider: { [providerId]: 'test-model' },
          /** 中文：设置明确冻结长连接 Service，展示层只能读取该 Route。 */
          selectedServiceByProvider: { [providerId]: 'persistent-session' },
          /** 中文：展示限制测试的目标 Service 已真实注册。 */
          runtimeAvailableServiceKeys: [
            `${providerId}:persistent-session`,
          ],
        }),
        { executionKind: 'streaming' }
      );

      expect(route).toMatchObject({
        /** 中文：业务意图冻结长连接 Service。 */
        serviceId: 'persistent-session',
        executionKind: 'streaming',
      });
      expect(getSttServiceCapabilityForRoute(route)).toMatchObject({
        /** 中文：展示层必须读取 Route 对应 Service 的窗口限制。 */
        serviceId: 'persistent-session',
        maxWindowSec: 180,
      });
    } finally {
      if (previous) {
        capabilities[providerId] = previous;
      } else {
        delete capabilities[providerId];
      }
    }
  });

  it('同一 Provider 使用设置冻结的 Service，而不是按业务执行形态改选', () => {
    const providerId = 'test-preferred-shape' as const;
    const capabilities = STT_PROVIDER_CAPABILITIES as Record<
      string,
      SttProviderCapability
    >;
    const previous = capabilities[providerId];
    capabilities[providerId] = {
      /** 中文：模拟现有业务可同时使用本地、单次或云端会话的 Provider。 */
      displayName: '测试执行形态优先级 Provider',
      services: [
        {
          /** 中文：故意把单次服务放在注册列表第一项。 */
          serviceId: 'single-window',
          executionKind: 'unary',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
        {
          /** 中文：业务优先长连接时，即使排在后面也必须选择该服务。 */
          serviceId: 'long-session',
          executionKind: 'streaming',
          supportedSources: ['byok'],
          supportedModes: ['continuous_stream'],
          serverBillingKind: null,
          /** 中文：测试 Service 的保存音频复用公共音频链。 */
          storedAudio: { executionKind: 'common_audio', serverBillingKind: null },
          textNormalization: {
            partialTextIsCumulative: true,
            finalTextIsCumulative: true,
          },
        },
      ],
    };

    try {
      const route = resolveSttCapabilityRoute(
        createSettings({
          selectedProvider: providerId as SttProviderId,
          providerSourceByProvider: { [providerId]: 'byok' },
          selectedModelByProvider: { [providerId]: 'test-model' },
          /** 中文：设置明确选择单次 Service，业务不能改成后面的长连接。 */
          selectedServiceByProvider: { [providerId]: 'single-window' },
          /** 中文：优先级测试的两个候选 Service 都已装配。 */
          runtimeAvailableServiceKeys: [
            `${providerId}:single-window`,
            `${providerId}:long-session`,
          ],
        }),
        {
          /** 中文：业务只声明可接受形态，不能代替设置选择具体 Service。 */
          executionKinds: ['streaming', 'unary'],
          /** 中文：本次业务使用持续识别调度。 */
          mode: 'continuous_stream',
        } satisfies SttCapabilityRequirement
      );

      expect(route).toMatchObject({
        providerId,
        serviceId: 'single-window',
        executionKind: 'unary',
      });
    } finally {
      if (previous) {
        capabilities[providerId] = previous;
      } else {
        delete capabilities[providerId];
      }
    }
  });
});
