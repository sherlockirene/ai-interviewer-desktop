import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
// Provider section spec and public entry.
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsProviderSection } from './ui/SettingsProviderSection';
import { CapabilityFallbackSettings } from './ui/CapabilityFallbackSettings';

export { SettingsProviderSection } from './ui/SettingsProviderSection';

export const SETTINGS_PROVIDER_SECTION_ID = 'provider';

export const createSettingsProviderSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_PROVIDER_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.providerSettings.heading,
  order: 10,
  validate: () => true,
  render: context => {
    const { props } = context;
    return (
      <section className="space-y-3">
        <SettingsProviderSection
          ttsSettings={props.ttsSettings}
          settingsNavigationTarget={props.settingsNavigationTarget}
          heading={SETTINGS_PAGE_TEXT.providerSettings.heading}
          description={SETTINGS_PAGE_TEXT.providerSettings.description}
          text={SETTINGS_PAGE_TEXT.providerSettings.available}
          textAvailableProviders={context.textAvailableProviders}
          activeAiProvider={props.activeAiProvider}
          activeOcrProvider={props.activeOcrProvider}
          aiProviderOrigins={props.aiProviderOrigins}
          aiProviderSourceCapabilities={props.aiProviderSourceCapabilities}
          embeddingProviderOrigins={props.embeddingProviderOrigins}
          embeddingProviderSourceCapabilities={
            props.embeddingProviderSourceCapabilities
          }
          providerLastValidatedAt={props.providerLastValidatedAt}
          aiModelOptions={props.aiModelOptions}
          aiSelectedModels={props.aiSelectedModels}
          aiTaskModelOverrides={props.aiTaskModelOverrides}
          aiTaskModelOverrideUnavailable={props.aiTaskModelOverrideUnavailable}
          aiTaskParameterConfig={props.aiTaskParameterConfig}
          aiDefaultMaxOutputTokens={props.aiDefaultMaxOutputTokens}
          aiDefaultReasoning={props.aiDefaultReasoning}
          onAiDefaultReasoningChange={props.onAiDefaultReasoningChange}
          onAiDefaultMaxOutputTokensChange={
            props.onAiDefaultMaxOutputTokensChange
          }
          aiModelCapabilitiesBySource={props.aiModelCapabilitiesBySource}
          aiProviderErrors={props.aiProviderErrors}
          aiProviderHealth={props.aiProviderHealth}
          byokCredentialSummariesByProvider={
            props.byokCredentialSummariesByProvider
          }
          aiByokSelectedKeyIds={props.aiByokSelectedKeyIds}
          embeddingByokSelectedKeyIds={props.embeddingByokSelectedKeyIds}
          byokProfiles={props.byokProfiles}
          byokActiveProfileId={props.byokActiveProfileId}
          onAiModelChange={props.onAiModelSelect}
          onAiTaskModelOverrideChange={props.onAiTaskModelOverrideChange}
          onAiTaskParameterOverrideChange={
            props.onAiTaskParameterOverrideChange
          }
          onByokActiveProfileChange={props.onByokActiveProfileChange}
          onByokProfileCreate={props.onByokProfileCreate}
          onByokProfileRename={props.onByokProfileRename}
          onByokProfileDelete={props.onByokProfileDelete}
          byokProfileError={props.byokProfileError}
          onAiByokKeySelect={props.onAiByokKeySelect}
          onAiByokKeyCopy={props.onAiByokKeyCopy}
          onAiByokKeyDelete={props.onAiByokKeyDelete}
          onEmbeddingByokKeySelect={props.onEmbeddingByokKeySelect}
          onEmbeddingByokKeyCopy={props.onEmbeddingByokKeyCopy}
          onEmbeddingByokKeyDelete={props.onEmbeddingByokKeyDelete}
          byokAddProvider={props.byokAddProvider}
          byokAddLabel={props.byokAddLabel}
          byokAddFieldValues={props.byokAddFieldValues}
          byokAddStatus={props.byokAddStatus}
          byokAddErrorMessage={props.byokAddErrorMessage}
          editingCredentialId={props.editingCredentialId}
          onByokAddProviderChange={props.onByokAddProviderChange}
          onByokAddLabelChange={props.onByokAddLabelChange}
          onByokAddFieldValueChange={props.onByokAddFieldValueChange}
          onByokAddSubmit={props.onByokAddSubmit}
          onByokAddCancel={props.onByokAddCancel}
          embeddingAvailableProviders={props.embeddingAvailableProviders}
          activeEmbeddingProvider={props.activeEmbeddingProvider}
          embeddingProviderLastValidatedAt={
            props.embeddingProviderLastValidatedAt
          }
          embeddingModelOptions={props.embeddingModelOptions}
          embeddingSelectedModels={props.embeddingSelectedModels}
          embeddingProviderErrors={props.embeddingProviderErrors}
          embeddingProviderHealth={props.embeddingProviderHealth}
          incompatibleKnowledgeBases={props.incompatibleKnowledgeBases}
          onEmbeddingModelChange={props.onEmbeddingModelSelect}
          sttAvailableProviders={props.sttAvailableProviders}
          sttCapabilityBindings={props.sttCapabilityBindings}
          sttCapabilitySelection={props.sttCapabilitySelection}
          sttMacosAuthStatus={props.sttMacosAuthStatus}
          sttMacosAuthErrorCode={props.sttMacosAuthErrorCode}
          sttSwitchLocked={props.sttSwitchLocked}
          sttLastValidatedAt={props.sttLastValidatedAt}
          sttProviderHealth={props.sttProviderHealth}
          onAiProviderChange={props.onAiProviderChange}
          onAiProviderSourceChange={props.onAiProviderSourceChange}
          onAvailableProviderRemove={props.onAvailableProviderRemove}
          onAiProviderRevalidate={props.onAiProviderRevalidate}
          onEmbeddingProviderChange={props.onEmbeddingProviderChange}
          onEmbeddingProviderRevalidate={props.onEmbeddingProviderRevalidate}
          onEmbeddingProviderSourceChange={
            props.onEmbeddingProviderSourceChange
          }
          onSttServiceChange={props.onSttServiceChange}
          onByokCredentialEdit={props.onByokCredentialEdit}
          onByokCredentialDelete={props.onByokCredentialDelete}
          onRequestSttMacosAuthStatus={props.onRequestSttMacosAuthStatus}
          onSttProviderRemove={props.onSttProviderRemove}
          onSttProviderRevalidate={props.onSttProviderRevalidate}
        />
        <CapabilityFallbackSettings />
      </section>
    );
  },
});
