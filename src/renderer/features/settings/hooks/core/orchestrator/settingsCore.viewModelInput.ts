import type { SettingsPageProps } from 'renderer/features/settings/ui';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
// Input composer for buildSettingCoreViewModel.
import type { AiProviderId } from 'shared/ai/types';

import {
  mapKnowledgeBaseListItems,
  resolveEmbeddingModelLabel,
} from '../mappers/settingsCore.configMapping';
import {
  normalizeMacosAuthStatus,
  normalizeQuestionFormatStrategy,
} from './settingsCore.viewModelInput.normalizers';
import type { BuildCoreViewModelInputArgs } from './settingsCore.viewModelInput.types';
import {
  mapAiProviderErrors,
  mapEmbeddingProviderErrors,
  mapEmbeddingProviderLastValidatedAt,
} from './useSettingScreenState.mappers';

type BuildCoreViewModelInputResult = SettingsPageProps;

export const buildCoreViewModelInput = (
  input: BuildCoreViewModelInputArgs
): BuildCoreViewModelInputResult => {
  const selectedAiModelErrors =
    input.capabilityBindings.selectedAiModelErrors ?? {};
  const aiProviderOrigins = {
    ...input.capabilityBindings.aiProviderOrigins,
  };
  if (
    input.activeAiProvider &&
    (input.activeAiSource === 'byok' || input.activeAiSource === 'server')
  ) {
    // 中文：活动卡片展示正式路由来源，避免旧偏好镜像与实际调用不一致。
    aiProviderOrigins[input.activeAiProvider] = input.activeAiSource;
  }
  const embeddingProviderOrigins = {
    ...input.capabilityBindings.embeddingProviderOrigins,
  };
  if (
    input.values.activeEmbeddingProvider &&
    (input.activeEmbeddingSource === 'byok' ||
      input.activeEmbeddingSource === 'server')
  ) {
    // 中文：活动 Embedding 卡片来源直接呈现正式路由，不使用旧偏好镜像。
    embeddingProviderOrigins[input.values.activeEmbeddingProvider] =
      input.activeEmbeddingSource;
  }
  const aiProviderHealth = Object.fromEntries(
    Object.entries(input.capabilityBindings.providerHealth.ai).filter(
      ([providerId, health]) =>
        !health?.source ||
        !aiProviderOrigins[providerId as AiProviderId] ||
        health.source === aiProviderOrigins[providerId as AiProviderId]
    )
  );
  const embeddingProviderHealth = Object.fromEntries(
    Object.entries(input.capabilityBindings.providerHealth.embedding).filter(
      ([providerId, health]) =>
        !health?.source ||
        !embeddingProviderOrigins[providerId as EmbeddingProviderId] ||
        health.source ===
          embeddingProviderOrigins[providerId as EmbeddingProviderId]
    )
  );

  return {
    /** 中文：把选择边界冻结的 STT Service 模式交给设置展示层。 */
    sttSessionMode: input.sttSessionMode,
    longTermMemoryEnabled: input.values.longTermMemoryEnabled,
    autoSendEnabled: input.values.autoSendEnabled,
    autoQuestionSilenceMs: input.values.autoQuestionSilenceMs,
    activeAiProvider: input.activeAiProvider,
    activeOcrProvider: input.values.activeOcrProvider,
    availableAiProviders:
      input.providerValidation.providerState.availableProviders,
    aiProviderOrigins,
    aiProviderSourceCapabilities:
      input.capabilityBindings.aiProviderSourceCapabilities,
    providerLastValidatedAt:
      input.providerValidation.providerState.lastValidatedAt,
    sttAvailableProviders: input.values.sttAvailableProviders,
    sttCapabilityBindings: input.capabilityBindings.sttCapabilityBindings,
    sttCapabilitySelection: input.capabilityBindings.sttCapabilitySelection,
    sttLastValidatedAt: input.sttValidation.sttValidationState.lastValidatedAt,
    sttMacosAuthStatus: normalizeMacosAuthStatus(
      input.sttValidation.macosAuthStatus
    ),
    sttMacosAuthErrorCode: input.sttValidation.macosAuthErrorCode,
    sttAutoCommitSilenceMs: input.values.sttAutoCommitSilenceMs,
    sttAutoCommitMinChars: input.values.sttAutoCommitMinChars,
    sttSentenceWindowSec: input.values.sttSentenceWindowSec,
    sttSentenceTrimLeadingSilence: input.values.sttSentenceTrimLeadingSilence,
    sttSentenceMinSpeechMs: input.values.sttSentenceMinSpeechMs,
    sttVadEngine: input.values.sttVadEngine,
    sttVadCompactEnabled: input.values.sttVadCompactEnabled,
    sttTuningConfig: input.values.sttTuningConfig,
    sttTuningPresetSelection: input.values.sttTuningPresetSelection,
    sttTuningCustomSnapshot: input.values.sttTuningCustomSnapshot,
    questionFormatStrategy: normalizeQuestionFormatStrategy(
      input.values.questionFormatStrategy
    ),
    overlayOpacity: input.values.overlayOpacity,
    alwaysOnTop: input.values.alwaysOnTop,
    hotkeyHint: input.values.hotkeyHint,
    languagePreference: input.values.language,
    themePreferences: input.values.themePreferences,
    onThemePreferencesChange: input.callbacks.onThemePreferencesChange,
    uiFontFamily: input.values.uiFontFamily,
    onUiFontFamilyChange: input.callbacks.onUiFontFamilyChange,
    uiFontScale: input.values.uiFontScale,
    onUiFontScaleChange: input.callbacks.onUiFontScaleChange,
    onAvailableProviderRemove:
      input.capabilityBindings.handleAvailableProviderRemove,
    onToggleLongTermMemory: input.handlers.handleToggleLongTermMemory,
    onToggleAutoSend: input.callbacks.onToggleAutoSend,
    onAutoQuestionSilenceMsChange:
      input.callbacks.onAutoQuestionSilenceMsChange,
    onAiProviderChange: input.callbacks.onAiProviderChange,
    onAiProviderSourceChange: (providerId, source) => {
      const credentialId =
        source === 'byok'
          ? input.capabilityBindings.byokKeysSummary.selectedKeyIdByAiProvider[
              providerId
            ]?.trim()
          : undefined;
      if (credentialId) {
        input.callbacks.onAiProviderSourceChange?.(
          providerId,
          source,
          credentialId
        );
        return;
      }
      input.callbacks.onAiProviderSourceChange?.(providerId, source);
    },
    // 中文：Service 选择回调必须来自设置编排；缺失时不再用空函数吞掉点击。
    onSttServiceChange: input.callbacks.onSttServiceChange,
    onByokCredentialEdit: input.callbacks.onByokCredentialEdit,
    onByokCredentialDelete:
      input.capabilityBindings.byokKeysSummary.deleteCredential,
    onSttProviderRemove: input.sttValidation.handleSttRemove,
    onRefreshSttMacosAuthStatus: () => {
      void input.sttValidation.refreshMacosAuthStatus();
    },
    onRequestSttMacosAuthStatus: () => {
      void input.sttValidation.requestMacosAuthorization();
    },
    onSttAutoCommitSilenceMsChange:
      input.callbacks.onSttAutoCommitSilenceMsChange,
    onSttAutoCommitMinCharsChange:
      input.callbacks.onSttAutoCommitMinCharsChange,
    onSttSentenceWindowSecChange: input.callbacks.onSttSentenceWindowSecChange,
    onSttSentenceTrimLeadingSilenceChange:
      input.callbacks.onSttSentenceTrimLeadingSilenceChange,
    onSttSentenceMinSpeechMsChange:
      input.callbacks.onSttSentenceMinSpeechMsChange,
    onSttVadEngineChange: input.callbacks.onSttVadEngineChange,
    onSttVadCompactEnabledChange: input.callbacks.onSttVadCompactEnabledChange,
    onSttTuningConfigChange: input.callbacks.onSttTuningConfigChange,
    onSttTuningPresetSelectionChange:
      input.callbacks.onSttTuningPresetSelectionChange,
    onSttTuningCustomSnapshotChange:
      input.callbacks.onSttTuningCustomSnapshotChange,
    onResetSttTuningConfig: input.callbacks.onResetSttTuningConfig,
    onQuestionFormatStrategyChange:
      input.callbacks.onQuestionFormatStrategyChange,
    aiModelOptions: input.derived.aiModelOptions,
    aiSelectedModels: input.derived.aiSelectedModels,
    aiTaskModelOverrides: input.values.aiTaskModelOverrides,
    aiTaskModelOverrideUnavailable: input.values.aiTaskModelOverrideUnavailable,
    aiTaskParameterConfig: input.values.aiTaskParameterConfig,
    aiDefaultMaxOutputTokens: input.values.aiDefaultMaxOutputTokens,
    aiDefaultReasoning: input.values.aiDefaultReasoning,
    onAiDefaultMaxOutputTokensChange:
      input.callbacks.onAiDefaultMaxOutputTokensChange,
    onAiDefaultReasoningChange: input.callbacks.onAiDefaultReasoningChange,
    aiModelCapabilitiesBySource: input.values.aiModelCapabilitiesBySource,
    aiProviderErrors: mapAiProviderErrors(
      input.values.aiAvailableProviders,
      {
        ...selectedAiModelErrors,
        ollama:
          input.values.ollamaModelErrorCode ??
          selectedAiModelErrors.ollama ??
          null,
      },
      {
        providerOrigins: input.capabilityBindings.aiProviderOrigins,
      }
    ),
    aiProviderHealth,
    byokCredentialSummariesByProvider:
      input.capabilityBindings.byokKeysSummary.summaries,
    aiByokSelectedKeyIds:
      input.capabilityBindings.byokKeysSummary.selectedKeyIdByAiProvider,
    embeddingByokSelectedKeyIds:
      input.capabilityBindings.byokKeysSummary.selectedKeyIdByEmbeddingProvider,
    onAiByokKeySelect: (providerId: AiProviderId, keyId: string) => {
      input.capabilityBindings.byokKeysSummary.setSelectedKeyId(
        providerId,
        keyId,
        'ai'
      );
      input.capabilityBindings.bindSelectedCredential?.(
        'ai',
        providerId,
        keyId
      );
    },
    onAiByokKeyCopy: (providerId: AiProviderId) =>
      input.capabilityBindings.byokKeysSummary.copySelectedKey(
        providerId,
        'ai'
      ),
    onAiByokKeyDelete: (providerId: AiProviderId) =>
      input.capabilityBindings.byokKeysSummary.deleteSelectedKey(
        providerId,
        'ai'
      ),
    onEmbeddingByokKeySelect: (
      providerId: EmbeddingProviderId,
      keyId: string
    ) => {
      input.capabilityBindings.byokKeysSummary.setSelectedKeyId(
        providerId,
        keyId,
        'embedding'
      );
      input.capabilityBindings.bindSelectedCredential?.(
        'embedding',
        providerId,
        keyId
      );
    },
    onEmbeddingByokKeyCopy: (providerId: EmbeddingProviderId) =>
      input.capabilityBindings.byokKeysSummary.copySelectedKey(
        providerId,
        'embedding'
      ),
    onEmbeddingByokKeyDelete: (providerId: EmbeddingProviderId) =>
      input.capabilityBindings.byokKeysSummary.deleteSelectedKey(
        providerId,
        'embedding'
      ),
    byokAddProvider: input.values.byokAddProvider ?? 'openai',
    byokAddLabel: input.values.byokAddLabel ?? '',
    byokAddFieldValues: input.capabilityBindings.byokAddFieldValues,
    byokAddStatus: input.values.byokAddStatus ?? 'idle',
    byokAddErrorMessage: input.values.byokAddErrorMessage ?? null,
    editingCredentialId: input.values.editingCredentialId ?? null,
    onByokAddProviderChange:
      input.capabilityBindings.byokAddBindings.onByokAddProviderChange,
    onByokAddLabelChange:
      input.capabilityBindings.byokAddBindings.onByokAddLabelChange,
    onByokAddFieldValueChange: input.capabilityBindings.setByokAddFieldValue,
    onByokAddSubmit: input.callbacks.onByokAddSubmit ?? (() => undefined),
    onByokAddCancel: input.callbacks.onByokAddCancel,
    byokProfiles: input.capabilityBindings.byokProfileSwitcher.profiles,
    byokActiveProfileId:
      input.capabilityBindings.byokProfileSwitcher.activeProfileId,
    onByokActiveProfileChange:
      input.capabilityBindings.byokProfileBindings.onByokActiveProfileChange,
    onByokProfileCreate:
      input.capabilityBindings.byokProfileBindings.onByokProfileCreate,
    onByokProfileRename:
      input.capabilityBindings.byokProfileBindings.onByokProfileRename,
    onByokProfileDelete:
      input.capabilityBindings.byokProfileBindings.onByokProfileDelete,
    byokProfileError:
      input.capabilityBindings.byokKeysSummary.credentialSnapshotError ??
      input.capabilityBindings.byokProfileSwitcher.errorMessage,
    embeddingAvailableProviders: input.derived.embeddingAvailableProviders,
    activeEmbeddingProvider: input.values.activeEmbeddingProvider,
    embeddingProviderOrigins,
    embeddingProviderSourceCapabilities:
      input.capabilityBindings.embeddingProviderSourceCapabilities,
    embeddingProviderLastValidatedAt: mapEmbeddingProviderLastValidatedAt(
      input.derived.embeddingAvailableProviders,
      input.providerValidation.providerState.lastValidatedAt
    ),
    embeddingModelOptions: input.derived.embeddingModelOptions,
    embeddingSelectedModels: input.derived.embeddingSelectedModels,
    embeddingProviderErrors: mapEmbeddingProviderErrors(
      input.derived.embeddingAvailableProviders,
      input.values.embeddingModelErrorCodes
    ),
    embeddingProviderHealth,
    onAiModelSelect: input.handlers.handleAiModelSelect,
    onAiTaskModelOverrideChange:
      input.callbacks.onAiTaskModelOverrideChange ?? (() => undefined),
    onAiTaskParameterOverrideChange:
      input.callbacks.onAiTaskParameterOverrideChange ?? (() => undefined),
    onEmbeddingModelSelect: input.handlers.handleEmbeddingModelSelect,
    onEmbeddingProviderChange: input.handlers.handleEmbeddingProviderSelect,
    onAiProviderRevalidate:
      input.callbacks.onAiProviderRevalidate ?? (() => undefined),
    onEmbeddingProviderRevalidate:
      input.callbacks.onEmbeddingProviderRevalidate ?? (() => undefined),
    onEmbeddingProviderSourceChange:
      input.capabilityBindings.embeddingSourceBindings
        .onEmbeddingProviderSourceChange,
    aiRequestTimeoutMs: input.values.aiRequestTimeoutMs,
    onAiRequestTimeoutMsChange: input.callbacks.onAiRequestTimeoutMsChange,
    shortTermMemoryEnabled: input.values.shortTermMemoryEnabled,
    shortTermMemoryCount: input.values.shortTermMemoryCount,
    longTermMemoryTopK: input.values.longTermMemoryTopK,
    knowledgeBases: mapKnowledgeBaseListItems(
      input.values.knowledgeBases,
      input.values.activeEmbeddingProvider,
      input.values.activeEmbeddingProvider
        ? (input.derived.embeddingSelectedModels[
            input.values.activeEmbeddingProvider
          ] ?? '')
        : ''
    ),
    incompatibleKnowledgeBases: (() => {
      const currentProvider = input.values.activeEmbeddingProvider;
      const currentModel = currentProvider
        ? (input.derived.embeddingSelectedModels[currentProvider] ?? '')
        : '';
      return input.values.knowledgeBases
        .filter(base => {
          // 默认面试 KB 运行时自动允许，不标记为不兼容
          if (base.id === 'interview') return false;
          // 旧版 KB（无 embeddingProviderId）视为不兼容
          if (!base.embeddingProviderId) return true;
          return (
            base.embeddingProviderId !== currentProvider ||
            (!!base.embeddingModel && base.embeddingModel !== currentModel)
          );
        })
        .map(base => ({
          id: base.id,
          name: base.name,
          providerLabel: base.embeddingProviderId
            ? resolveEmbeddingModelLabel(
                base.embeddingProviderId,
                base.embeddingModel
              )
            : '(Legacy)',
          providerId: base.embeddingProviderId ?? '',
        }));
    })(),
    onToggleShortTermMemory: input.callbacks.onToggleShortTermMemory,
    onShortTermMemoryCountChange: input.callbacks.onShortTermMemoryCountChange,
    onLongTermMemoryTopKChange: input.callbacks.onLongTermMemoryTopKChange,
    onToggleKnowledgeBaseSearch: input.handlers.handleToggleKnowledgeBaseSearch,
    onRemoveKnowledgeBase: input.handlers.handleRemoveKnowledgeBase,
    onUpdateKnowledgeBaseName: input.handlers.handleUpdateKnowledgeBaseName,
    onImportKnowledgeBaseFiles: input.handlers.handleImportKnowledgeBaseFiles,
    onOverlayOpacityChange: input.handlers.handleOverlayOpacityChange,
    onToggleAlwaysOnTop: input.handlers.handleToggleAlwaysOnTop,
    sttProviderHealth: input.capabilityBindings.providerHealth.stt as import(
      'renderer/features/settings/ui'
    ).SettingsPageProps['sttProviderHealth'],
    onSttProviderRevalidate:
      input.callbacks.onSttProviderRevalidate ?? (() => undefined),
    onLanguagePreferenceChange:
      input.callbacks.onLanguagePreferenceChange ?? (() => undefined),
    systemPrompt: input.values.systemPrompt,
    onSystemPromptChange: input.callbacks.onSystemPromptChange,
    interviewContextEnabled: input.values.interviewContextEnabled ?? false,
    onToggleInterviewContextEnabled:
      input.callbacks.onToggleInterviewContextEnabled ?? (() => undefined),
    interviewContextAutoExtract:
      input.values.interviewContextAutoExtract ?? true,
    onToggleInterviewContextAutoExtract:
      input.callbacks.onToggleInterviewContextAutoExtract ?? (() => undefined),
  };
};
