// @vitest-environment jsdom
/** 中文：纯 TTS Provider 复用凭据发现、设置选择和公共合成执行边界。 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { executeTtsSynthesis } from 'preload/ai/request/tts/ttsExecution';
import type { TtsExecutionDependencies } from 'preload/ai/request/tts/ttsExecution';
import { createTtsProviderRegistry } from 'preload/ai/request/tts/ttsProviderRegistry';
import type {
  TtsAdapterContext,
  TtsProviderAdapter,
} from 'preload/ai/request/tts/ttsProviderAdapter';
import { createValidateProviderRunner } from 'renderer/features/settings/hooks/validation/provider/validateRunner';
import { createProviderUiArtifactsFromManifests } from 'renderer/features/settings/model/settingsProviderUiRegistry.shared';
import { useTtsSettings } from 'renderer/features/settings/hooks/tts/useTtsSettings';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { getSelectedTtsCapabilityRoute } from 'renderer/application/runtime/factories/selectedTtsCapabilityRoute';
import { resolveProviderValidationAdapter } from 'preload/ai/core/providerValidationRegistry';
import { SettingsApplicationService } from 'renderer/application/domain/settings/SettingsApplicationService';
import { syncProviderCatalogOnAuthenticated } from 'renderer/application/domain/auth/authSession/providerCatalogSync';
import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';
import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { BuiltinAiProviderManifest } from 'shared/providers/types';
import type { BuiltinAiProviderId } from 'shared/ai/types';
import { buildTtsServiceCapabilities } from 'shared/tts/providerCapabilities';
import type { SpeechIntent } from 'shared/tts/types';

/** 中文：仅扩展注册声明与网络边界，验证、同步、设置和合成均执行正式入口。 */
const { providerManifest } = vi.hoisted(() => {
  /** 中文：单一纯 TTS Manifest 同时驱动设置表单、模型目录与运行路由。 */
  return {
    providerManifest: {
      id: 'voice-only' as BuiltinAiProviderId,
      domains: ['tts'],
      sourceCapabilities: { byok: true, server: true },
      runtimeDefaults: {
        baseUrl: 'https://voice.example.test',
        model: 'speech-v1',
      },
      validationAdapter: {
        validate: { type: 'ai' },
        listModels: {
          supported: true,
          modelCatalogResolver: 'openai',
          serverModelCatalogResolver: 'openai',
        },
      },
      requestPolicy: {
        endpoint: '/tts',
        byokApiKeyRequired: true,
        stream: { supported: false },
      },
      errorMapper: {
        401: 'provider_not_configured',
        403: 'permission_denied',
        429: 'retryable',
        default: () => 'retryable',
      },
      fallbackPolicy: { retryable: true, fallbackToDefault: false },
      ttsServices: [
        {
          serviceId: 'speech',
          displayName: 'Voice Only',
          sources: ['byok', 'server'],
          modelIdPattern: '^speech-v1$',
          defaultVoiceId: 'neutral',
          voices: [{ id: 'neutral', label: 'Neutral' }],
        },
      ],
      ui: {
        displayName: 'Voice Only',
        byokAdd: {
          fields: ['apiKey'],
          validateType: 'ai',
          fieldLabels: { apiKey: 'Voice API Key' },
        },
      },
    } as BuiltinAiProviderManifest,
  };
});

vi.mock('shared/providers', async importOriginal => {
  const original = await importOriginal<typeof import('shared/providers')>();
  return {
    ...original,
    BUILTIN_AI_PROVIDER_IDS: [
      ...original.BUILTIN_AI_PROVIDER_IDS,
      providerManifest.id,
    ],
    BUILTIN_AI_PROVIDER_MANIFESTS: {
      ...original.BUILTIN_AI_PROVIDER_MANIFESTS,
      [providerManifest.id]: providerManifest,
    },
    BUILTIN_AI_PROVIDER_MANIFEST_LIST: [
      ...original.BUILTIN_AI_PROVIDER_MANIFEST_LIST,
      providerManifest,
    ],
    resolveBuiltinAiProviderManifest: (providerId: string) =>
      providerId === providerManifest.id
        ? providerManifest
        : original.resolveBuiltinAiProviderManifest(providerId),
  };
});

