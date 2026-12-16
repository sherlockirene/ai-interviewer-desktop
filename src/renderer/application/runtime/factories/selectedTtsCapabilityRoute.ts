// 将当前设置与 Registry 快照接到同一纯 TTS 路由边界。
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import type {
  LocalTtsQuery,
  LocalTtsStatus,
  LocalTtsStatusByService,
} from 'shared/tts/ipc';
import {
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_SERVICE_ID,
} from 'shared/tts/localTtsResources';
import { getLocalModelsRuntime } from '../bootstrap/localModelsRuntime';
import { getRuntimeCapabilityAvailabilitySnapshot } from './capabilityAvailability';
import { resolveTtsExecutionRoute } from './ttsCapabilityRoute';

/** 每次开始朗读前捕获正式 TTS 选择；本地资源状态由 Facade 探测后传入。 */
export const getSelectedTtsCapabilityRoute = (
  localStatusByService: LocalTtsStatusByService
) => {
  const settings = useSettingsStore.getState();
  const selection = settings.capabilitySelectionByDomain.tts ?? null;
  const binding = selection
    ? (settings.capabilityBindingsById[selection.bindingId] ?? null)
    : null;
  const providerId = binding?.providerId ?? '';
  return resolveTtsExecutionRoute({
    selection,
    binding,
    localStatusByService,
    localModels: getLocalModelsRuntime().getState(),
    runtimeServiceKeys:
      getRuntimeCapabilityAvailabilitySnapshot()?.ttsServiceKeys ?? [],
    availableModels: binding
      ? getCapabilityModelCatalogForBinding({
          catalogs: settings.capabilityModelCatalogs,
          binding,
        })
      : undefined,
    serverManagedProviders: settings.serverManagedProvidersByDomain.tts,
    providerBaseUrl:
      settings.providerConfigs[providerId]?.baseUrl ??
      resolveBuiltinAiProviderManifest(providerId)?.runtimeDefaults?.baseUrl ??
      '',
    voiceByService: settings.ttsVoiceByService,
  });
};

/** 已有云端路由不依赖 Local 探测；只有需要本地时才检查资源。 */
export const resolveSelectedTtsSpeechRoute = async (tts: {
  getLocalStatus: (query?: LocalTtsQuery) => Promise<LocalTtsStatus>;
}) => {
  const cloud = getSelectedTtsCapabilityRoute({});
  if (cloud.status === 'available') return cloud;
  const settings = useSettingsStore.getState();
  const selection = settings.capabilitySelectionByDomain.tts;
  const binding = selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
  if (selection && binding?.source !== 'local') return cloud;
  const query = binding ?? {
    providerId: LOCAL_TTS_PROVIDER_ID,
    serviceId: LOCAL_TTS_SERVICE_ID,
  };
  const local = await tts.getLocalStatus(query).catch(() => ({ ready: false }));
  return getSelectedTtsCapabilityRoute({
    [`${query.providerId}:${query.serviceId}`]: local,
  });
};
