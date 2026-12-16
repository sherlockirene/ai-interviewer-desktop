import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import type { AiTaskType } from 'lib/ai/types';
// Core orchestration hook for SettingScreen state composition.
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  createInvalidProviderHealth,
  createValidProviderHealth,
  resolveSelectionFailureHealth,
} from 'renderer/application/domain/providers/providerHealthState';
import { reportCapabilitySelectionFailure } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { getRuntimeCapabilityAvailabilitySnapshot } from 'renderer/application/runtime/factories/capabilityAvailability';
import { getSelectedSttCapabilityRoute } from 'renderer/application/runtime/factories/sttCapabilityRoute';
import { PreloadTtsFacade } from 'renderer/facade/preload/ttsFacade';
import type { DomainProviderSets } from 'renderer/features/settings/model/providerDomain';
import { isAiProviderId } from 'renderer/features/settings/model/providerDomain';
import type { SettingsPageProps } from 'renderer/features/settings/ui';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import {
  type EmbeddingProviderId,
  useSettingsStore,
} from 'renderer/store/settings/useSettingsStore';
import type { ProviderSource } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import {
  createCapabilityBinding,
  isCapabilityBindingUsable,
} from 'shared/capabilities/capabilitySelection';
import {
  getCapabilityModelCatalog,
  getCapabilityModelCatalogForBinding,
} from 'shared/capabilities/modelCatalog';
import { STT_LIVE_CAPABILITY_REQUIREMENT } from 'shared/stt/capabilityRoute';
import { isSttLocalOnlyProvider } from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';
import { useTtsSettings } from '../../tts/useTtsSettings';
import { useSettingsByok } from '../byok/useSettingsByok';
import { useSettingScreenIoEffects } from '../io/useSettingScreenState.io';
import { useSettingsSelectors } from '../selectors/useSettingsSelectors';
import { useSettingsValidation } from '../validation/useSettingsValidation';
import { buildSettingCoreOrchestration } from './coreOrchestrator';
import {
  type AiProviderModelValidator,
  useSettingsCoreAiSelection,
} from './settingsCore.aiSelection';
import { buildCoreByokAddStateInput } from './settingsCore.byokAddInput';
import { useSettingCoreCapabilityBindings } from './settingsCore.capabilityBindings';
import {
  resolveEmbeddingCapabilityRouteDecision,
  resolveSelectedByokCredentialBinding,
} from './settingsCore.capabilityRouteSelection';
import {
  buildCoreOrchestrationInput,
  resolveSelectedByokCredentialsByProvider,
} from './settingsCore.orchestrationInput';
import { createAuthenticatedSelectionBindings } from './settingsCore.selectionPersistence';
import { buildSettingCoreViewModel } from './settingsCore.viewModel';
import { buildCoreViewModelInput } from './settingsCore.viewModelInput';
import { handleLanguagePreferenceChange } from './useSettingScreenState.helpers';
import { useSettingsHandlers } from './useSettingsHandlers';

