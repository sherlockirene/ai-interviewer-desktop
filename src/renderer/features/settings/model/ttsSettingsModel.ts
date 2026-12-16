import type { SpeechPlaybackSnapshot } from 'renderer/application/domain/speech/speechPlaybackTypes';
/** 中文：将正式设置投影为 TTS 卡片；候选配置通过统一路由边界后才能选择。 */
import { resolveTtsExecutionRoute } from 'renderer/application/runtime/factories/ttsCapabilityRoute';
import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityBinding,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import type {
  LocalModelSnapshot,
  LocalModelsState,
} from 'shared/localModels/types';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import type { LocalTtsStatusByService } from 'shared/tts/ipc';
import { isLocalTtsServiceReady } from 'shared/tts/localTtsAvailability';
import {
  TTS_SERVICE_CAPABILITIES,
  createTtsVoicePreferenceKey,
  supportsTtsModel,
} from 'shared/tts/providerCapabilities';
import type { TtsServiceCapability } from 'shared/tts/providerCapabilities';
import { getTtsVoicesForModel } from 'shared/tts/serviceModelSupport';
import type { TtsCapabilityRoute } from 'shared/tts/types';

export type TtsSettingsDraft = Partial<
  Record<
    string,
    {
      source?: CapabilitySource;
      credentialId?: string;
      model?: string;
    }
  >
>;
/** 中文：纯展示配置，不包含安全凭据明文、Store 或 Provider 对象。 */
export interface TtsSettingsCard {
  key: string;
  /** 中文：Service.resource 指向的权威部署快照，仅用于展示，不推断下载完成。 */
  localSnapshot?: LocalModelSnapshot;
  /** 中文：资源尚未返回时仍保留声明身份，供统一资源容器订阅。 */
  localResourceId?: string;
  providerId: string;
  serviceId: string;
  name: string;
  source: CapabilitySource;
  sourceCapabilities: { byok: boolean; server: boolean };
  profileId: string;
  credentialId: string;
  credentials: readonly ByokSecretCredentialSummary[];
  model: string;
  modelOptions: string[];
  voiceId: string;
  voices: readonly {
    id: string;
    label: string;
    previewLanguage?: 'zh' | 'en';
    /** 中文：官方公开 HTTPS 样音，不调用收费合成。 */
    previewUrl?: string;
    /** 中文：官方声明的支持语种。 */
    languages?: readonly string[];
    /** 中文：适用的确切型号列表，省略时适用于整个服务。 */
    models?: readonly string[];
  }[];
  selected: boolean;
  canSelect: boolean;
  busy: boolean;
  status:
    | 'ready'
    | 'loading'
    | 'local_missing'
    | 'models_missing'
    | 'unavailable';
}
/** 音色试听只改变媒体状态，不改变正式能力选择。 */
export interface TtsVoicePreviewState {
  key: string | null;
  status: SpeechPlaybackSnapshot['status'];
  errorPhase?: SpeechPlaybackSnapshot['errorPhase'];
  onPreview: (key: string) => void;
  onStop: () => void;
}
export interface TtsSettingsViewState {
  cards: TtsSettingsCard[];
  preview?: TtsVoicePreviewState;
  onSourceChange: (key: string, source: 'byok' | 'server') => void;
  onCredentialChange: (key: string, credentialId: string) => void;
  onModelChange: (key: string, model: string) => void;
  onVoiceChange: (key: string, voiceId: string) => void;
  onSelect: (key: string) => void;
  onRefresh: (key: string) => void;
}