let root: ReturnType<typeof createRoot> | undefined;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('TTS-only Provider onboarding', () => {
  it('discovers BYOK models and syncs Server authorization through real onboarding entries before selection and synthesis', async () => {
    const providerUi = createProviderUiArtifactsFromManifests([
      providerManifest,
    ]);
    const serviceCapabilities = buildTtsServiceCapabilities({
      builtinManifests: [providerManifest],
      nonAiManifests: [],
    });
    const serviceCapability = serviceCapabilities[0];
    if (!serviceCapability) throw new Error('missing_voice_only_tts_service');
    expect(providerUi.byokAddProviderIds).toEqual(['voice-only']);
    expect(
      providerUi.byokAddRegistry['voice-only' as BuiltinAiProviderId].validate
    ).toEqual({
      type: 'ai',
      providerId: 'voice-only',
    });

    useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
    const fetchModels = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [{ id: 'speech-v1' }, { id: 'unknown-model' }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchModels);
    const providerService = new SettingsApplicationService({
      validateProvider: (
        /** 中文：由添加表单确定的 Provider 身份。 */
        providerId: AiProviderId,
        /** 中文：本次提交验证的临时凭据与连接参数。 */
        config?: AiProviderValidationConfig
      ) => resolveProviderValidationAdapter(providerId).validate({}, config),
      getAvailableProviders: () =>
        useSettingsStore.getState().availableProvidersByDomain
          .ai as AiProviderId[],
      getLastValidatedAt: () =>
        useSettingsStore.getState().lastValidatedAtByDomain.ai as Record<
          AiProviderId,
          number | null
        >,
      setAvailableProviders: providers =>
        useSettingsStore
          .getState()
          .setDomainAvailableProviders('ai', providers),
    });
    const aiAvailabilityBefore =
      useSettingsStore.getState().availableProvidersByDomain.ai;
    const setDomainProviderSource = vi.fn();
    const aiSelectionBefore =
      useSettingsStore.getState().capabilitySelectionByDomain.ai;
    const persistByokSecret = vi.fn().mockResolvedValue({ ok: true });
    const runner = createValidateProviderRunner({
      providerService,
      setDomainProviderSource,
      resolveByokSecretPayload: () => ({ apiKey: 'fixture-secret' }),
      persistByokSecret,
      setProviderModelCatalog: (providerId, source, catalogs, credential) => {
        if (catalogs.tts) {
          useSettingsStore
            .getState()
            .setCapabilityModelCatalog(
              'tts',
              providerId,
              source,
              catalogs.tts,
              credential
            );
        }
      },
      providerRuntimeConfigs: {
        'voice-only': {
          apiKey: 'fixture-secret',
          baseUrl: 'https://voice.example.test',
          model: 'speech-v1',
        },
      },
    });
    const validation = await runner('voice-only', {
      persistByok: true,
      persistMeta: {
        operation: 'create',
        credentialId: 'voice-key',
        secretsProfileId: 'default',
      },
    });
    expect(validation.ok).toBe(true);
    expect(fetchModels).toHaveBeenCalledOnce();
    expect(fetchModels).toHaveBeenCalledWith(
      'https://voice.example.test/models',
      expect.objectContaining({
        headers: { Authorization: 'Bearer fixture-secret' },
      })
    );
    expect(useSettingsStore.getState().availableProvidersByDomain.ai).toEqual(
      aiAvailabilityBefore
    );
    expect(persistByokSecret).toHaveBeenCalledOnce();
    expect(setDomainProviderSource).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai).toEqual(
      aiSelectionBefore
    );

    let view: ReturnType<typeof useTtsSettings>;
    const summaries = {
      'voice-only': [
        {
          credentialId: 'voice-key',
          displayMask: '****',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    const refreshCatalog = vi.fn().mockResolvedValue(undefined);
    const io = { getLocalStatus: vi.fn().mockResolvedValue({ ready: false }) };
    const runtimeServiceKeys = ['voice-only:speech'];
    // 中文：仅提供 Preload 的可执行服务快照，路由从正式 Store 与 Manifest 读取。
    vi.stubGlobal('App', {
      capabilities: {
        getSnapshot: () => ({ ttsServiceKeys: runtimeServiceKeys }),
      },
    });
    function Host() {
      view = useTtsSettings({
        summaries,
        refreshCatalog,
        io,
        runtimeServiceKeys,
      });
      return null;
    }
    root = createRoot(document.createElement('div'));
    await act(async () => {
      root!.render(<Host />);
    });
    const card = view!.cards.find(item => item.providerId === 'voice-only');
    expect(card).toMatchObject({
      source: 'byok',
      credentialId: 'voice-key',
      modelOptions: ['speech-v1'],
      canSelect: true,
    });
    await act(async () => view!.onSelect(card!.key));

    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain.tts;
    const binding = settings.capabilityBindingsById[selection!.bindingId];
    expect(binding).toMatchObject({
      domain: 'tts',
      providerId: 'voice-only',
      serviceId: 'speech',
      source: 'byok',
      modelId: 'speech-v1',
      credentialId: 'voice-key',
    });
    const resolved = getSelectedTtsCapabilityRoute({});
    expect(resolved.status).toBe('available');
    if (resolved.status !== 'available') return;

    const audio = {
      bytes: new Uint8Array([82, 73, 70, 70]).buffer,
      mimeType: 'audio/wav' as const,
    };
    const synthesize = vi.fn(
      async (
        /** 中文：适配器收到的纯业务语音意图。 */
        _intent: SpeechIntent,
        /** 中文：公共执行器准备的认证与路由上下文。 */
        _context: TtsAdapterContext
      ) => ({
        value: audio,
        usage: { unit: 'char' as const, quantity: 7 },
        providerRequestId: 'voice-only-request-7',
      })
    );
    const adapter: TtsProviderAdapter = {
      providerId: 'voice-only',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize,
    };
    const controlPlane = vi.fn();
    const resolveCredential = vi.fn().mockResolvedValue({
      credentialFields: { apiKey: 'fixture-secret' },
      baseUrl: 'https://voice.example.test',
    });
    const result = await executeTtsSynthesis(
      {
        route: resolved.route,
        intent: { text: 'Describe your project.' },
        requestKey: 'voice-only-synthesis',
      },
      {
        registry: createTtsProviderRegistry([adapter], [serviceCapability]),
        resolveCredential,
        createControlPlane: controlPlane as never,
      }
    );

    expect(result.value).toEqual(audio);
    expect(adapter.synthesize).toHaveBeenCalledOnce();
    expect(synthesize.mock.calls[0][1].route).toMatchObject({
      providerId: 'voice-only',
      serviceId: 'speech',
      model: 'speech-v1',
      voiceId: 'neutral',
      source: 'byok',
    });
    expect(synthesize.mock.calls[0][1].authentication).toEqual({
      source: 'byok',
      credentialFields: { apiKey: 'fixture-secret' },
    });
    expect(resolveCredential).toHaveBeenCalledOnce();
    expect(controlPlane).not.toHaveBeenCalled();

    /** 中文：真实账户同步生成绑定，设置选择切换来源，禁止手工构造 Server 路由。 */
    const emptyDomain = {
      providers: [],
      serverManagedProviders: [],
      providerConfigs: {},
    };
    await act(async () =>
      syncProviderCatalogOnAuthenticated({
        settings: useSettingsStore.getState(),
        getLatestSettings: () => useSettingsStore.getState(),
        authenticatedUserId: 'voice-fixture-user',
        catalog: {
          aiProviders: [],
          sttProviders: [],
          providersByDomain: {
            ai: emptyDomain,
            embedding: emptyDomain,
            stt: emptyDomain,
            ocr: emptyDomain,
            tts: {
              providers: ['voice-only'],
              serverManagedProviders: ['voice-only'],
              providerConfigs: {
                'voice-only': {
                  serviceIds: ['speech'],
                  allowedModels: ['speech-v1'],
                  url: 'https://voice.example.test',
                },
              },
            },
          },
        },
      })
    );
    expect(
      useSettingsStore.getState().serverManagedProvidersByDomain.tts
    ).toEqual(['voice-only']);
    // 中文：同步只更新目录，仍保持用户当前 BYOK 选择。
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.tts?.bindingId
    ).toBe(binding.bindingId);
    await act(async () => view!.onSourceChange(card!.key, 'server'));
    expect(view!.cards.find(item => item.key === card!.key)).toMatchObject({
      source: 'server',
      canSelect: true,
    });
    await act(async () => view!.onSelect(card!.key));
    const serverSettings = useSettingsStore.getState();
    const serverSelection = serverSettings.capabilitySelectionByDomain.tts!;
    const serverBinding =
      serverSettings.capabilityBindingsById[serverSelection.bindingId];
    expect(serverBinding).toMatchObject({
      domain: 'tts',
      providerId: 'voice-only',
      serviceId: 'speech',
      source: 'server',
      modelId: 'speech-v1',
    });
    const serverRouteResolution = getSelectedTtsCapabilityRoute({});
    expect(serverRouteResolution.status).toBe('available');
    if (serverRouteResolution.status !== 'available') return;

    const reserve = vi.fn(
      async (
        /** 中文：公共生命周期生成的 Server 预留描述。 */
        _descriptor: MeteredOperationDescriptor
      ) => ({ usageIntentId: 'voice-only-usage', traceId: 'voice-only-trace' })
    );
    const authorize = vi.fn(async () => ({
      egressTicket: 'fixture-egress-ticket',
      nonce: 'fixture-nonce',
      expiresAt: '2026-10-24T12:00:00.000Z',
      providerAuth: {
        delivery: 'query' as const,
        query: { access_token: 'fixture-provider-auth' },
      },
    }));
    const report = vi.fn(async () => ({ ok: true }));
    const settle = vi.fn(async () => ({ ok: true }));
    const cancel = vi.fn(async () => ({ ok: true }));
    const serverControlPlane: MeteredControlPlane = {
      reserve,
      authorize,
      report,
      settle,
      cancel,
    };
    const serverResolveCredential = vi.fn().mockResolvedValue(null);
    /** 中文：Server 业务结束时由公共控制面读取的最终 Provider 回执。 */
    type ServerReceiptCapture = Parameters<
      NonNullable<TtsExecutionDependencies['createControlPlane']>
    >[0];
    let serverReceipt: ServerReceiptCapture | undefined;
    const serverResult = await executeTtsSynthesis(
      {
        route: serverRouteResolution.route,
        intent: { text: 'Describe your project.' },
        requestKey: 'voice-only-server-synthesis',
      },
      {
        registry: createTtsProviderRegistry([adapter], [serviceCapability]),
        resolveCredential: serverResolveCredential,
        createControlPlane: capture => {
          serverReceipt = capture;
          return serverControlPlane;
        },
      }
    );

    expect(serverResult.value).toEqual(audio);
    expect(serverResult.capabilityUsage).toEqual({ unit: 'char', quantity: 7 });
    expect(serverResult.usageSource).toBe('provider');
    expect(reserve).toHaveBeenCalledOnce();
    expect(reserve.mock.calls[0][0]).toMatchObject({
      domain: 'tts',
      providerType: 'TTS',
      providerId: 'voice-only',
      operation: 'synthesize_speech',
      mode: 'server',
      isServerManaged: true,
      reserve: {
        usageUnit: 'char',
        usageQuantity: Array.from('Describe your project.').length,
      },
    });
    expect(authorize).toHaveBeenCalledOnce();
    expect(authorize).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'voice-only-usage',
        descriptor: expect.objectContaining({
          providerId: 'voice-only',
          operation: 'synthesize_speech',
          isServerManaged: true,
        }),
      })
    );
    expect(serverResolveCredential).not.toHaveBeenCalled();
    expect(synthesize.mock.calls[1][1].authentication).toEqual({
      source: 'server',
      providerAuth: {
        delivery: 'query',
        query: { access_token: 'fixture-provider-auth' },
      },
    });
    await vi.waitFor(() => {
      expect(report).toHaveBeenCalledWith(
        expect.objectContaining({
          usageIntentId: 'voice-only-usage',
          providerRequestId: 'voice-only-request-7',
          finishReason: 'succeeded',
        })
      );
      expect(settle).toHaveBeenCalledWith(
        expect.objectContaining({
          usageIntentId: 'voice-only-usage',
          finishReason: 'succeeded',
        })
      );
    });
    expect(serverReceipt?.getUsage()).toEqual({ unit: 'char', quantity: 7 });
    expect(serverReceipt?.getProviderRequestId()).toBe('voice-only-request-7');
    expect(serverReceipt?.getUsageSource()).toBe('provider_response');
  });
});
