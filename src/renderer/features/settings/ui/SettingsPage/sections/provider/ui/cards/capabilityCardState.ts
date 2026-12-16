import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
// Shared card state resolver for provider capability cards.
import type { AppErrorCode } from 'shared/appError';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import {
  resolveProviderCardPolicy,
  resolveProviderSourceBadges,
} from '../../providerCardPolicy';

type CapabilityCardDomain = 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';

export const resolveCapabilityCardState = (input: {
  domain: CapabilityCardDomain;
  source: 'byok' | 'server';
  sourceCapabilities: { byok: boolean; server: boolean };
  byokKeySummaries: readonly ByokSecretCredentialSummary[];
  modelOptions: string[];
  selectedModel: string;
  isSelected: boolean;
  errorCode: AppErrorCode | null;
  health?: ProviderHealthState | null;
}) => {
  const hasByokKeys = input.byokKeySummaries.length > 0;
  const selectedModel = input.selectedModel.trim();
  const embeddingModelAvailable =
    Boolean(selectedModel) &&
    (input.modelOptions.length === 0 ||
      input.modelOptions.some(model => model.trim() === selectedModel));
  const cardPolicy = resolveProviderCardPolicy({
    domain: input.domain,
    origin: input.source,
    sourceCapabilities: input.sourceCapabilities,
    hasByokData: hasByokKeys,
  });
  return {
    hasError: Boolean(input.errorCode) || input.health?.status === 'invalid',
    hasByokKeys,
    removePolicy: cardPolicy.remove,
    sourceBadges: resolveProviderSourceBadges({
      origin: input.source,
      sourceCapabilities: input.sourceCapabilities,
    }),
    showModelRequiredHint:
      input.domain === 'embedding'
        ? !embeddingModelAvailable
        : input.isSelected &&
          input.modelOptions.length > 0 &&
          !input.selectedModel,
  };
};

export const formatByokCredentialLabel = (
  label: string | undefined,
  keyId: string,
  displayMask: string
): string => {
  const alias = (label?.trim() || keyId).trim();
  const compactAlias = alias.length > 24 ? `${alias.slice(0, 21)}...` : alias;
  return `${compactAlias} · ${displayMask.trim() || '****'}`;
};
