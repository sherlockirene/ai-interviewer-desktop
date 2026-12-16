/** 中文：TTS 用统一骨架组合云端访问或本地部署模块，业务回调不变。 */
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type {
  TtsSettingsCard,
  TtsSettingsViewState,
} from 'renderer/features/settings/model/ttsSettingsModel';
import type { ByokSecretCredentialReference } from 'shared/secrets/types';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import { LocalResourceCapabilityCard } from './cards/LocalResourceCapabilityCard';
import { RemoteCapabilityProviderCard } from './cards/RemoteCapabilityProviderCard';
import type { CapabilityCardIntent } from './cards/capability/capabilityCardTypes';
import { useCapabilityCardCopy } from './cards/capability/useCapabilityCardCopy';
import { buildTtsCardVoice } from './cards/ttsCardVoiceView';

export interface TtsProviderSectionProps {
  /** 中文：现有设置投影与试听回调。 */ state: TtsSettingsViewState;
  /** 中文：精确凭据编辑入口。 */ onCredentialEdit?: (
    target: ByokCredentialEditTarget
  ) => Promise<boolean>;
  /** 中文：现有批量移除与确认流程。 */ onProviderRemove?: (
    providerId: string
  ) => void | Promise<void>;
  /** 中文：精确删除当前凭据。 */ onCredentialDelete?: (
    target: ByokSecretCredentialReference
  ) => Promise<void>;
  /** 中文：保留调用兼容，视觉由公共骨架提供。 */ availableCardBase?: string;
  /** 中文：保留调用兼容。 */ availableCardSelected?: string;
  /** 中文：保留调用兼容。 */ availableCardError?: string;
}
export function TtsProviderSection(props: TtsProviderSectionProps) {
  const text = SETTINGS_PAGE_TEXT.providerSettings.available;
  const copy = useCapabilityCardCopy();
  const extraIntent = (card: TtsSettingsCard, intent: CapabilityCardIntent) => {
    if (intent.type === 'field' && intent.fieldId === 'voice')
      props.state.onVoiceChange(card.key, intent.value);
    if (intent.type === 'action') {
      if (intent.actionId === 'preview')
        props.state.preview?.onPreview(card.key);
      if (intent.actionId === 'preview-stop') props.state.preview?.onStop();
      if (intent.actionId === 'refresh-models') props.state.onRefresh(card.key);
    }
  };
  return (
    <>
      <p
        className="col-span-full select-text text-xs text-muted-foreground"
        data-tts-usage-hint
      >
        {text.tts.usageHint}
      </p>
      {props.state.cards.map(card => {
        const voice = buildTtsCardVoice(card, props.state.preview);
        return card.source === 'local' ? (
          <LocalResourceCapabilityCard
            key={card.key}
            resourceId={card.localResourceId}
            copy={copy}
            view={{
              id: card.key,
              domain: 'tts',
              title: card.name,
              attributes: { 'data-tts-provider-id': card.providerId },
              sourceOptions: [{ value: 'local', label: text.local }],
              selection: {
                selected: card.selected,
                visible: card.selected || card.canSelect,
                disabled: !card.canSelect,
                testId: 'tts-local-select',
              },
              fields: [],
              access: { kind: 'local' },
              voice,
              status:
                card.status !== 'ready' && !card.localResourceId
                  ? { label: text.tts.status[card.status], tone: 'neutral' }
                  : undefined,
            }}
            onIntent={intent => {
              if (intent.type === 'select') props.state.onSelect(card.key);
              else extraIntent(card, intent);
            }}
          />
        ) : (
          <RemoteCapabilityProviderCard
            key={card.key}
            domain="tts"
            providerId={card.providerId}
            serviceId={card.serviceId}
            providerName={card.name}
            text={text}
            source={card.source}
            sourceCapabilities={card.sourceCapabilities}
            isSelected={card.selected}
            selectionDisabled={!card.canSelect}
            modelOptions={card.modelOptions}
            selectedModel={card.model}
            byokKeySummaries={card.credentials}
            selectedByokKeyId={card.credentialId}
            selectedByokSecretsProfileId={card.profileId}
            lastValidatedAt={null}
            errorCode={null}
            availableCardBase=""
            availableCardSelected=""
            dataAttribute={{
              name: 'data-tts-provider-id',
              value: card.providerId,
            }}
            tts={{
              voice,
              status:
                card.status !== 'ready'
                  ? { label: text.tts.status[card.status], tone: 'neutral' }
                  : undefined,
              actions:
                card.source === 'byok' || card.status !== 'ready'
                  ? [
                      {
                        id: 'refresh-models',
                        label:
                          card.source === 'byok'
                            ? text.tts.refreshModels
                            : text.tts.refresh,
                        icon: 'refresh',
                        variant: 'secondary',
                        disabled: card.busy,
                      },
                    ]
                  : [],
              onIntent: intent => extraIntent(card, intent),
            }}
            onSourceChange={(_, source) =>
              props.state.onSourceChange(card.key, source)
            }
            onModelChange={(_, model) =>
              props.state.onModelChange(card.key, model)
            }
            onByokKeySelect={(_, id) =>
              props.state.onCredentialChange(card.key, id)
            }
            onByokKeyDelete={async () => {
              if (!props.onCredentialDelete)
                throw new Error('credential_action_unavailable');
              await props.onCredentialDelete({
                providerId: card.providerId,
                credentialId: card.credentialId,
                secretsProfileId: card.profileId,
              });
            }}
            onCredentialEdit={props.onCredentialEdit}
            onSelect={() => props.state.onSelect(card.key)}
            onRemove={async () => {
              if (!props.onProviderRemove)
                throw new Error('credential_action_unavailable');
              await props.onProviderRemove(card.providerId);
            }}
          />
        );
      })}
    </>
  );
}
