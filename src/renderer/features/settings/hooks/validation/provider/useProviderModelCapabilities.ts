/** 中文：模型能力元数据按来源和精确凭据合并；不负责目录请求。 */
import { useCallback } from 'react';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  type AiModelCapabilitySource,
  mergeDiscoveredModelCapabilitiesForSource,
  mergeModelCapabilityForSource,
  replaceModelCapabilitiesForSource,
} from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
import type {
  AuthModelCapabilities,
  AuthModelCapability,
} from 'shared/auth/types';
import type { CapabilityCredentialIdentity } from 'shared/capabilities/modelCatalog';
import type { UseProviderValidationInput } from '../providerValidationTypes';
import { resolveSelectedByokCredentialIdentity } from './selectedByokCredentialIdentity';
/** 中文：唯一能力合并入口，供目录发现与单模型探针共用。 */
export const useProviderModelCapabilities = (
  /** 中文：沿用 Store 的能力快照写入端口，不创建第二份状态。 */
  input: Pick<UseProviderValidationInput, 'setAiModelCapabilitiesBySource'>
) => {
  const syncProviderModelCapabilities = useCallback(
    (
      providerId: AiProviderId,
      capabilities: AuthModelCapabilities | null,
      source?: AiModelCapabilitySource,
      credential?: CapabilityCredentialIdentity
    ) => {
      const settings = useSettingsStore.getState();
      const resolvedSource: AiModelCapabilitySource =
        source ?? settings.providerSourceByDomain.ai[providerId] ?? 'byok';
      const exactCredential =
        resolvedSource === 'byok'
          ? (credential ?? resolveSelectedByokCredentialIdentity(providerId))
          : undefined;
      if (resolvedSource === 'byok' && !exactCredential) {
        // 中文：没有对应 BYOK Binding 时，不得覆盖或删除同 Provider 的其他凭据能力。
        return;
      }
      const next = (
        resolvedSource === 'byok'
          ? mergeDiscoveredModelCapabilitiesForSource
          : replaceModelCapabilitiesForSource
      )({
        current: settings.aiModelCapabilitiesBySource,
        providerId,
        source: resolvedSource,
        credential: exactCredential,
        capabilities,
      });
      input.setAiModelCapabilitiesBySource?.(next);
    },
    [
      input.setAiModelCapabilitiesBySource,
      resolveSelectedByokCredentialIdentity,
    ]
  );
  const syncProviderModelCapability = useCallback(
    (
      providerId: AiProviderId,
      model: string,
      capability: AuthModelCapability,
      source?: AiModelCapabilitySource,
      credential?: CapabilityCredentialIdentity
    ) => {
      const settings = useSettingsStore.getState();
      const resolvedSource: AiModelCapabilitySource =
        source ?? settings.providerSourceByDomain.ai[providerId] ?? 'byok';
      const exactCredential =
        resolvedSource === 'byok'
          ? (credential ?? resolveSelectedByokCredentialIdentity(providerId))
          : undefined;
      if (resolvedSource === 'byok' && !exactCredential) {
        return;
      }
      const next = mergeModelCapabilityForSource({
        current: settings.aiModelCapabilitiesBySource,
        providerId,
        source: resolvedSource,
        credential: exactCredential,
        model,
        capability,
      });
      input.setAiModelCapabilitiesBySource?.(next);
    },
    [
      input.setAiModelCapabilitiesBySource,
      resolveSelectedByokCredentialIdentity,
    ]
  );
  const captureOllamaModelCapability = useCallback(() => {
    const source =
      useSettingsStore.getState().providerSourceByDomain.ai.ollama ?? 'byok';
    const credential =
      source === 'byok'
        ? resolveSelectedByokCredentialIdentity('ollama')
        : undefined;
    return (model: string, capability: AuthModelCapability) => {
      if (source === 'byok' && !credential) return;
      syncProviderModelCapability(
        'ollama',
        model,
        capability,
        source,
        credential
      );
    };
  }, [syncProviderModelCapability, resolveSelectedByokCredentialIdentity]);
  return {
    syncProviderModelCapabilities,
    syncProviderModelCapability,
    captureOllamaModelCapability,
  };
};