export const useSettingScreenStateCore = (): SettingsPageProps => {
  const {
    language,
    themePreferences,
    setThemePreferences,
    uiFontFamily,
    setUiFontFamily,
    uiFontScale,
    setUiFontScale,
    overlayOpacity,
    alwaysOnTop,
    hotkeyHint,
    setLanguage,
    setOverlayOpacity,
    toggleAlwaysOnTop,
    sttLastValidatedAt,
    setSttLastValidatedAt,
    sttAutoCommitSilenceMs,
    sttAutoCommitMinChars,
    sttSentenceWindowSec,
    sttSentenceTrimLeadingSilence,
    sttSentenceMinSpeechMs,
    sttVadEngine,
    sttVadCompactEnabled,
    sttTuningConfig,
    sttTuningPresetSelection,
    sttTuningCustomSnapshot,
    questionFormatStrategy,
    setSttAutoCommitSilenceMs,
    setSttAutoCommitMinChars,
    setSttSentenceWindowSec,
    setSttSentenceTrimLeadingSilence,
    setSttSentenceMinSpeechMs,
    setSttVadEngine,
    setSttVadCompactEnabled,
    setSttTuningConfig,
    setSttTuningPresetSelection,
    setSttTuningCustomSnapshot,
    resetSttTuningActivePreset,
    setQuestionFormatStrategy,
    aiAvailableProviders,
    aiServerManagedProviders,
    availableProvidersByDomain,
    serverManagedProvidersByDomain,
    byokActiveProfileId,
    aiLastValidatedAt,
    capabilityModelCatalogs,
    setDomainProviderSource,
    setByokActiveProfileId,
    setDomainAvailableProviders,
    setDomainProviderHealth,
    setDomainSelectedModel,
    setAiLastValidatedAt,
    providerConfigs,
    ollamaServerBaseUrl,
    tencentAsrSecretId,
    tencentAsrSecretKey,
    embeddingProvider,
    providerSourceByDomain,
    selectedModelByDomain,
    capabilitySelectionByDomain,
    capabilitySelectionByTask,
    capabilityBindingsById,
    setCapabilitySelection,
    setCapabilityRoute,
    providerHealthByDomain,
    setLongTermMemoryEnabled,
    setProviderRuntimeConfigField,
    setCapabilityModelCatalog,
    setTencentAsrSecretId,
    setTencentAsrSecretKey,
    setEmbeddingModel,
    systemPrompt,
    setSystemPrompt,
    aiRequestTimeoutMs,
    setAiRequestTimeoutMs,
    setAiTaskCapabilityModel,
    aiTaskParameterConfig,

    aiDefaultMaxOutputTokens,
    aiDefaultReasoning,
    setAiDefaultReasoning,
    aiModelCapabilitiesBySource,
    setAiTaskParameterOverride,
    setAiDefaultMaxOutputTokens,
    knowledgeBases,
    addKnowledgeBase,
    updateKnowledgeBase,
    removeKnowledgeBase,
    setKnowledgeBaseSearchEnabled,
    // Interview context settings
    interviewContextEnabled,
    interviewContextAutoExtract,
    setInterviewContextEnabled,
    setInterviewContextAutoExtract,
    // Runtime state from useSettingsSelectors
    currentOpenAiBaseUrl,
    currentOpenAiModel,
    currentClaudeModel,
    currentOllamaBaseUrl,
    currentOllamaModel,
    activeEmbeddingProvider,
    activeEmbeddingSource,
    activeAiProvider,
    activeAiSource,
    activeAiModel,
    activeOcrProvider,
  } = useSettingsSelectors();

  /** 中文：活动 AI/Embedding Binding 是模型目录读取时唯一可用的凭据身份来源。 */
  const activeAiBinding = capabilitySelectionByDomain.ai
    ? capabilityBindingsById[capabilitySelectionByDomain.ai.bindingId]
    : undefined;
  const activeEmbeddingBinding = capabilitySelectionByDomain.embedding
    ? capabilityBindingsById[capabilitySelectionByDomain.embedding.bindingId]
    : undefined;

  /** 中文：设置 UI 的模型下拉只展示正式任务 Binding 派生值，不持有第二份持久状态。 */
  const aiTaskModelSelections = SUPPORTED_AI_TASK_TYPES.reduce<
    Partial<Record<AiTaskType, string | null>>
  >((models, taskType) => {
    const selection = capabilitySelectionByTask[taskType];
    const binding = selection
      ? capabilityBindingsById[selection.bindingId]
      : undefined;
    models[taskType] = selection ? (binding?.modelId ?? null) : null;
    return models;
  }, {});

  /** 中文：任务级模型可用性直接比较正式任务 Binding 与其 Provider/source 目录。 */
  const aiTaskModelOverrideUnavailable = SUPPORTED_AI_TASK_TYPES.reduce<
    Partial<Record<AiTaskType, boolean>>
  >((unavailableByTask, taskType) => {
    const selection = capabilitySelectionByTask[taskType];
    const binding = selection
      ? capabilityBindingsById[selection.bindingId]
      : undefined;
    const modelId = binding?.modelId?.trim();
    if (!binding || !modelId) {
      unavailableByTask[taskType] = false;
      return unavailableByTask;
    }
    const catalog = getCapabilityModelCatalogForBinding({
      catalogs: capabilityModelCatalogs,
      binding,
    });
    unavailableByTask[taskType] =
      binding.validationReason === 'model_unavailable' ||
      (catalog !== undefined && !catalog.includes(modelId));
    return unavailableByTask;
  }, {});

  /** 中文：给模型错误状态只传当前 Provider/source 对应目录，不合并其他来源。 */
  const sourceModelCatalogsByProvider = Object.fromEntries(
    aiAvailableProviders.map(providerId => {
      const configuredSource = providerSourceByDomain.ai[providerId];
      const source =
        providerId === activeAiProvider && activeAiSource
          ? activeAiSource
          : (configuredSource ?? 'byok');
      const models =
        source === 'server'
          ? getCapabilityModelCatalog({
              catalogs: capabilityModelCatalogs,
              domain: 'ai',
              providerId,
              source: 'server',
            })
          : activeAiBinding?.providerId === providerId &&
              activeAiBinding.source === 'byok'
            ? getCapabilityModelCatalogForBinding({
                catalogs: capabilityModelCatalogs,
                binding: activeAiBinding,
              })
            : undefined;
      return [providerId, models ?? []];
    })
  ) as Partial<Record<AiProviderId, string[]>>;

  // 中文：STT 可用 Provider 只从能力域状态读取，旧顶层镜像不再参与设置页编排。
  const sttAvailableProviders =
    availableProvidersByDomain.stt as SttProviderId[];

  const { providerValidation, sttValidation } = useSettingsValidation();
  /** 中文：请求路由只用于展示当前执行模式，不反向改写设置页的 Service 选择。 */
  const sttCapabilityRoute = getSelectedSttCapabilityRoute(
    STT_LIVE_CAPABILITY_REQUIREMENT
  );
  const {
    longTermMemoryEnabled,
    autoSendEnabled,
    autoQuestionSilenceMs,
    setAutoQuestionSilenceMs,
    shortTermMemoryEnabled,
    shortTermMemoryCount,
    longTermMemoryTopK,
    toggleLongTermMemory,
    toggleAutoSend,
    toggleShortTermMemory,
    setShortTermMemoryCount,
    setLongTermMemoryTopK,
  } = useSettingsHandlers();

  // Interview context toggle callbacks
  const toggleInterviewContextEnabled = useCallback(() => {
    setInterviewContextEnabled(!interviewContextEnabled);
  }, [interviewContextEnabled, setInterviewContextEnabled]);

  const toggleInterviewContextAutoExtract = useCallback(() => {
    setInterviewContextAutoExtract(!interviewContextAutoExtract);
  }, [interviewContextAutoExtract, setInterviewContextAutoExtract]);

  const [embeddingModelErrorCodes, setEmbeddingModelErrorCodes] = useState<
    Partial<Record<EmbeddingProviderId, AppErrorCode | null>>
  >({
    openai: null,
    ollama: null,
    aliyun: null,
  });
  const [ollamaModelErrorCode, setOllamaModelErrorCode] =
    useState<AppErrorCode | null>(null);
  const stableSetEmbeddingModelErrorCode = useCallback(
    (providerId: EmbeddingProviderId, value: AppErrorCode | null) => {
      setEmbeddingModelErrorCodes(state => {
        if ((state[providerId] ?? null) === value) {
          return state;
        }
        return {
          ...state,
          [providerId]: value,
        };
      });
    },
    []
  );
  const stableSetDomainSelectedModel = useCallback(
    (domain: 'embedding', providerId: EmbeddingProviderId, model: string) => {
      setDomainSelectedModel(domain, providerId, model);
    },
    [setDomainSelectedModel]
  );
  const [byokKeysRefreshNonce, setByokKeysRefreshNonce] = useState(0);
  /** 中文：Embedding 卡片切换时读取当前档案已在设置页选定的非敏感凭据 ID。 */
  const selectedEmbeddingCredentialIdsRef = useRef<Record<string, string>>({});
  const authenticatedSelectionBindings = createAuthenticatedSelectionBindings({
    getSessionSnapshot: () => window.App?.auth?.getSessionSnapshot(),
    getSettings: () => useSettingsStore.getState(),
    setDomainLastAuthenticatedSelectionForUser: (userId, domain, selection) => {
      useSettingsStore
        .getState()
        .setDomainLastAuthenticatedSelectionForUser(userId, domain, selection);
    },
  });
  const modelValidationByProvider = useMemo<
    Partial<Record<AiProviderId, AiProviderModelValidator>>
  >(
    () => ({
      ollama: {
        validate: providerValidation.validateOllamaModel,
        setErrorCode: setOllamaModelErrorCode,
      },
    }),
    [providerValidation.validateOllamaModel]
  );
  const { handleAiProviderChange } = useSettingsCoreAiSelection({
    activeAiProvider,
    activeAiSource,
    setCapabilityRoute,
    setProviderRuntimeConfigField,
    setDomainProviderHealth,
    persistAiSelection: authenticatedSelectionBindings.persistAiSelection,
    modelValidationByProvider,
  });
  const {
    byokAddProvider,
    byokAddLabel,
    byokAddFieldValues: byokAddDraftFieldValues,
    byokAddStatus,
    byokAddErrorMessage,
    editingCredentialId,
    setByokAddProvider,
    setByokAddLabel,
    setByokAddFieldValue,
    setByokAddStatus,
    setByokAddErrorMessage,
    handleByokAddSubmit: submitByokAdd,
    handleByokCredentialEdit,
    handleByokAddCancel,
  } = useSettingsByok(
    buildCoreByokAddStateInput({
      currentOllamaBaseUrl,
      initialOpenAiBaseUrl: currentOpenAiBaseUrl,
      providerConfigs: {
        volcengine: providerConfigs.volcengine,
        aliyun: providerConfigs.aliyun,
      },
      providerValidation: {
        handleValidateOllama: providerValidation.handleValidateOllama,
        validateProvider: providerValidation.validateProvider,
      },
      sttValidation: {
        validateSttProviderById: sttValidation.validateSttProviderById,
      },
      setProviderRuntimeConfigField,
      bumpByokKeysRefreshNonce: () => {
        setByokKeysRefreshNonce(value => value + 1);
      },
    })
  );

  /** 中文：凭据保存成功且有模型时，复用卡片选择入口冻结默认模型与正式路由。 */
  const handleByokAddSubmit = useCallback(async () => {
    const currentSelection =
      useSettingsStore.getState().capabilitySelectionByDomain.ai;
    const currentBinding = currentSelection
      ? useSettingsStore.getState().capabilityBindingsById[
          currentSelection.bindingId
        ]
      : undefined;
    /** 中文：同一 Provider 已有正式路由时，新增凭据只入库，不擅自切换用户选择。 */
    const preserveCurrentProviderSelection =
      currentBinding !== undefined &&
      isCapabilityBindingUsable(currentBinding) &&
      currentBinding.domain === 'ai' &&
      currentBinding.providerId === byokAddProvider;
    const saved = await submitByokAdd();
    if (
      saved.ok &&
      !editingCredentialId &&
      isAiProviderId(byokAddProvider) &&
      !preserveCurrentProviderSelection
    ) {
      await handleAiProviderChange(byokAddProvider, {
        allowNewlyValidatedByok: true,
        credentialId: saved.credentialId,
        secretsProfileId: saved.secretsProfileId,
        modelValidationConfigOverride: {
          apiKey: byokAddDraftFieldValues['ollama.apiKey'] ?? '',
          baseUrl: byokAddDraftFieldValues['ollama.baseUrl'] ?? '',
        },
      });
    }
  }, [
    byokAddDraftFieldValues,
    byokAddProvider,
    editingCredentialId,
    handleAiProviderChange,
    submitByokAdd,
  ]);

  const capabilityBindings = useSettingCoreCapabilityBindings({
    persistedActiveProfileId: byokActiveProfileId,
    onPersistActiveProfileIdChange: setByokActiveProfileId,
    byokKeysRefreshNonce,
    bumpByokKeysRefreshNonce: () => {
      setByokKeysRefreshNonce(value => value + 1);
    },
    availableProvidersByDomain:
      availableProvidersByDomain as DomainProviderSets,
    serverManagedProvidersByDomain:
      serverManagedProvidersByDomain as DomainProviderSets,
    activeEmbeddingProvider,
    providerSourceByDomain: {
      ai: providerSourceByDomain.ai as Partial<
        Record<AiProviderId, ProviderSource>
      >,
      embedding: providerSourceByDomain.embedding as Partial<
        Record<EmbeddingProviderId, ProviderSource>
      >,
    },
    setDomainAvailableProviders,
    setEmbeddingModel,
    setDomainProviderSource,
    providerValidation,
    currentOpenAiBaseUrl,
    currentOllamaBaseUrl,
    providerConfigs,
    byokAddDraftFieldValues,
    setByokAddProvider,
    setByokAddLabel,
    setByokAddFieldValue,
    setByokAddStatus,
    setByokAddErrorMessage,
    persistEmbeddingSelection:
      authenticatedSelectionBindings.persistEmbeddingSelection,
    persistSttSelection: authenticatedSelectionBindings.persistSttSelection,
    aiAvailableProviders,
    activeAiProvider,
    selectedAiModels: selectedModelByDomain.ai,
    sourceModelCatalogsByProvider,
    capabilityBindingsById,
    setCapabilitySelection,
    setCapabilityRoute,
  });
  selectedEmbeddingCredentialIdsRef.current =
    capabilityBindings.byokKeysSummary.selectedKeyIdByEmbeddingProvider;

  const activeCredentialProfileId =
    capabilityBindings.byokProfileSwitcher.activeProfileId?.trim() ||
    byokActiveProfileId.trim() ||
    'default';
  /** 中文：正式 Binding 冻结活动凭据；其他卡片只读安全摘要中该 Provider 的所选凭据。 */
  const aiCredentialByProvider = resolveSelectedByokCredentialsByProvider({
    providerIds: aiAvailableProviders,
    activeProvider: activeAiProvider,
    activeBinding: activeAiBinding,
    selectedCredentialIds:
      capabilityBindings.byokKeysSummary.selectedKeyIdByAiProvider,
    activeProfileId: activeCredentialProfileId,
    domain: 'ai',
  }) as Partial<
    Record<AiProviderId, { secretsProfileId: string; credentialId: string }>
  >;
  const embeddingCredentialByProvider =
    resolveSelectedByokCredentialsByProvider({
      providerIds: availableProvidersByDomain.embedding,
      activeProvider: activeEmbeddingProvider,
      activeBinding: activeEmbeddingBinding,
      selectedCredentialIds:
        capabilityBindings.byokKeysSummary.selectedKeyIdByEmbeddingProvider,
      activeProfileId: activeCredentialProfileId,
      domain: 'embedding',
    }) as Partial<
      Record<
        EmbeddingProviderId,
        { secretsProfileId: string; credentialId: string }
      >
    >;

  /** 中文：保留最新卡片凭据摘要，避免异步重验覆盖用户刚切换的凭据。 */
  const modelCardCredentialsRef = useRef({
    ai: aiCredentialByProvider,
    embedding: embeddingCredentialByProvider,
  });
  modelCardCredentialsRef.current = {
    ai: aiCredentialByProvider,
    embedding: embeddingCredentialByProvider,
  };
  /** 中文：两个模型能力共用卡片重验入口；冻结卡片身份，不改变活动选择。 */
  const revalidateModelCard = async (
    /** 中文：用户要求验证的能力域。 */
    domain: 'ai' | 'embedding',
    /** 中文：用户点击的卡片 Provider。 */
    providerId: AiProviderId
  ) => {
    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain[domain];
    const active = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    const credential =
      domain === 'ai'
        ? aiCredentialByProvider[providerId]
        : embeddingCredentialByProvider[providerId as EmbeddingProviderId];
    const saved =
      active?.providerId === providerId && active.source === 'byok'
        ? active
        : Object.values(settings.capabilityBindingsById).find(
            binding =>
              binding.domain === domain &&
              binding.providerId === providerId &&
              binding.source === 'byok' &&
              binding.credentialId === credential?.credentialId &&
              binding.secretsProfileId === credential?.secretsProfileId &&
              binding.modelId ===
                settings.selectedModelByDomain[domain][providerId]
          );
    const target =
      saved ??
      createCapabilityBinding({
        domain,
        providerId,
        serviceId: providerId + (domain === 'ai' ? '-llm' : '-embedding'),
        source: 'byok',
        credentialId: credential?.credentialId,
        secretsProfileId: credential?.secretsProfileId,
        modelId: settings.selectedModelByDomain[domain][providerId] ?? '',
        validation: 'invalid',
      });
    const result = await providerValidation.revalidateModelProvider(
      providerId,
      target
    );
    if (result.status === 'no_active_binding') return;
    const latest = useSettingsStore.getState();
    const currentSelection = latest.capabilitySelectionByDomain[domain];
    const current = currentSelection
      ? latest.capabilityBindingsById[currentSelection.bindingId]
      : undefined;
    const latestCredential =
      domain === 'ai'
        ? modelCardCredentialsRef.current.ai[providerId]
        : modelCardCredentialsRef.current.embedding[
            providerId as EmbeddingProviderId
          ];
    // 中文：重验期间用户换了当前路由时，晚到响应不得覆盖新卡片状态。
    if (
      selection?.bindingId !== currentSelection?.bindingId ||
      current?.modelId !== active?.modelId ||
      ((current?.providerId === providerId
        ? current.modelId
        : latest.selectedModelByDomain[domain][providerId])?.trim() || undefined) !==
        (target.modelId?.trim() || undefined) ||
      latestCredential?.credentialId !== credential?.credentialId ||
      latestCredential?.secretsProfileId !== credential?.secretsProfileId
    )
      return;
    // 中文：未选中卡片也可验证；仅在目标身份仍匹配时保存该精确验证事实。
    if (
      result.status === 'valid' &&
      !latest.capabilityBindingsById[target.bindingId] &&
      target.credentialId &&
      target.secretsProfileId &&
      target.modelId &&
      latest.selectedModelByDomain[domain][providerId] === target.modelId
    ) {
      latest.upsertCapabilityBinding({
        ...target,
        validation: 'valid',
        validationReason: undefined,
        lastVerifiedAt: Date.now(),
      });
    }
    const health =
      result.status === 'valid'
        ? createValidProviderHealth('byok')
        : createInvalidProviderHealth(result.status, 'byok');
    setDomainProviderHealth(domain, providerId, health);
    if (domain === 'embedding')
      stableSetEmbeddingModelErrorCode(providerId as EmbeddingProviderId, null);
    if (result.status !== 'valid')
      reportCapabilitySelectionFailure({
        domain,
        providerId,
        serviceId: target.serviceId,
        source: 'byok',
        reason: result.status,
      });
  };

  const { derived, handlers } = buildSettingCoreOrchestration(
    buildCoreOrchestrationInput({
      providerValidation,
      capabilityModelCatalogs,
      providerSourceByDomain,
      activeAiProvider,
      activeAiSource,
      activeAiCredential:
        activeAiBinding?.source === 'byok' &&
        activeAiBinding.secretsProfileId?.trim() &&
        activeAiBinding.credentialId?.trim()
          ? {
              secretsProfileId: activeAiBinding.secretsProfileId.trim(),
              credentialId: activeAiBinding.credentialId.trim(),
            }
          : null,
      aiCredentialByProvider,
      activeAiModel,
      activeEmbeddingProvider,
      activeEmbeddingSource,
      activeEmbeddingCredential:
        activeEmbeddingBinding?.source === 'byok' &&
        activeEmbeddingBinding.secretsProfileId?.trim() &&
        activeEmbeddingBinding.credentialId?.trim()
          ? {
              secretsProfileId: activeEmbeddingBinding.secretsProfileId.trim(),
              credentialId: activeEmbeddingBinding.credentialId.trim(),
            }
          : null,
      embeddingCredentialByProvider,
      providerConfigs: {
        deepseek: providerConfigs.deepseek,
        volcengine: providerConfigs.volcengine,
        aliyun: providerConfigs.aliyun,
        'aliyun-mock': providerConfigs['aliyun-mock'],
      },
      currentModels: {
        openai: currentOpenAiModel,
        claude: currentClaudeModel,
        ollama: currentOllamaModel,
      },
      selectedModelByDomain: {
        embedding: selectedModelByDomain.embedding,
      },
      availableProvidersByDomain: {
        embedding: availableProvidersByDomain.embedding,
      },
      knowledgeBases,
      setProviderRuntimeConfigField,
      /** 中文：按卡片当前选择原子提交正式 Embedding 路由，并验证 Store 已接受该绑定。 */
      setEmbeddingCapabilityRoute: (providerId, model) => {
        const settings = useSettingsStore.getState();
        const decision = resolveEmbeddingCapabilityRouteDecision({
          /** 中文：路由策略读取的全局设置快照。 */
          settings,
          /** 中文：Embedding Provider 来自用户点击的能力卡片。 */
          providerId,
          /** 中文：Embedding 模型来自当前模型选择控件。 */
          modelId: model,
          /** 中文：BYOK 凭据来自安全摘要维护的选择状态。 */
          credentialId: selectedEmbeddingCredentialIdsRef.current[providerId],
        });
        if (decision.kind === 'unavailable') {
          setDomainProviderHealth(
            'embedding',
            providerId,
            resolveSelectionFailureHealth(
              decision.reason,
              settings.providerSourceByDomain.embedding[providerId] ?? 'byok'
            )
          );
          return false;
        }
        const binding = decision.binding;
        setCapabilityRoute(binding);
        const health =
          binding.validation !== 'valid'
            ? resolveSelectionFailureHealth(
                binding.validationReason ?? 'validation_required',
                binding.source === 'server' ? 'server' : 'byok'
              )
            : createValidProviderHealth(
                binding.source === 'server' ? 'server' : 'byok'
              );
        setDomainProviderHealth('embedding', providerId, health);
        if (health.status === 'invalid')
          reportCapabilitySelectionFailure({
            domain: 'embedding',
            providerId,
            serviceId: binding.serviceId,
            source: health.source === 'server' ? 'server' : 'byok',
            reason: health.code ?? undefined,
          });
        return (
          useSettingsStore.getState().capabilitySelectionByDomain.embedding
            ?.bindingId === binding.bindingId
        );
      },
      setEmbeddingModel,
      stableSetDomainSelectedModel,
      stableSetEmbeddingModelErrorCode,
      setOverlayOpacity,
      toggleAlwaysOnTop,
      alwaysOnTop,
      longTermMemoryEnabled,
      toggleLongTermMemory,
      setLongTermMemoryEnabled,
      addKnowledgeBase,
      updateKnowledgeBase,
      removeKnowledgeBase,
      setKnowledgeBaseSearchEnabled,
      setOllamaModelErrorCode,
      persistAiSelection: providerId => {
        void authenticatedSelectionBindings.persistAiSelection(providerId);
      },
      persistEmbeddingSelection: providerId => {
        void authenticatedSelectionBindings.persistEmbeddingSelection(
          providerId
        );
      },
    })
  );

  const {
    aiModelOptions,
    aiSelectedModels,
    embeddingAvailableProviders,
    embeddingModelOptions,
    embeddingSelectedModels,
  } = derived;

  useSettingScreenIoEffects({
    ollamaBaseUrl: currentOllamaBaseUrl,
    ollamaAvailableModels:
      (activeAiBinding && modelValidationByProvider[activeAiBinding.providerId]
        ? getCapabilityModelCatalogForBinding({
            catalogs: capabilityModelCatalogs,
            binding: activeAiBinding,
          })
        : undefined) ?? [],
    embeddingProvider: activeEmbeddingProvider,
    embeddingAvailableProviders,
    embeddingSelectedModels: selectedModelByDomain.embedding as Partial<
      Record<EmbeddingProviderId, string>
    >,
    embeddingModelOptions,
    embeddingModelErrorCodes,
    setOllamaModelErrorCode,
    setEmbeddingModelErrorCode: stableSetEmbeddingModelErrorCode,
  });

  const {
    handleAiModelSelect,
    handleEmbeddingProviderSelect,
    handleEmbeddingModelSelect,
    handleOverlayOpacityChange,
    handleToggleAlwaysOnTop,
    handleToggleLongTermMemory,
    handleToggleKnowledgeBaseSearch,
    handleRemoveKnowledgeBase,
    handleUpdateKnowledgeBaseName,
    handleImportKnowledgeBaseFiles,
  } = handlers;

  const bindSelectedByokCredential = useCallback(
    (
      /** 中文：正在更新凭据选择的能力域。 */
      domain: 'ai' | 'embedding',
      /** 中文：凭据所属的 Provider。 */
      providerId: AiProviderId | EmbeddingProviderId,
      /** 中文：用户在设置页明确选择的安全凭据 ID。 */
      credentialId: string
    ) => {
      const settings = useSettingsStore.getState();
      const normalizedCredentialId = credentialId.trim();
      const keyWasVerifiedWhenSaved =
        capabilityBindings.byokKeysSummary.summaries[
          providerId as AiProviderId
        ]?.some(
          summary =>
            summary.credentialId === normalizedCredentialId &&
            typeof summary.lastVerifiedAt === 'number' &&
            Number.isFinite(summary.lastVerifiedAt) &&
            summary.lastVerifiedAt > 0
        ) ?? false;
      const targetBinding = resolveSelectedByokCredentialBinding({
        /** 中文：路由策略读取的全局设置快照。 */
        settings,
        /** 中文：用户正在切换凭据的能力域。 */
        domain,
        /** 中文：目标安全凭据所属 Provider。 */
        providerId,
        /** 中文：用户在设置页明确选择的目标凭据 ID。 */
        credentialId: normalizedCredentialId,
        /** 中文：当前全局安全凭据档案 ID。 */
        activeProfileId: settings.byokActiveProfileId,
        /** 中文：只允许使用目标凭据自身保存时的验证事实。 */
        credentialVerifiedWhenSaved: keyWasVerifiedWhenSaved,
      });
      if (targetBinding) {
        setCapabilityRoute(targetBinding);
      }
    },
    [capabilityBindings.byokKeysSummary.summaries, setCapabilityRoute]
  );

  const ttsIO = useMemo(() => new PreloadTtsFacade(), []);
  const ttsSettings = useTtsSettings({
    summaries: capabilityBindings.byokKeysSummary.summaries,
    refreshCatalog: providerValidation.refreshByokModelCatalog,
    io: ttsIO,
    runtimeServiceKeys:
      getRuntimeCapabilityAvailabilitySnapshot()?.ttsServiceKeys ?? [],
  });
  return buildSettingCoreViewModel({
    ttsSettings,
    ...buildCoreViewModelInput({
      sttSessionMode: sttCapabilityRoute?.mode,
      providerValidation: {
        providerState: {
          lastValidatedAt: providerValidation.providerState.lastValidatedAt,
          availableProviders:
            providerValidation.providerState.availableProviders,
        },
      },
      activeAiProvider,
      activeAiSource,
      activeEmbeddingSource,
      sttValidation: {
        sttValidationState: sttValidation.sttValidationState,
        macosAuthStatus: sttValidation.macosAuthStatus,
        macosAuthErrorCode: sttValidation.macosAuthErrorCode,
        handleSttRemove: sttValidation.handleSttRemove,
        refreshMacosAuthStatus: sttValidation.refreshMacosAuthStatus,
        requestMacosAuthorization: sttValidation.requestMacosAuthorization,
      },
      capabilityBindings: {
        ...capabilityBindings,
        bindSelectedCredential: bindSelectedByokCredential,
        /** 中文：设置页卡片直接读取有效 Binding，不再根据 Provider/Service 猜凭据。 */
        sttCapabilityBindings: Object.values(capabilityBindingsById).filter(
          binding => binding.domain === 'stt'
        ),
        sttCapabilitySelection: capabilitySelectionByDomain.stt ?? null,
        providerHealth: {
          ai: providerHealthByDomain.ai as Partial<
            Record<AiProviderId, ProviderHealthState>
          >,
          embedding: providerHealthByDomain.embedding as Partial<
            Record<EmbeddingProviderId, ProviderHealthState>
          >,
          stt: providerHealthByDomain.stt,
        },
      },
      derived: {
        aiModelOptions,
        aiSelectedModels,
        embeddingAvailableProviders,
        embeddingModelOptions,
        embeddingSelectedModels,
      },
      handlers: {
        handleAiModelSelect,
        handleEmbeddingProviderSelect,
        handleEmbeddingModelSelect,
        handleOverlayOpacityChange,
        handleToggleAlwaysOnTop,
        handleToggleLongTermMemory,
        handleToggleKnowledgeBaseSearch,
        handleRemoveKnowledgeBase,
        handleUpdateKnowledgeBaseName,
        handleImportKnowledgeBaseFiles,
      },
      values: {
        sttAvailableProviders,
        sttAutoCommitSilenceMs,
        sttAutoCommitMinChars,
        sttSentenceWindowSec,
        sttSentenceTrimLeadingSilence,
        sttSentenceMinSpeechMs,
        sttVadEngine,
        sttVadCompactEnabled,
        sttTuningConfig,
        sttTuningPresetSelection,
        sttTuningCustomSnapshot,
        questionFormatStrategy,
        overlayOpacity,
        alwaysOnTop,
        hotkeyHint,
        language,
        themePreferences,
        uiFontFamily,
        uiFontScale,
        longTermMemoryEnabled,
        autoSendEnabled,
        autoQuestionSilenceMs,
        shortTermMemoryEnabled,
        shortTermMemoryCount,
        longTermMemoryTopK,
        aiRequestTimeoutMs,
        systemPrompt,
        aiAvailableProviders,
        activeOcrProvider,
        embeddingModelErrorCodes,
        activeEmbeddingProvider,
        knowledgeBases,
        ollamaModelErrorCode,
        byokAddProvider,
        byokAddLabel,
        byokAddStatus,
        byokAddErrorMessage,
        editingCredentialId,
        interviewContextEnabled,
        interviewContextAutoExtract,
        aiTaskModelOverrides: aiTaskModelSelections,
        aiTaskModelOverrideUnavailable,
        aiTaskParameterConfig,

        aiDefaultMaxOutputTokens,
        aiDefaultReasoning,
        aiModelCapabilitiesBySource,
      },
      callbacks: {
        onThemePreferencesChange: setThemePreferences,
        onUiFontFamilyChange: setUiFontFamily,
        onUiFontScaleChange: setUiFontScale,
        onAiDefaultReasoningChange: setAiDefaultReasoning,
        onAiDefaultMaxOutputTokensChange: setAiDefaultMaxOutputTokens,
        onToggleAutoSend: toggleAutoSend,
        onAutoQuestionSilenceMsChange: setAutoQuestionSilenceMs,
        onQuestionFormatStrategyChange: setQuestionFormatStrategy,
        onSttAutoCommitSilenceMsChange: setSttAutoCommitSilenceMs,
        // 中文：卡片一次点击直接提交完整 Binding，禁止 Provider/Service 双写。
        onSttServiceChange:
          capabilityBindings.sttSelectionBindings.onSttCapabilitySelect,
        onSttAutoCommitMinCharsChange: setSttAutoCommitMinChars,
        onSttSentenceWindowSecChange: setSttSentenceWindowSec,
        onSttSentenceTrimLeadingSilenceChange: setSttSentenceTrimLeadingSilence,
        onSttSentenceMinSpeechMsChange: setSttSentenceMinSpeechMs,
        onSttVadEngineChange: setSttVadEngine,
        onSttVadCompactEnabledChange: setSttVadCompactEnabled,
        onSttTuningConfigChange: setSttTuningConfig,
        onSttTuningPresetSelectionChange: setSttTuningPresetSelection,
        onSttTuningCustomSnapshotChange: setSttTuningCustomSnapshot,
        onResetSttTuningConfig: resetSttTuningActivePreset,
        onAiRequestTimeoutMsChange: setAiRequestTimeoutMs,
        onToggleShortTermMemory: toggleShortTermMemory,
        onShortTermMemoryCountChange: setShortTermMemoryCount,
        onLongTermMemoryTopKChange: setLongTermMemoryTopK,
        onSystemPromptChange: setSystemPrompt,
        onAiTaskModelOverrideChange: setAiTaskCapabilityModel,
        onAiTaskParameterOverrideChange: setAiTaskParameterOverride,
        onLanguagePreferenceChange: value => {
          handleLanguagePreferenceChange(value, setLanguage);
        },
        onAiProviderChange: providerId =>
          handleAiProviderChange(providerId, {
            credentialId:
              capabilityBindings.byokKeysSummary.selectedKeyIdByAiProvider[
                providerId
              ],
          }),
        onAiProviderRevalidate: providerId =>
          revalidateModelCard('ai', providerId),
        onAiProviderSourceChange: (providerId, source, credentialId) => {
          providerValidation.onAiProviderSourceChange(
            providerId,
            source,
            credentialId
          );
          const settings = useSettingsStore.getState();
          const selection = settings.capabilitySelectionByDomain.ai;
          const binding = selection
            ? settings.capabilityBindingsById[selection.bindingId]
            : undefined;
          if (
            binding?.domain === 'ai' &&
            binding.providerId === providerId &&
            binding.source === source
          ) {
            void authenticatedSelectionBindings.persistAiSelection(providerId);
          }
        },
        onEmbeddingProviderRevalidate: providerId =>
          revalidateModelCard('embedding', providerId as AiProviderId),
        onSttProviderRevalidate: providerId => {
          if (isSttLocalOnlyProvider(providerId)) {
            // 中文：本地 Provider 无远程凭证可校验；重新验证只更新健康状态。
            setDomainProviderHealth(
              'stt',
              providerId,
              createValidProviderHealth('local')
            );
            return;
          }
          // 中文：验证成功后的健康状态由公共 STT 验证 Runner 统一收口。
          return sttValidation
            .validateSttProviderById(providerId)
            .then(() => undefined);
        },
        onToggleInterviewContextEnabled: toggleInterviewContextEnabled,
        onToggleInterviewContextAutoExtract: toggleInterviewContextAutoExtract,
        onByokAddSubmit: handleByokAddSubmit,
        onByokAddCancel: handleByokAddCancel,
        onByokCredentialEdit: target => {
          return handleByokCredentialEdit(target);
        },
      },
    }),
  });
};
