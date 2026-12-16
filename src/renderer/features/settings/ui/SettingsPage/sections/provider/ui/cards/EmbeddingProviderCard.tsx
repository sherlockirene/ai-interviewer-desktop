// Embedding provider card for settings provider availability list.
import { resolveBuiltinProviderDisplayName } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { RemoteCapabilityProviderCard } from './RemoteCapabilityProviderCard';
import type { EmbeddingProviderCardProps } from './cardShared';

export const EmbeddingProviderCard = (props: EmbeddingProviderCardProps) => {
  return (
    <RemoteCapabilityProviderCard
      domain="embedding"
      providerId={props.providerId}
      providerName={
        props.text.embeddingProviders[props.providerId] ??
        resolveBuiltinProviderDisplayName(props.providerId)
      }
      text={props.text}
      isSelected={props.isSelected}
      source={props.source}
      sourceCapabilities={props.sourceCapabilities}
      modelOptions={props.modelOptions}
      selectedModel={props.selectedModel}
      byokKeySummaries={props.byokKeySummaries}
      selectedByokKeyId={props.selectedByokKeyId}
      selectedByokSecretsProfileId={props.selectedByokSecretsProfileId}
      lastValidatedAt={props.lastValidatedAt}
      errorCode={props.errorCode}
      health={props.health}
      availableCardBase={props.availableCardBase}
      availableCardSelected={props.availableCardSelected}
      availableCardError={props.availableCardError}
      onSourceChange={(providerId, source) =>
        props.onSourceChange(providerId as typeof props.providerId, source)
      }
      onModelChange={(providerId, value) =>
        props.onModelChange(providerId as typeof props.providerId, value)
      }
      onByokKeySelect={(providerId, keyId) =>
        props.onByokKeySelect(providerId as typeof props.providerId, keyId)
      }
      onByokKeyCopy={providerId =>
        props.onByokKeyCopy(providerId as typeof props.providerId)
      }
      onByokKeyDelete={providerId =>
        props.onByokKeyDelete(providerId as typeof props.providerId)
      }
      onCredentialEdit={props.onCredentialEdit}
      onSelect={providerId =>
        props.onSelect(providerId as typeof props.providerId)
      }
      onRemove={providerId =>
        props.onRemove(providerId as typeof props.providerId)
      }
      onRevalidate={
        props.onRevalidate
          ? providerId =>
              props.onRevalidate?.(providerId as typeof props.providerId)
          : undefined
      }
      dataAttribute={{
        name: 'data-embedding-provider-id',
        value: props.providerId,
      }}
    />
  );
};