/** 中文：视图和选择操作共用同一候选计算，选择时重新读取最新账户授权。 */
export const buildTtsSettingsState = (input: {
  settings: SettingsSnapshot;
  summaries: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  drafts: TtsSettingsDraft;
  runtimeServiceKeys: readonly string[];
  localStatusByService: LocalTtsStatusByService;
  /** 中文：设置选择必须同时满足主进程资源部署状态。 */
  localModels?: LocalModelsState;
  localLoading: boolean;
  loadingKeys: ReadonlySet<string>;
  /** 中文：本次设置投影使用的 Manifest TTS 服务声明；缺省为内置声明。 */
  serviceCapabilities?: readonly TtsServiceCapability[];
}) => {
  const { settings } = input;
  const serviceCapabilities =
    input.serviceCapabilities ?? TTS_SERVICE_CAPABILITIES;
  const selectedId = settings.capabilitySelectionByDomain.tts?.bindingId;
  const active = selectedId
    ? settings.capabilityBindingsById[selectedId]
    : undefined;
  const bindings: Record<string, CapabilityBinding | null> = {};
  const routes: Record<string, TtsCapabilityRoute | null> = {};
  const services = serviceCapabilities.filter(
    service =>
      service.sources.includes('local') ||
      Boolean(input.summaries[service.providerId]?.length) ||
      settings.serverManagedProvidersByDomain.tts.includes(service.providerId)
  );
  const cards = services.map(service => {
    const key = createTtsVoicePreferenceKey(
      service.providerId,
      service.serviceId
    );
    const draft = input.drafts[key];
    const credentials = input.summaries[service.providerId] ?? [];
    const profileId = settings.byokActiveProfileId;
    const activeMatches =
      active?.providerId === service.providerId &&
      active?.serviceId === service.serviceId;
    const server = settings.serverManagedProvidersByDomain.tts.includes(
      service.providerId
    );
    const source =
      draft?.source ??
      (activeMatches
        ? active.source
        : service.sources.includes('local')
          ? 'local'
          : !credentials.length && server
            ? 'server'
            : 'byok');
    const credentialId =
      draft?.credentialId ??
      (activeMatches &&
      active.source === 'byok' &&
      active.secretsProfileId === profileId
        ? active.credentialId
        : undefined) ??
      credentials[0]?.credentialId ??
      '';
    const modelOptions =
      source === 'local'
        ? [service.fixedModel ?? '']
        : (
            getCapabilityModelCatalog(
              source === 'byok'
                ? {
                    catalogs: settings.capabilityModelCatalogs,
                    domain: 'tts',
                    providerId: service.providerId,
                    source: 'byok',
                    credential: { secretsProfileId: profileId, credentialId },
                  }
                : {
                    catalogs: settings.capabilityModelCatalogs,
                    domain: 'tts',
                    providerId: service.providerId,
                    source: 'server',
                  }
            ) ?? []
          ).filter(model => supportsTtsModel(service, model));
    const preferred =
      draft?.model ||
      (activeMatches && active.source === source ? active.modelId : '') ||
      settings.selectedModelByDomain.tts[service.providerId];
    const model = preferred || (modelOptions[0] ?? '');
    const candidate = createCapabilityBinding({
      domain: 'tts',
      providerId: service.providerId,
      serviceId: service.serviceId,
      source,
      modelId: model,
      validation: 'valid',
      ...(source === 'byok'
        ? { secretsProfileId: profileId, credentialId }
        : {}),
    });
    const existing = settings.capabilityBindingsById[candidate.bindingId];
    const binding = existing ?? candidate;
    const route = resolveTtsExecutionRoute({
      selection: { domain: 'tts', bindingId: binding.bindingId },
      binding,
      runtimeServiceKeys: input.runtimeServiceKeys,
      localStatusByService: input.localStatusByService,
      localModels: input.localModels,
      availableModels: modelOptions,
      serverManagedProviders: settings.serverManagedProvidersByDomain.tts,
      providerBaseUrl:
        settings.providerConfigs[service.providerId]?.baseUrl ??
        resolveBuiltinAiProviderManifest(service.providerId)?.runtimeDefaults
          ?.baseUrl ??
        '',
      voiceByService: settings.ttsVoiceByService,
      serviceCapabilities,
    });
    const voiceId =
      route.status === 'available'
        ? route.route.voiceId
        : (settings.ttsVoiceByService[key] ?? service.defaultVoiceId);
    const busy =
      source === 'local'
        ? input.localLoading
        : input.loadingKeys.has(JSON.stringify([profileId, credentialId]));
    const canSelect =
      !busy &&
      route.status === 'available' &&
      (source !== 'byok' ||
        credentials.some(
          credential => credential.credentialId === credentialId
        ));
    bindings[key] = canSelect ? binding : null;
    routes[key] =
      canSelect && route.status === 'available' ? route.route : null;
    const status: TtsSettingsCard['status'] = busy
      ? 'loading'
      : source === 'local' &&
          !isLocalTtsServiceReady(service, input.localStatusByService)
        ? 'local_missing'
        : source !== 'local' && !modelOptions.length
          ? 'models_missing'
          : canSelect
            ? 'ready'
            : 'unavailable';
    return {
      key,
      providerId: service.providerId,
      serviceId: service.serviceId,
      name: service.displayName,
      localResourceId:
        source === 'local' ? service.resource?.modelId : undefined,
      localSnapshot:
        source === 'local'
          ? input.localModels?.models.find(
              item => item.model.id === service.resource?.modelId
            )
          : undefined,
      source,
      sourceCapabilities: {
        byok: service.sources.includes('byok') && credentials.length > 0,
        server,
      },
      profileId,
      credentialId,
      credentials,
      model,
      modelOptions,
      voiceId,
      voices: getTtsVoicesForModel(service, model),
      selected: selectedId === binding.bindingId,
      canSelect,
      busy,
      status,
    };
  });
  return { cards, bindings, routes };
};
