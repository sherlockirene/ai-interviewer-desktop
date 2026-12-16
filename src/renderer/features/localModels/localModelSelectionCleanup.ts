/** 中文：删除本地资源后定位需要清除的正式能力选择。 */
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import type { LocalModelSnapshot } from 'shared/localModels/types';
import type { LocalModelReference } from 'shared/localModels/types';
import { OCR_SERVICE_CAPABILITIES } from 'shared/ocr/providerCapabilities';
import { STT_PROVIDER_CAPABILITIES } from 'shared/stt/providerCapabilities';
import { TTS_SERVICE_CAPABILITIES } from 'shared/tts/providerCapabilities';

const bindingResource = (
  binding: CapabilityBinding
): LocalModelReference | undefined => {
  if (binding.domain === 'ocr')
    return OCR_SERVICE_CAPABILITIES.find(
      service =>
        service.providerId === binding.providerId &&
        service.serviceId === binding.serviceId
    )?.resource;
  if (binding.domain === 'tts')
    return TTS_SERVICE_CAPABILITIES.find(
      service =>
        service.providerId === binding.providerId &&
        service.serviceId === binding.serviceId
    )?.resource;
  if (binding.domain === 'stt')
    return STT_PROVIDER_CAPABILITIES[binding.providerId]?.services.find(
      service => service.serviceId === binding.serviceId
    )?.resource;
  return undefined;
};

/** 中文：通过能力声明资源引用定位被删除模型的正式选择。 */
export const resolveDeletedLocalModelSelectionDomain = (input: {
  /** 中文：删除完成后主进程返回的模型快照。 */
  snapshot: LocalModelSnapshot;
  /** 中文：当前该资源所属能力域的正式选择。 */
  selection: CapabilitySelection | undefined;
  /** 中文：设置 Store 中按稳定 ID 索引的能力绑定。 */
  bindings: Readonly<Record<string, CapabilityBinding>>;
}): LocalModelSnapshot['model']['capability'] | null => {
  const { snapshot, selection, bindings } = input;
  if (snapshot.phase === 'ready') return null;
  if (!selection || selection.domain !== snapshot.model.capability) return null;

  const binding = bindings[selection.bindingId];
  const resource = binding ? bindingResource(binding) : undefined;
  if (
    !binding ||
    binding.domain !== snapshot.model.capability ||
    binding.source !== 'local' ||
    !resource ||
    resource.modelId !== snapshot.model.id ||
    resource.version !== snapshot.model.version
  )
    return null;

  return snapshot.model.capability;
};
