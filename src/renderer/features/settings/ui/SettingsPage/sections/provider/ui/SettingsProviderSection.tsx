import { DEFAULT_AI_MAX_OUTPUT_TOKENS } from 'lib/ai/aiTaskParameterConfig';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import type { AiTaskType } from 'lib/ai/types';
// Provider availability section for SettingsPage.
import { useEffect, useRef, useState } from 'react';
import {
  createAiProviderRecord,
  listByokAddProviderIds,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { useSettingsFramePresentation } from 'renderer/features/settings/ui/SettingsPage/SettingsFramePresentationContext';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { SettingsProviderSectionProps } from '../../../types/SettingsProviderSection.types';
import { ByokCredentialEditDialog } from './ByokCredentialEditDialog';
import type { ByokCredentialEditDialogState } from './ByokCredentialEditDialog';
import { ByokSettingsControls } from './ByokSettingsControls';
import { buildProviderDomainSections } from './SettingsProviderDomainSections';
import { SettingsProviderDomainWorkspace } from './SettingsProviderDomainWorkspace';
import { TokenBudgetControl } from './cards/TokenBudgetControl';

export type { SettingsProviderSectionProps } from '../../../types/SettingsProviderSection.types';

/** 中文：凭据摘要由安全存储按 Provider 提供；空映射表示尚未加载。 */
const EMPTY_BYOK_CREDENTIAL_SUMMARIES_BY_PROVIDER = {};
const EMPTY_AI_SELECTED_KEY_IDS = createAiProviderRecord(() => '');
const EMPTY_PROVIDER_HEALTH = {} as Partial<
  Record<string, ProviderHealthState>
>;
export const EMPTY_AI_TASK_MODEL_OVERRIDES = Object.fromEntries(
  SUPPORTED_AI_TASK_TYPES.map(taskType => [taskType, null])
) as Partial<Record<AiTaskType, string | null>>;

const resolveDefaultByokAddProvider = () => {
  const defaultProvider = listByokAddProviderIds()[0];
  if (!defaultProvider) {
    throw new Error('missing_byok_add_provider_registry');
  }
  return defaultProvider;
};

const DEFAULT_BYOK_ADD_PROVIDER = resolveDefaultByokAddProvider();

export function SettingsProviderSection({
  ttsSettings,
  settingsNavigationTarget,
  heading,
  description,
  text,
  textAvailableProviders,
  activeAiProvider,
  activeOcrProvider,
  aiProviderOrigins,
  aiProviderSourceCapabilities,
  providerLastValidatedAt,
  aiModelOptions,
  aiSelectedModels,
  aiTaskModelOverrides = EMPTY_AI_TASK_MODEL_OVERRIDES,
  aiTaskModelOverrideUnavailable,
  aiTaskParameterConfig = {},
  aiDefaultMaxOutputTokens = DEFAULT_AI_MAX_OUTPUT_TOKENS,
  aiDefaultReasoning,
  onAiDefaultReasoningChange,
  onAiDefaultMaxOutputTokensChange,
  aiModelCapabilitiesBySource = {},
  aiProviderErrors,
  aiProviderHealth = EMPTY_PROVIDER_HEALTH as SettingsProviderSectionProps['aiProviderHealth'],
  byokCredentialSummariesByProvider = EMPTY_BYOK_CREDENTIAL_SUMMARIES_BY_PROVIDER,
  aiByokSelectedKeyIds = EMPTY_AI_SELECTED_KEY_IDS,
  embeddingByokSelectedKeyIds = EMPTY_AI_SELECTED_KEY_IDS,
  byokProfiles = ['default'],
  byokActiveProfileId = 'default',
  onAiModelChange,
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
  byokAddProvider = DEFAULT_BYOK_ADD_PROVIDER,
  byokAddLabel = '',
  byokAddFieldValues = {},
  byokAddStatus = 'idle',
  byokAddErrorMessage = null,
  editingCredentialId = null,
  onByokAddProviderChange = () => undefined,
  onByokAddLabelChange = () => undefined,
  onByokAddFieldValueChange = () => undefined,
  onByokAddSubmit = () => undefined,
  onByokAddCancel = () => undefined,
  embeddingAvailableProviders,
  activeEmbeddingProvider,
  embeddingProviderOrigins,
  embeddingProviderSourceCapabilities,
  embeddingProviderLastValidatedAt,
  embeddingModelOptions,
  embeddingSelectedModels,
  embeddingProviderErrors,
  embeddingProviderHealth = EMPTY_PROVIDER_HEALTH as SettingsProviderSectionProps['embeddingProviderHealth'],
  incompatibleKnowledgeBases = [],
  onEmbeddingModelChange,
  sttAvailableProviders,
  sttCapabilityBindings,
  sttCapabilitySelection,
  sttMacosAuthStatus,
  sttMacosAuthErrorCode,
  sttSwitchLocked = false,
  sttLastValidatedAt,
  sttProviderHealth = EMPTY_PROVIDER_HEALTH as SettingsProviderSectionProps['sttProviderHealth'],
  onAiProviderChange,
  onAiProviderSourceChange = () => undefined,
  onAvailableProviderRemove,
  onAiProviderRevalidate = () => undefined,
  onEmbeddingProviderChange,
  onEmbeddingProviderRevalidate = () => undefined,
  onEmbeddingProviderSourceChange = () => undefined,
  onSttServiceChange,
  onByokCredentialEdit,
  onByokCredentialDelete,
  onRequestSttMacosAuthStatus = () => undefined,
  onSttProviderRemove,
  onSttProviderRevalidate = () => undefined,
}: SettingsProviderSectionProps) {
  const safeByokAddProvider = listByokAddProviderIds().includes(byokAddProvider)
    ? byokAddProvider
    : DEFAULT_BYOK_ADD_PROVIDER;
  const availableCardBase = `rounded-2xl p-3 transition ${UI_SURFACE.surface2} ${UI_SURFACE.ring}`;
  const availableCardSelected =
    'bg-[var(--ui-selected-surface)] ring-[var(--ui-selected-border)]';
  const availableCardError = 'bg-destructive/12 ring-destructive/45';
  const [localByokAddExpanded, setLocalByokAddExpanded] = useState(false);
  const framePresentation = useSettingsFramePresentation();
  const isByokAddExpanded =
    framePresentation?.byokAddFormOpen ?? localByokAddExpanded;
  const setIsByokAddExpanded = (
    next: boolean | ((previous: boolean) => boolean)
  ) => {
    if (framePresentation?.byokAddFormOpen !== undefined) return;
    setLocalByokAddExpanded(next);
  };
  const [credentialEditState, setCredentialEditState] =
    useState<ByokCredentialEditDialogState>('closed');
  const credentialEditRequestId = useRef(0);
  useEffect(() => {
    if (credentialEditState === 'ready' && byokAddStatus === 'success') {
      setCredentialEditState('closed');
      onByokAddCancel();
    }
  }, [byokAddStatus, credentialEditState, onByokAddCancel]);

  const closeCredentialEditor = () => {
    credentialEditRequestId.current += 1;
    setCredentialEditState('closed');
    onByokAddCancel();
  };

  const editCredential: NonNullable<
    SettingsProviderSectionProps['onByokCredentialEdit']
  > = async target => {
    const logger =
      typeof window === 'undefined' ? undefined : window.App?.logger;
    logger?.info('settings.byok_credential_edit.ui_requested', {
      domain: target.domain,
      providerId: target.providerId,
    });
    const requestId = ++credentialEditRequestId.current;
    setIsByokAddExpanded(false);
    setCredentialEditState('loading');
    if (!onByokCredentialEdit) {
      logger?.warn('settings.byok_credential_edit.callback_unavailable', {
        domain: target.domain,
        providerId: target.providerId,
        stage: 'callback',
      });
      setCredentialEditState('error');
      return false;
    }
    try {
      const loaded = await onByokCredentialEdit(target);
      if (credentialEditRequestId.current !== requestId) {
        return false;
      }
      setCredentialEditState(loaded ? 'ready' : 'error');
      logger?.info('settings.byok_credential_edit.ui_completed', {
        domain: target.domain,
        providerId: target.providerId,
        result: loaded ? 'ready' : 'unavailable',
      });
      return loaded;
    } catch {
      if (credentialEditRequestId.current === requestId) {
        setCredentialEditState('error');
      }
      logger?.warn('settings.byok_credential_edit.ui_failed', {
        domain: target.domain,
        providerId: target.providerId,
        stage: 'callback',
      });
      return false;
    }
  };

  const domainSections = buildProviderDomainSections({
    ttsSettings,
    onTtsCredentialDelete: onByokCredentialDelete,
    text,
    textAvailableProviders,
    embeddingAvailableProviders,
    sttAvailableProviders,
    sttCapabilityBindings,
    sttCapabilitySelection,
    activeAiProvider,
    activeOcrProvider,
    activeEmbeddingProvider,
    aiProviderOrigins,
    embeddingProviderOrigins,
    aiProviderSourceCapabilities,
    embeddingProviderSourceCapabilities,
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
    aiProviderHealth: aiProviderHealth as Partial<
      Record<string, ProviderHealthState>
    >,
    byokCredentialSummariesByProvider,
    aiByokSelectedKeyIds,
    embeddingByokSelectedKeyIds,
    byokActiveProfileId,
    incompatibleKnowledgeBases,
    embeddingProviderLastValidatedAt,
    embeddingModelOptions,
    embeddingSelectedModels,
    embeddingProviderErrors,
    embeddingProviderHealth: embeddingProviderHealth as Partial<
      Record<string, ProviderHealthState>
    >,
    providerLastValidatedAt,
    sttLastValidatedAt,
    sttProviderHealth: sttProviderHealth as Partial<
      Record<string, ProviderHealthState>
    >,
    sttMacosAuthStatus,
    sttMacosAuthErrorCode,
    sttSwitchLocked,
    onAiProviderChange,
    onAiProviderSourceChange,
    onAvailableProviderRemove,
    onAiProviderRevalidate,
    onAiModelChange,
    onAiTaskModelOverrideChange,
    onAiTaskParameterOverrideChange,
    onAiByokKeySelect,
    onAiByokKeyCopy,
    onAiByokKeyDelete,
    onEmbeddingProviderChange,
    onEmbeddingProviderSourceChange,
    onEmbeddingModelChange,
    onEmbeddingByokKeySelect,
    onEmbeddingByokKeyCopy,
    onEmbeddingByokKeyDelete,
    onEmbeddingProviderRevalidate,
    onSttServiceChange,
    onByokCredentialEdit: editCredential,
    onRequestSttMacosAuthStatus,
    onSttProviderRemove,
    onSttProviderRevalidate,
    availableCardBase,
    availableCardSelected,
    availableCardError,
  });

  return (
    <div className="space-y-4">
      <GroupTitle
        title={heading}
        description={description}
        className="settings-provider-heading"
      />
      <ByokSettingsControls
        text={text}
        byokProfiles={byokProfiles}
        byokActiveProfileId={byokActiveProfileId}
        byokProfileError={byokProfileError}
        onByokActiveProfileChange={onByokActiveProfileChange}
        onByokProfileCreate={onByokProfileCreate}
        onByokProfileRename={onByokProfileRename}
        onByokProfileDelete={onByokProfileDelete}
        byokCredentialSummariesByProvider={byokCredentialSummariesByProvider}
        onByokCredentialDelete={onByokCredentialDelete}
        byokAddLabel={byokAddLabel}
        byokAddFieldValues={byokAddFieldValues}
        byokAddStatus={byokAddStatus}
        byokAddErrorMessage={byokAddErrorMessage}
        editingCredentialId={editingCredentialId}
        onByokAddProviderChange={onByokAddProviderChange}
        onByokAddLabelChange={onByokAddLabelChange}
        onByokAddFieldValueChange={onByokAddFieldValueChange}
        onByokAddSubmit={onByokAddSubmit}
        onByokAddCancel={onByokAddCancel}
        onByokCredentialEdit={editCredential}
        safeByokAddProvider={safeByokAddProvider}
        isByokAddExpanded={isByokAddExpanded}
        setIsByokAddExpanded={setIsByokAddExpanded}
      />
      {!activeAiProvider ? (
        <TokenBudgetControl
          label={text.taskModelOverrides.defaultBudget}
          id="ai-default-generation-limit"
          range={{ min: 1 }}
          value={aiDefaultMaxOutputTokens}
          onChange={value => {
            if (value !== undefined) onAiDefaultMaxOutputTokensChange?.(value);
          }}
        />
      ) : null}
      <ByokCredentialEditDialog
        state={credentialEditState}
        text={text}
        provider={safeByokAddProvider}
        label={byokAddLabel}
        fieldValues={byokAddFieldValues}
        status={byokAddStatus}
        errorMessage={byokAddErrorMessage}
        editingCredentialId={editingCredentialId}
        onProviderChange={onByokAddProviderChange}
        onLabelChange={onByokAddLabelChange}
        onFieldValueChange={onByokAddFieldValueChange}
        onSubmit={onByokAddSubmit}
        onClose={closeCredentialEditor}
      />
      <SettingsProviderDomainWorkspace
        sections={domainSections}
        sttSwitchLocked={sttSwitchLocked}
        sttSwitchLockedHint={text.sttSwitchLockedHint}
        navigationTarget={settingsNavigationTarget}
      />
    </div>
  );
}
