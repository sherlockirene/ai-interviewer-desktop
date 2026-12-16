// Embedding Provider section for SettingsProviderSection.
import type { ReactNode } from 'react';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { AppErrorCode } from 'shared/appError';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import type {
  AvailableText,
  IncompatibleKnowledgeBase,
} from '../../../types/SettingsProviderSection.types';
import { EmbeddingProviderCard } from './cards/EmbeddingProviderCard';

type CardSurfaceClassNames = {
  availableCardBase: string;
  availableCardSelected: string;
  availableCardError?: string;
};

export type EmbeddingProviderSectionProps = CardSurfaceClassNames & {
  text: AvailableText;
  activeEmbeddingProvider: EmbeddingProviderId | null;
  embeddingProviderOrigins?: Partial<
    Record<EmbeddingProviderId, 'byok' | 'server' | null>
  >;
  embeddingProviderSourceCapabilities?: Partial<
    Record<EmbeddingProviderId, { byok: boolean; server: boolean }>
  >;
  embeddingAvailableProviders: EmbeddingProviderId[];
  embeddingModelOptions: Partial<Record<EmbeddingProviderId, string[]>>;
  embeddingSelectedModels: Partial<Record<EmbeddingProviderId, string>>;
  embeddingProviderErrors: Partial<
    Record<EmbeddingProviderId, AppErrorCode | null>
  >;
  embeddingProviderHealth?: Partial<
    Record<EmbeddingProviderId, ProviderHealthState>
  >;
  byokCredentialSummariesByProvider?: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  embeddingByokSelectedKeyIds?: Partial<Record<EmbeddingProviderId, string>>;
  /** 中文：当前 UI 快照中的安全凭据档案，编辑时与选中 key 一起冻结。 */
  byokActiveProfileId: string;
  incompatibleKnowledgeBases?: IncompatibleKnowledgeBase[];
  embeddingProviderLastValidatedAt: Partial<
    Record<EmbeddingProviderId, number | null>
  >;
  onEmbeddingProviderChange: (value: EmbeddingProviderId) => void;
  onEmbeddingProviderSourceChange?: (
    providerId: EmbeddingProviderId,
    source: 'byok' | 'server'
  ) => void;
  /** 中文：移除 BYOK 凭据的异步失败由 Provider 卡片收口展示。 */
  onAvailableProviderRemove: (
    providerId: EmbeddingProviderId
  ) => void | Promise<void>;
  onEmbeddingProviderRevalidate?: (providerId: EmbeddingProviderId) => void | Promise<void>;
  onEmbeddingModelChange: (
    providerId: EmbeddingProviderId,
    value: string
  ) => void;
  onEmbeddingByokKeySelect?: (
    providerId: EmbeddingProviderId,
    keyId: string
  ) => void;
  onEmbeddingByokKeyCopy?: (
    providerId: EmbeddingProviderId
  ) => void | Promise<void>;
  onEmbeddingByokKeyDelete?: (
    providerId: EmbeddingProviderId
  ) => void | Promise<void>;
  /** 中文：Embedding BYOK 卡片使用统一弹窗编辑当前凭据。 */
  onByokCredentialEdit?: (target: ByokCredentialEditTarget) => Promise<boolean>;
};

export type EmbeddingSectionResult = {
  cards: ReactNode[];
  notice: ReactNode | null;
};

type ProviderSourceCaps = { byok: boolean; server: boolean };

const resolveSource = (
  origin: 'byok' | 'server' | null | undefined,
  capabilities: ProviderSourceCaps
): 'byok' | 'server' => {
  if (origin === 'byok' || origin === 'server') {
    return origin;
  }
  if (capabilities.server && !capabilities.byok) {
    return 'server';
  }
  return 'byok';
};

const interpolate = (template: string, vars: Record<string, string>): string =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');

/**
 * Renders Embedding provider cards with model selection and BYOK key management.
 */
