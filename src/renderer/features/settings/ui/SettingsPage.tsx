import { useEffect, useMemo, useState } from 'react';
import { useSettingsFramePresentation } from 'renderer/features/settings/ui/SettingsPage/SettingsFramePresentationContext';
import {
  SettingsPageSectionNav,
  SettingsPageSections,
  SettingsPageShell,
  listSettingsSections,
  resolveSettingsSectionNavItems,
} from 'renderer/features/settings/ui/SettingsPage/index';
import { SettingsPageHeader } from 'renderer/features/settings/ui/SettingsPage/sections/common/ui/SettingsPageHeader';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import type { SettingsPageProps } from 'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';

export type { SettingsPageProps } from 'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';

const TEXT = SETTINGS_PAGE_TEXT;

const findSettingsNavigationCard = (
  /** 中文：Provider 设置区容器；为空表示 Provider 区当前不可用。 */
  sectionFrame: HTMLElement | null,
  /** 中文：通知要求定位的能力域和 Provider，不包含来源或凭据标识。 */
  target: SettingsNavigationTarget
): HTMLElement | null => {
  if (!sectionFrame || !target.domain || !target.providerId) {
    return null;
  }

  const attributeByDomain = {
    ai: 'data-provider-id',
    embedding: 'data-embedding-provider-id',
    stt: 'data-stt-provider-id',
    tts: 'data-tts-provider-id',
    ocr: 'data-ocr-provider-id',
  } as const;
  const providerAttribute = attributeByDomain[target.domain];
  const candidates = sectionFrame.querySelectorAll<HTMLElement>(
    `[${providerAttribute}]`
  );

  for (const candidate of candidates) {
    if (candidate.getAttribute(providerAttribute) !== target.providerId) {
      continue;
    }
    if (
      target.domain === 'stt' &&
      target.serviceId &&
      candidate.getAttribute('data-stt-service-id') !== target.serviceId
    ) {
      continue;
    }
    return candidate;
  }

  return null;
};

