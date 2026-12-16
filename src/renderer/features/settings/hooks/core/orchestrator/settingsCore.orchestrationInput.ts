import { isEmbeddingProviderId } from 'renderer/features/settings/model/providerDomain';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
// Input composer for buildSettingCoreOrchestration.
import type { AppErrorCode } from 'shared/appError';
import type {
  CapabilityBinding,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import type {
  CapabilityCredentialIdentity,
  CapabilityModelCatalogs,
} from 'shared/capabilities/modelCatalog';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import type { ProviderValidationResult } from '../../validation/useProviderValidation';
import type { buildSettingCoreOrchestration } from './coreOrchestrator';
import type { buildSettingStateHandlers } from './settingState.handlers';

type BuildCoreOrchestrationInputResult = Parameters<
  typeof buildSettingCoreOrchestration
>[0];
type SettingsHandlerInput = Parameters<typeof buildSettingStateHandlers>[0];

/** 中文：把正式 Binding 与各 Provider 的 UI 所选凭据统一为精确目录身份。 */
export const resolveSelectedByokCredentialsByProvider = (input: {
  /** 中文：本能力域当前已展示的 Provider 列表。 */
  providerIds: readonly string[];
  /** 中文：本能力域当前正式激活的 Provider。 */
  activeProvider: string | null;
  /** 中文：本能力域当前正式 Binding，若是 BYOK 则身份优先级最高。 */
  activeBinding: CapabilityBinding | undefined;
  /** 中文：安全存储摘要当前所选的 Provider → 凭据 ID 映射。 */
  selectedCredentialIds: Readonly<Record<string, string | undefined>>;
  /** 中文：当前安全凭据档案；用于非活动 Provider 的 UI 目录读取。 */
  activeProfileId: string;
  /** 中文：该调用对应的能力域，用于防止跨域复用 Binding。 */
  domain: 'ai' | 'embedding';
}): Partial<Record<string, CapabilityCredentialIdentity>> => {
  const activeProfileId = input.activeProfileId.trim() || 'default';
  return Object.fromEntries(
    input.providerIds.flatMap(providerId => {
      if (
        input.activeBinding?.domain === input.domain &&
        providerId === input.activeProvider &&
        input.activeBinding.source === 'byok' &&
        input.activeBinding.secretsProfileId?.trim() &&
        input.activeBinding.credentialId?.trim()
      ) {
        return [
          [
            providerId,
            {
              secretsProfileId: input.activeBinding.secretsProfileId.trim(),
              credentialId: input.activeBinding.credentialId.trim(),
            },
          ],
        ];
      }
      const credentialId = input.selectedCredentialIds[providerId]?.trim();
      return credentialId
        ? [[providerId, { secretsProfileId: activeProfileId, credentialId }]]
        : [];
    })
  );
};

type BuildCoreOrchestrationInputArgs = {
  providerValidation: Pick<
    ProviderValidationResult,
    'validateOllamaModel' | 'providerState'
  >;
  /** 中文：设置 Store 中的来源隔离模型目录。 */
  capabilityModelCatalogs: CapabilityModelCatalogs;
  /** 中文：各 Provider 的来源偏好；活动 Provider 优先使用正式 Binding 来源。 */
  providerSourceByDomain: {
    ai: Partial<Record<AiProviderId, CapabilitySource>>;
    embedding: Partial<Record<EmbeddingProviderId, CapabilitySource>>;
  };
  /** 中文：当前正式 AI 选择的 Provider 与冻结来源。 */
  activeAiProvider: AiProviderId | null;
  activeAiSource: CapabilitySource | null;
  /** 中文：活动 AI BYOK Binding 冻结的凭据；其他来源或未冻结时为空。 */
  activeAiCredential?: {
    secretsProfileId: string;
    credentialId: string;
  } | null;
  /** 中文：设置页各 AI Provider 当前选中的 BYOK 凭据，用于读取对应目录。 */
  aiCredentialByProvider?: Partial<
    Record<AiProviderId, CapabilityCredentialIdentity>
  >;
  /** 中文：正式 AI Binding 模型；仅在当前来源目录包含时作为活动选中值。 */
  activeAiModel: string;
  /** 中文：当前正式 Embedding 选择的 Provider 与冻结来源。 */
  activeEmbeddingProvider: EmbeddingProviderId | null;
  activeEmbeddingSource: CapabilitySource | null;
  /** 中文：活动 Embedding BYOK Binding 冻结的凭据；其他来源或未冻结时为空。 */
  activeEmbeddingCredential?: {
    secretsProfileId: string;
    credentialId: string;
  } | null;
  /** 中文：设置页各 Embedding Provider 当前选中的 BYOK 凭据，用于读取对应目录。 */
  embeddingCredentialByProvider?: Partial<
    Record<EmbeddingProviderId, CapabilityCredentialIdentity>
  >;
  providerConfigs: {
    deepseek?: { model?: string; baseUrl?: string };
    volcengine?: { model?: string; baseUrl?: string };
    aliyun?: { model?: string; baseUrl?: string };
    'aliyun-mock'?: { model?: string; baseUrl?: string };
  };
  currentModels: {
    openai: string;
    claude: string;
    ollama: string;
  };
  selectedModelByDomain: {
    embedding: Partial<Record<EmbeddingProviderId, string>>;
  };
  availableProvidersByDomain: {
    embedding: string[];
  };
  knowledgeBases: Array<{ searchEnabled: boolean }>;
  setProviderRuntimeConfigField: (
    providerId: AiProviderId,
    field: 'baseUrl' | 'model',
    value: string
  ) => void;
  setEmbeddingCapabilityRoute: SettingsHandlerInput['setEmbeddingCapabilityRoute'];
  setEmbeddingModel: SettingsHandlerInput['setEmbeddingModel'];
  stableSetDomainSelectedModel: SettingsHandlerInput['setDomainSelectedModel'];
  stableSetEmbeddingModelErrorCode: SettingsHandlerInput['setEmbeddingModelErrorCode'];
  setOverlayOpacity: SettingsHandlerInput['setOverlayOpacity'];
  toggleAlwaysOnTop: SettingsHandlerInput['toggleAlwaysOnTop'];
  alwaysOnTop: boolean;
  longTermMemoryEnabled: boolean;
  toggleLongTermMemory: SettingsHandlerInput['toggleLongTermMemory'];
  setLongTermMemoryEnabled: SettingsHandlerInput['setLongTermMemoryEnabled'];
  addKnowledgeBase: SettingsHandlerInput['addKnowledgeBase'];
  updateKnowledgeBase: SettingsHandlerInput['updateKnowledgeBase'];
  removeKnowledgeBase: SettingsHandlerInput['removeKnowledgeBase'];
  setKnowledgeBaseSearchEnabled: SettingsHandlerInput['setKnowledgeBaseSearchEnabled'];
  setOllamaModelErrorCode: (value: AppErrorCode | null) => void;
  persistAiSelection: (providerId: AiProviderId) => void;
  persistEmbeddingSelection: (providerId: EmbeddingProviderId) => void;
};

export const buildCoreOrchestrationInput = (
  input: BuildCoreOrchestrationInputArgs
): BuildCoreOrchestrationInputResult => {
  const resolveCatalog = (
    domain: 'ai' | 'embedding',
    providerId: string,
    source: CapabilitySource | undefined,
    activeProvider: string | null,
    activeSource: CapabilitySource | null,
    activeCredential: CapabilityCredentialIdentity | null | undefined = null,
    credentialByProvider: object = {}
  ): string[] | undefined => {
    const selectedSource =
      providerId === activeProvider && activeSource ? activeSource : source;
    if (selectedSource !== 'byok' && selectedSource !== 'server') {
      return undefined;
    }
    if (selectedSource === 'server') {
      return getCapabilityModelCatalog({
        catalogs: input.capabilityModelCatalogs,
        domain,
        providerId,
        source: 'server',
      });
    }
    const credential =
      providerId === activeProvider
        ? activeCredential
        : (
            credentialByProvider as Record<
              string,
              CapabilityCredentialIdentity | undefined
            >
          )[providerId];
    if (!credential) {
      return undefined;
    }
    return getCapabilityModelCatalog({
      catalogs: input.capabilityModelCatalogs,
      domain,
      providerId,
      source: 'byok',
      credential,
    });
  };
  const providerErrorSetters: Partial<
    Record<AiProviderId, (value: AppErrorCode | null) => void>
  > = {
    ollama: input.setOllamaModelErrorCode,
  };
  const resolveAiCardModel = (
    /** 中文：当前正在构造模型展示项的 Provider。 */
    providerId: AiProviderId,
    /** 中文：非活动 Provider 保留的独立模型偏好。 */
    fallbackModel: string
  ): string => {
    if (providerId !== input.activeAiProvider) {
      return fallbackModel;
    }

    const activeModel = input.activeAiModel.trim();
    /** 中文：活动 Provider 只按正式 Binding 的当前来源校验模型。 */
    const sourceCatalog = resolveCatalog(
      'ai',
      providerId,
      input.providerSourceByDomain.ai[providerId],
      input.activeAiProvider,
      input.activeAiSource,
      input.activeAiCredential,
      input.aiCredentialByProvider
    );
    if (
      sourceCatalog !== undefined &&
      activeModel.length > 0 &&
      !sourceCatalog.includes(activeModel)
    ) {
      return '';
    }

    return activeModel;
  };
  return {
    derivedInput: {
      providerConfigs: {
        openai: {
          availableModels: resolveCatalog(
            'ai',
            'openai',
            input.providerSourceByDomain.ai.openai,
            input.activeAiProvider,
            input.activeAiSource,
            input.activeAiCredential,
            input.aiCredentialByProvider
          ),
          model: resolveAiCardModel('openai', input.currentModels.openai),
        },
        claude: {
          model: resolveAiCardModel('claude', input.currentModels.claude),
        },
        ollama: {
          availableModels: resolveCatalog(
            'ai',
            'ollama',
            input.providerSourceByDomain.ai.ollama,
            input.activeAiProvider,
            input.activeAiSource,
            input.activeAiCredential,
            input.aiCredentialByProvider
          ),
          model: resolveAiCardModel('ollama', input.currentModels.ollama),
        },
        deepseek: {
          availableModels: resolveCatalog(
            'ai', 'deepseek', input.providerSourceByDomain.ai.deepseek,
            input.activeAiProvider, input.activeAiSource, input.activeAiCredential,
            input.aiCredentialByProvider
          ),
          model: resolveAiCardModel('deepseek', input.providerConfigs.deepseek?.model ?? ''),
        },
        volcengine: {
          availableModels: resolveCatalog(
            'ai',
            'volcengine',
            input.providerSourceByDomain.ai.volcengine,
            input.activeAiProvider,
            input.activeAiSource,
            input.activeAiCredential,
            input.aiCredentialByProvider
          ),
          model: resolveAiCardModel(
            'volcengine',
            input.providerConfigs.volcengine?.model ?? ''
          ),
        },
        aliyun: {
          availableModels: resolveCatalog(
            'ai',
            'aliyun',
            input.providerSourceByDomain.ai.aliyun,
            input.activeAiProvider,
            input.activeAiSource,
            input.activeAiCredential,
            input.aiCredentialByProvider
          ),
          model: resolveAiCardModel(
            'aliyun',
            input.providerConfigs.aliyun?.model ?? ''
          ),
        },
        'aliyun-mock': {
          availableModels: resolveCatalog(
            'ai',
            'aliyun-mock',
            input.providerSourceByDomain.ai['aliyun-mock'],
            input.activeAiProvider,
            input.activeAiSource,
            input.activeAiCredential,
            input.aiCredentialByProvider
          ),
          model: resolveAiCardModel(
            'aliyun-mock',
            input.providerConfigs['aliyun-mock']?.model ?? ''
          ),
        },
      },
      embeddingProviderConfigs: Object.fromEntries(
        Array.from(
          new Set([
            ...Object.keys(input.providerConfigs),
            ...input.availableProvidersByDomain.embedding,
          ])
        ).map(providerId => [
          providerId,
          {
            availableModels: resolveCatalog(
              'embedding',
              providerId,
              input.providerSourceByDomain.embedding[
                providerId as EmbeddingProviderId
              ],
              input.activeEmbeddingProvider,
              input.activeEmbeddingSource,
              input.activeEmbeddingCredential,
              input.embeddingCredentialByProvider
            ),
            model:
              input.selectedModelByDomain.embedding[
                providerId as EmbeddingProviderId
              ] ?? '',
          },
        ])
      ),
      embeddingSelectedModelsByProvider: input.selectedModelByDomain
        .embedding as Record<EmbeddingProviderId, string>,
      embeddingProvider: input.activeEmbeddingProvider,
      embeddingAvailableProviders:
        input.availableProvidersByDomain.embedding.filter(
          (providerId): providerId is EmbeddingProviderId =>
            isEmbeddingProviderId(providerId)
        ),
      knowledgeBases: input.knowledgeBases,
    },
    handlersInput: {
      setAiModelByProvider: (providerId, value) =>
        input.setProviderRuntimeConfigField(providerId, 'model', value),
      setProviderModelErrorCode: (providerId, value) => {
        providerErrorSetters[providerId]?.(value);
      },
      validateModelByProvider: {
        ollama: input.providerValidation.validateOllamaModel,
      },
      onAiSelectionCommitted: providerId => {
        input.persistAiSelection(providerId);
      },
      setEmbeddingCapabilityRoute: input.setEmbeddingCapabilityRoute,
      setEmbeddingModel: input.setEmbeddingModel,
      embeddingProvider: input.activeEmbeddingProvider,
      selectedEmbeddingModels: input.selectedModelByDomain.embedding,
      setDomainSelectedModel: input.stableSetDomainSelectedModel,
      setEmbeddingModelErrorCode: input.stableSetEmbeddingModelErrorCode,
      onEmbeddingSelectionCommitted: providerId => {
        input.persistEmbeddingSelection(providerId);
      },
      setOverlayOpacity: input.setOverlayOpacity,
      toggleAlwaysOnTop: input.toggleAlwaysOnTop,
      alwaysOnTop: input.alwaysOnTop,
      longTermMemoryEnabled: input.longTermMemoryEnabled,
      toggleLongTermMemory: input.toggleLongTermMemory,
      setLongTermMemoryEnabled: input.setLongTermMemoryEnabled,
      addKnowledgeBase: input.addKnowledgeBase,
      updateKnowledgeBase: input.updateKnowledgeBase,
      removeKnowledgeBase: input.removeKnowledgeBase,
      setKnowledgeBaseSearchEnabled: input.setKnowledgeBaseSearchEnabled,
    },
  };
};
