/** 中文：只解析当前 Binding 冻结的凭据身份，不读取或缓存密钥。 */
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { CapabilityCredentialIdentity } from 'shared/capabilities/modelCatalog';
export const resolveSelectedByokCredentialIdentity = (
  /** 中文：本次验证或同步的 Provider。 */ providerId: AiProviderId
): CapabilityCredentialIdentity | undefined => {
  const settings = useSettingsStore.getState();
  const selection = settings.capabilitySelectionByDomain.ai;
  const binding = selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
  if (
    binding?.domain !== 'ai' ||
    binding.providerId !== providerId ||
    binding.source !== 'byok' ||
    !binding.secretsProfileId?.trim() ||
    !binding.credentialId?.trim()
  ) {
    return undefined;
  }
  return {
    secretsProfileId: binding.secretsProfileId.trim(),
    credentialId: binding.credentialId.trim(),
  };
};