export const EmbeddingProviderSection = (
  props: EmbeddingProviderSectionProps
): EmbeddingSectionResult | null => {
  const {
    text,
    activeEmbeddingProvider,
    embeddingProviderOrigins,
    embeddingProviderSourceCapabilities,
    embeddingAvailableProviders,
    embeddingModelOptions,
    embeddingSelectedModels,
    embeddingProviderErrors,
    embeddingProviderHealth,
    byokCredentialSummariesByProvider,
    embeddingByokSelectedKeyIds,
    byokActiveProfileId,
    incompatibleKnowledgeBases,
    embeddingProviderLastValidatedAt,
    onEmbeddingProviderChange,
    onEmbeddingProviderSourceChange,
    onAvailableProviderRemove,
    onEmbeddingProviderRevalidate,
    onEmbeddingModelChange,
    onEmbeddingByokKeySelect,
    onEmbeddingByokKeyCopy,
    onEmbeddingByokKeyDelete,
    onByokCredentialEdit,
    availableCardBase,
    availableCardSelected,
    availableCardError,
  } = props;

  if (embeddingAvailableProviders.length === 0) {
    return null;
  }

  const cards = embeddingAvailableProviders.map(providerId => {
    const sourceCapabilities =
      embeddingProviderSourceCapabilities?.[providerId] ??
      ({ byok: true, server: false } as const);
    const source = resolveSource(
      embeddingProviderOrigins?.[providerId],
      sourceCapabilities
    );

    return (
      <EmbeddingProviderCard
        key={providerId}
        providerId={providerId}
        text={text}
        isSelected={activeEmbeddingProvider === providerId}
        source={source}
        sourceCapabilities={sourceCapabilities}
        byokKeySummaries={byokCredentialSummariesByProvider?.[providerId] ?? []}
        selectedByokKeyId={embeddingByokSelectedKeyIds?.[providerId] ?? ''}
        selectedByokSecretsProfileId={byokActiveProfileId}
        modelOptions={embeddingModelOptions[providerId] ?? []}
        selectedModel={embeddingSelectedModels[providerId] ?? ''}
        lastValidatedAt={embeddingProviderLastValidatedAt[providerId] ?? null}
        errorCode={embeddingProviderErrors[providerId] ?? null}
        health={embeddingProviderHealth?.[providerId] ?? null}
        availableCardBase={availableCardBase}
        availableCardSelected={availableCardSelected}
        availableCardError={availableCardError}
        onSourceChange={onEmbeddingProviderSourceChange ?? (() => undefined)}
        onByokKeySelect={onEmbeddingByokKeySelect ?? (() => undefined)}
        onByokKeyCopy={onEmbeddingByokKeyCopy ?? (() => undefined)}
        onByokKeyDelete={onEmbeddingByokKeyDelete ?? (() => undefined)}
        onCredentialEdit={onByokCredentialEdit}
        onModelChange={onEmbeddingModelChange}
        onSelect={onEmbeddingProviderChange}
        onRemove={onAvailableProviderRemove}
        onRevalidate={onEmbeddingProviderRevalidate}
      />
    );
  });

  let notice: ReactNode | null = null;
  if (incompatibleKnowledgeBases && incompatibleKnowledgeBases.length > 0) {
    const compatibilityText = SETTINGS_PAGE_TEXT.knowledgeBase.compatibility;
    const heading = compatibilityText.heading;
    const description = compatibilityText.description;
    const switchBackHint = compatibilityText.switchBack;

    notice = (
      <div
        className="mt-1 rounded-xl border-l-2 border-[var(--ui-status-warning-border)] bg-[var(--ui-surface-input)] px-4 py-3"
        data-testid="embedding-compatibility-prompt"
      >
        <p className="text-[length:var(--ui-font-size-12px)] font-medium text-[color:var(--ui-status-warning)]">{heading}</p>
        <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] leading-relaxed text-muted-foreground">
          {description}
        </p>
        <div className="mt-2.5 space-y-1.5">
          {incompatibleKnowledgeBases.map(kb => (
            <div
              key={kb.id}
              className="flex items-center justify-between rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2"
            >
              <span className="text-[length:var(--ui-font-size-11px)] font-medium text-foreground">
                {kb.name}
              </span>
              <span className="rounded-md bg-[var(--ui-surface-raised)] px-2 py-0.5 text-[length:var(--ui-font-size-10px)] text-muted-foreground">
                {kb.providerLabel}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2.5 text-[length:var(--ui-font-size-12px)] font-medium leading-relaxed text-[color:var(--ui-status-warning)]">
          {switchBackHint}
        </p>
      </div>
    );
  }

  return { cards, notice };
};