export function SettingsPage({
  ttsSettings,
  notificationControl,
  authPanel,
  longTermMemoryEnabled,
  autoSendEnabled,
  autoQuestionSilenceMs,
  onAutoQuestionSilenceMsChange,
  activeAiProvider,
  activeOcrProvider,
  availableAiProviders,
  aiProviderOrigins,
  aiProviderSourceCapabilities,
  embeddingProviderOrigins,
  embeddingProviderSourceCapabilities,
  providerLastValidatedAt,
  sttSessionMode,
  sttAvailableProviders,
  sttCapabilityBindings,
  sttCapabilitySelection,
  sttLastValidatedAt,
  sttProviderHealth,
  sttSwitchLocked = false,
  sttMacosAuthStatus = null,
  sttMacosAuthErrorCode = null,
  sttAutoCommitSilenceMs,
  sttAutoCommitMinChars,
  sttSentenceWindowSec = 60,
  sttSentenceTrimLeadingSilence = true,
  sttSentenceMinSpeechMs = 300,
  sttVadEngine = 'energy',
  sttVadCompactEnabled = true,
  sttTuningConfig,
  sttTuningPresetSelection,
  sttTuningCustomSnapshot,
  questionFormatStrategy,
  overlayOpacity,
  alwaysOnTop,
  hotkeyHint,
  languagePreference = 'auto',
  themePreferences,
  onThemePreferencesChange,
  uiFontFamily,
  onUiFontFamilyChange,
  uiFontScale,
  onUiFontScaleChange,
  onToggleLongTermMemory,
  onToggleAutoSend,
  onAiProviderChange,
  onAiProviderSourceChange = () => undefined,
  onSttServiceChange,
  onSttProviderRemove,
  onSttProviderRevalidate,
  onRefreshSttMacosAuthStatus = () => undefined,
  onRequestSttMacosAuthStatus = () => undefined,
  onSttAutoCommitSilenceMsChange,
  onSttAutoCommitMinCharsChange,
  onSttSentenceWindowSecChange = () => undefined,
  onSttSentenceTrimLeadingSilenceChange = () => undefined,
  onSttSentenceMinSpeechMsChange = () => undefined,
  onSttVadEngineChange = () => undefined,
  onSttVadCompactEnabledChange = () => undefined,
  onSttTuningConfigChange = () => undefined,
  onSttTuningPresetSelectionChange = () => undefined,
  onSttTuningCustomSnapshotChange = () => undefined,
  onResetSttTuningConfig = () => undefined,
  onQuestionFormatStrategyChange,
  aiModelOptions,
  aiSelectedModels,
  aiTaskModelOverrides,
  aiTaskModelOverrideUnavailable,
  aiTaskParameterConfig,

  aiDefaultMaxOutputTokens,
  aiDefaultReasoning,
  onAiDefaultReasoningChange,
  onAiDefaultMaxOutputTokensChange,
  aiModelCapabilitiesBySource,
  aiProviderErrors,
  aiProviderHealth,
  byokCredentialSummariesByProvider,
  aiByokSelectedKeyIds,
  embeddingByokSelectedKeyIds,
  byokProfiles,
  byokActiveProfileId,
  onAiModelSelect,
  onAiTaskModelOverrideChange = () => undefined,
  onAiTaskParameterOverrideChange = () => undefined,
  onByokActiveProfileChange = () => undefined,
  onByokProfileCreate = () => undefined,
  onByokProfileRename = () => undefined,
  onByokProfileDelete = () => undefined,
  byokProfileError = null,
  onAiByokKeySelect = () => undefined,
  onAiByokKeyCopy = () => undefined,
  onAiByokKeyDelete = () => undefined,
  onEmbeddingByokKeySelect = () => undefined,
  onEmbeddingByokKeyCopy = () => undefined,
  onEmbeddingByokKeyDelete = () => undefined,
  onByokCredentialEdit,
  onByokCredentialDelete,
  byokAddProvider = 'openai',
  byokAddLabel = '',
  byokAddFieldValues = {},
  byokAddStatus = 'idle',
  byokAddErrorMessage = null,
  editingCredentialId,
  onByokAddCancel,
  onByokAddProviderChange = () => undefined,
  onByokAddLabelChange = () => undefined,
  onByokAddFieldValueChange = () => undefined,
  onByokAddSubmit = () => undefined,
  embeddingAvailableProviders,
  activeEmbeddingProvider,
  embeddingProviderLastValidatedAt,
  embeddingModelOptions,
  embeddingSelectedModels,
  embeddingProviderErrors,
  embeddingProviderHealth,
  onEmbeddingModelSelect,
  onEmbeddingProviderChange,
  onEmbeddingProviderRevalidate,
  onEmbeddingProviderSourceChange = () => undefined,
  onAvailableProviderRemove,
  onAiProviderRevalidate,
  incompatibleKnowledgeBases,
  onOverlayOpacityChange,
  onToggleAlwaysOnTop,
  onLanguagePreferenceChange = () => undefined,
  aiRequestTimeoutMs,
  onAiRequestTimeoutMsChange,
  shortTermMemoryEnabled,
  shortTermMemoryCount,
  longTermMemoryTopK,
  knowledgeBases,
  onToggleShortTermMemory,
  onShortTermMemoryCountChange,
  onLongTermMemoryTopKChange,
  onToggleKnowledgeBaseSearch,
  onRemoveKnowledgeBase,
  onUpdateKnowledgeBaseName,
  onImportKnowledgeBaseFiles,
  knowledgeImport,
  systemPrompt,
  onSystemPromptChange,
  interviewContextEnabled = false,
  interviewContextAutoExtract = true,
  onToggleInterviewContextEnabled = () => undefined,
  onToggleInterviewContextAutoExtract = () => undefined,
  isEmbedded = false,
  hidePageHeader = false,
  initialSectionId = 'general',
  settingsNavigationTarget = null,
  onSettingsNavigationTargetApplied,
}: SettingsPageProps) {
  const [localActiveSectionId, setLocalActiveSectionId] =
    useState<string>(initialSectionId);
  const framePresentation = useSettingsFramePresentation();
  const activeSectionId =
    framePresentation?.activeSectionId ?? localActiveSectionId;
  const updateActiveSectionId =
    framePresentation?.activeSectionId === undefined
      ? setLocalActiveSectionId
      : () => undefined;
  const sectionNavItems = useMemo(() => {
    const categories = resolveSettingsSectionNavItems(listSettingsSections());
    const account = { id: 'account', label: TEXT.workspace.account };
    // 中文：账户始终置顶，键盘顺序与视觉一致；分类导航不改变业务选择。
    return [account, ...categories];
  }, []);

  useEffect(() => {
    if (
      settingsNavigationTarget &&
      framePresentation?.activeSectionId === undefined
    ) {
      setLocalActiveSectionId(settingsNavigationTarget.section);
    }
  }, [settingsNavigationTarget, framePresentation?.activeSectionId]);

  useEffect(() => {
    if (
      !settingsNavigationTarget ||
      framePresentation?.activeSectionId !== undefined ||
      activeSectionId !== settingsNavigationTarget.section
    ) {
      return;
    }

    const sectionFrame = document.querySelector<HTMLElement>(
      `[data-settings-section-frame="${settingsNavigationTarget.section}"]`
    );
    const targetCard = findSettingsNavigationCard(
      sectionFrame,
      settingsNavigationTarget
    );
    (targetCard ?? sectionFrame)?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'center',
    });
    onSettingsNavigationTargetApplied?.();
  }, [
    activeSectionId,
    framePresentation?.activeSectionId,
    onSettingsNavigationTargetApplied,
    settingsNavigationTarget,
  ]);

  return (
    <SettingsPageShell
      compactRows={
        activeSectionId === 'behavior' || activeSectionId === 'knowledge-base'
      }
      isEmbedded={isEmbedded}
      hideHeader={hidePageHeader}
      header={
        <SettingsPageHeader
          title={TEXT.title}
          description={TEXT.description}
          showNav={!isEmbedded}
          trailingControl={notificationControl}
        />
      }
      authPanel={activeSectionId === 'account' ? authPanel : undefined}
      sectionNav={
        <SettingsPageSectionNav
          heading={TEXT.sectionNav.heading}
          activeSectionId={activeSectionId}
          items={sectionNavItems}
          onChange={updateActiveSectionId}
        />
      }
    >
      <h1 className="select-text text-lg font-semibold text-foreground">
        {sectionNavItems.find(item => item.id === activeSectionId)?.label}
      </h1>
      <SettingsPageSections
        ttsSettings={ttsSettings}
        settingsNavigationTarget={settingsNavigationTarget}
        activeSectionId={activeSectionId}
        authPanel={authPanel}
        longTermMemoryEnabled={longTermMemoryEnabled}
        autoSendEnabled={autoSendEnabled}
        autoQuestionSilenceMs={autoQuestionSilenceMs}
        activeAiProvider={activeAiProvider}
        activeOcrProvider={activeOcrProvider}
        availableAiProviders={availableAiProviders}
        aiProviderOrigins={aiProviderOrigins}
        aiProviderSourceCapabilities={aiProviderSourceCapabilities}
        embeddingProviderOrigins={embeddingProviderOrigins}
        embeddingProviderSourceCapabilities={
          embeddingProviderSourceCapabilities
        }
        providerLastValidatedAt={providerLastValidatedAt}
        sttSessionMode={sttSessionMode}
        sttAvailableProviders={sttAvailableProviders}
        sttCapabilityBindings={sttCapabilityBindings}
        sttCapabilitySelection={sttCapabilitySelection}
        sttLastValidatedAt={sttLastValidatedAt}
        sttProviderHealth={sttProviderHealth}
        sttSwitchLocked={sttSwitchLocked}
        sttMacosAuthStatus={sttMacosAuthStatus}
        sttMacosAuthErrorCode={sttMacosAuthErrorCode}
        sttAutoCommitSilenceMs={sttAutoCommitSilenceMs}
        sttAutoCommitMinChars={sttAutoCommitMinChars}
        sttSentenceWindowSec={sttSentenceWindowSec}
        sttSentenceTrimLeadingSilence={sttSentenceTrimLeadingSilence}
        sttSentenceMinSpeechMs={sttSentenceMinSpeechMs}
        sttVadEngine={sttVadEngine}
        sttVadCompactEnabled={sttVadCompactEnabled}
        sttTuningConfig={sttTuningConfig}
        sttTuningPresetSelection={sttTuningPresetSelection}
        sttTuningCustomSnapshot={sttTuningCustomSnapshot}
        questionFormatStrategy={questionFormatStrategy}
        overlayOpacity={overlayOpacity}
        alwaysOnTop={alwaysOnTop}
        hotkeyHint={hotkeyHint}
        languagePreference={languagePreference}
        themePreferences={themePreferences}
        onThemePreferencesChange={onThemePreferencesChange}
        uiFontFamily={uiFontFamily}
        onUiFontFamilyChange={onUiFontFamilyChange}
        uiFontScale={uiFontScale}
        onUiFontScaleChange={onUiFontScaleChange}
        onToggleLongTermMemory={onToggleLongTermMemory}
        onToggleAutoSend={onToggleAutoSend}
        onAutoQuestionSilenceMsChange={onAutoQuestionSilenceMsChange}
        onAiProviderChange={onAiProviderChange}
        onAiProviderSourceChange={onAiProviderSourceChange}
        onSttServiceChange={onSttServiceChange}
        onSttProviderRemove={onSttProviderRemove}
        onSttProviderRevalidate={onSttProviderRevalidate}
        onRefreshSttMacosAuthStatus={onRefreshSttMacosAuthStatus}
        onRequestSttMacosAuthStatus={onRequestSttMacosAuthStatus}
        onSttAutoCommitSilenceMsChange={onSttAutoCommitSilenceMsChange}
        onSttAutoCommitMinCharsChange={onSttAutoCommitMinCharsChange}
        onSttSentenceWindowSecChange={onSttSentenceWindowSecChange}
        onSttSentenceTrimLeadingSilenceChange={
          onSttSentenceTrimLeadingSilenceChange
        }
        onSttSentenceMinSpeechMsChange={onSttSentenceMinSpeechMsChange}
        onSttVadEngineChange={onSttVadEngineChange}
        onSttVadCompactEnabledChange={onSttVadCompactEnabledChange}
        onSttTuningConfigChange={onSttTuningConfigChange}
        onSttTuningPresetSelectionChange={onSttTuningPresetSelectionChange}
        onSttTuningCustomSnapshotChange={onSttTuningCustomSnapshotChange}
        onResetSttTuningConfig={onResetSttTuningConfig}
        onQuestionFormatStrategyChange={onQuestionFormatStrategyChange}
        aiModelOptions={aiModelOptions}
        aiSelectedModels={aiSelectedModels}
        aiTaskModelOverrides={aiTaskModelOverrides}
        aiTaskModelOverrideUnavailable={aiTaskModelOverrideUnavailable}
        aiTaskParameterConfig={aiTaskParameterConfig}
        aiDefaultMaxOutputTokens={aiDefaultMaxOutputTokens}
        aiDefaultReasoning={aiDefaultReasoning}
        onAiDefaultReasoningChange={onAiDefaultReasoningChange}
        onAiDefaultMaxOutputTokensChange={onAiDefaultMaxOutputTokensChange}
        aiModelCapabilitiesBySource={aiModelCapabilitiesBySource}
        aiProviderErrors={aiProviderErrors}
        aiProviderHealth={aiProviderHealth}
        byokCredentialSummariesByProvider={byokCredentialSummariesByProvider}
        aiByokSelectedKeyIds={aiByokSelectedKeyIds}
        embeddingByokSelectedKeyIds={embeddingByokSelectedKeyIds}
        byokProfiles={byokProfiles}
        byokActiveProfileId={byokActiveProfileId}
        onAiModelSelect={onAiModelSelect}
        onAiTaskModelOverrideChange={onAiTaskModelOverrideChange}
        onAiTaskParameterOverrideChange={onAiTaskParameterOverrideChange}
        onByokActiveProfileChange={onByokActiveProfileChange}
        onByokProfileCreate={onByokProfileCreate}
        onByokProfileRename={onByokProfileRename}
        onByokProfileDelete={onByokProfileDelete}
        byokProfileError={byokProfileError}
        onAiByokKeySelect={onAiByokKeySelect}
        onAiByokKeyCopy={onAiByokKeyCopy}
        onAiByokKeyDelete={onAiByokKeyDelete}
        onEmbeddingByokKeySelect={onEmbeddingByokKeySelect}
        onEmbeddingByokKeyCopy={onEmbeddingByokKeyCopy}
        onEmbeddingByokKeyDelete={onEmbeddingByokKeyDelete}
        onByokCredentialEdit={onByokCredentialEdit}
        onByokCredentialDelete={onByokCredentialDelete}
        byokAddProvider={byokAddProvider}
        byokAddLabel={byokAddLabel}
        byokAddFieldValues={byokAddFieldValues}
        byokAddStatus={byokAddStatus}
        byokAddErrorMessage={byokAddErrorMessage}
        editingCredentialId={editingCredentialId}
        onByokAddCancel={onByokAddCancel}
        onByokAddProviderChange={onByokAddProviderChange}
        onByokAddLabelChange={onByokAddLabelChange}
        onByokAddFieldValueChange={onByokAddFieldValueChange}
        onByokAddSubmit={onByokAddSubmit}
        embeddingAvailableProviders={embeddingAvailableProviders}
        activeEmbeddingProvider={activeEmbeddingProvider}
        embeddingProviderLastValidatedAt={embeddingProviderLastValidatedAt}
        embeddingModelOptions={embeddingModelOptions}
        embeddingSelectedModels={embeddingSelectedModels}
        embeddingProviderErrors={embeddingProviderErrors}
        embeddingProviderHealth={embeddingProviderHealth}
        onEmbeddingModelSelect={onEmbeddingModelSelect}
        onEmbeddingProviderChange={onEmbeddingProviderChange}
        onEmbeddingProviderRevalidate={onEmbeddingProviderRevalidate}
        onEmbeddingProviderSourceChange={onEmbeddingProviderSourceChange}
        onAvailableProviderRemove={onAvailableProviderRemove}
        onAiProviderRevalidate={onAiProviderRevalidate}
        incompatibleKnowledgeBases={incompatibleKnowledgeBases}
        onOverlayOpacityChange={onOverlayOpacityChange}
        onToggleAlwaysOnTop={onToggleAlwaysOnTop}
        onLanguagePreferenceChange={onLanguagePreferenceChange}
        aiRequestTimeoutMs={aiRequestTimeoutMs}
        onAiRequestTimeoutMsChange={onAiRequestTimeoutMsChange}
        shortTermMemoryEnabled={shortTermMemoryEnabled}
        shortTermMemoryCount={shortTermMemoryCount}
        longTermMemoryTopK={longTermMemoryTopK}
        knowledgeBases={knowledgeBases}
        onToggleShortTermMemory={onToggleShortTermMemory}
        onShortTermMemoryCountChange={onShortTermMemoryCountChange}
        onLongTermMemoryTopKChange={onLongTermMemoryTopKChange}
        onToggleKnowledgeBaseSearch={onToggleKnowledgeBaseSearch}
        onRemoveKnowledgeBase={onRemoveKnowledgeBase}
        onUpdateKnowledgeBaseName={onUpdateKnowledgeBaseName}
        onImportKnowledgeBaseFiles={onImportKnowledgeBaseFiles}
        knowledgeImport={knowledgeImport}
        systemPrompt={systemPrompt}
        onSystemPromptChange={onSystemPromptChange}
        interviewContextEnabled={interviewContextEnabled}
        interviewContextAutoExtract={interviewContextAutoExtract}
        onToggleInterviewContextEnabled={onToggleInterviewContextEnabled}
        onToggleInterviewContextAutoExtract={
          onToggleInterviewContextAutoExtract
        }
        isEmbedded={isEmbedded}
      />
    </SettingsPageShell>
  );
}
