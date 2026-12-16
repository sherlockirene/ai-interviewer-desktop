// Local Kokoro 资源升级边界；不读取或修改已持久化的卡片音频。
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_SERVICE_ID,
} from 'shared/tts/localTtsResources';
import { createTtsVoicePreferenceKey } from 'shared/tts/providerCapabilities';
import type { SettingsSnapshot } from './settingsStoreDefaults';

const LEGACY_SERVICE_ID = 'kokoro-v1_1-int8';

/** 迁移旧 Local 引用后再执行通用规范化，避免旧音色被新服务声明过滤。 */
export const migrateTtsModelSnapshot = (input: unknown): unknown => {
  if (!input || typeof input !== 'object') return input;
  const snapshot = input as Partial<SettingsSnapshot>;
  const bindings = { ...snapshot.capabilityBindingsById };
  let selection = snapshot.capabilitySelectionByDomain?.tts;
  for (const [id, binding] of Object.entries(bindings)) {
    if (
      binding.domain !== 'tts' ||
      binding.source !== 'local' ||
      binding.providerId !== LOCAL_TTS_PROVIDER_ID ||
      binding.serviceId !== LEGACY_SERVICE_ID
    )
      continue;
    const next = createCapabilityBinding({
      ...binding,
      serviceId: LOCAL_TTS_SERVICE_ID,
      modelId: LOCAL_TTS_SERVICE_ID,
    });
    delete bindings[id];
    bindings[next.bindingId] = next;
    if (selection?.bindingId === id)
      selection = {
        domain: 'tts',
        bindingId: next.bindingId,
        modelId: next.modelId,
      };
  }
  const voices = { ...snapshot.ttsVoiceByService };
  const oldKey = createTtsVoicePreferenceKey(
    LOCAL_TTS_PROVIDER_ID,
    LEGACY_SERVICE_ID
  );
  const newKey = createTtsVoicePreferenceKey(
    LOCAL_TTS_PROVIDER_ID,
    LOCAL_TTS_SERVICE_ID
  );
  if (voices[oldKey] !== undefined) {
    voices[newKey] ??= voices[oldKey];
    delete voices[oldKey];
  }
  const migratePreference = (values: Record<string, string> | undefined) => ({
    ...values,
    ...(values?.[LOCAL_TTS_PROVIDER_ID] === LEGACY_SERVICE_ID
      ? { [LOCAL_TTS_PROVIDER_ID]: LOCAL_TTS_SERVICE_ID }
      : {}),
  });
  return {
    ...snapshot,
    capabilityBindingsById: bindings,
    capabilitySelectionByDomain: {
      ...snapshot.capabilitySelectionByDomain,
      ...(selection ? { tts: selection } : {}),
    },
    selectedServiceByDomain: {
      ...snapshot.selectedServiceByDomain,
      tts: migratePreference(snapshot.selectedServiceByDomain?.tts),
    },
    selectedModelByDomain: {
      ...snapshot.selectedModelByDomain,
      tts: migratePreference(snapshot.selectedModelByDomain?.tts),
    },
    ttsVoiceByService: voices,
  };
};
