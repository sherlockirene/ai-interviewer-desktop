/** 中文：将现有云端卡片设置与回调适配到公共骨架，不承担目录或路由业务。 */
import { useTranslation } from 'react-i18next';
import { useCapabilityCardLiveStatus } from 'renderer/features/settings/hooks/useCapabilityCardLiveStatus';
import { formatTimestamp } from '../SettingsProviderCardHelpers';
import { CapabilityCard } from './capability/CapabilityCard';
import type { CapabilityCardIntent } from './capability/capabilityCardTypes';
import { useCapabilityCardCopy } from './capability/useCapabilityCardCopy';
import type { RemoteCapabilityProviderCardProps } from './remoteCapabilityCardProps';
import { buildRemoteCapabilityCard } from './remoteCapabilityCardView';

export function RemoteCapabilityProviderCard(
  props: RemoteCapabilityProviderCardProps
) {
  const { t } = useTranslation(['common', 'settings']);
  const copy = useCapabilityCardCopy();
  const { issue, exactVerifiedAt } = useCapabilityCardLiveStatus({
    domain: props.domain,
    providerId: props.providerId,
    source: props.source,
    credentialId: props.selectedByokKeyId,
    secretsProfileId: props.selectedByokSecretsProfileId,
    modelId: props.selectedModel,
  });
  const initialView = buildRemoteCapabilityCard(props, {
    verified: t('settings:capabilityCards.verified'),
    unverified: t('settings:capabilityCards.unverified'),
    validate: t('settings:capabilityCards.validate'),
    byok: t('common:badge.byok'),
    server: t('common:badge.server'),
    timestamp: exactVerifiedAt
      ? `${t('settings:capabilityCards.bindingLastVerified')}: ${formatTimestamp(exactVerifiedAt)}`
      : props.lastValidatedAt
        ? `${t('settings:capabilityCards.providerLastVerified')}: ${formatTimestamp(props.lastValidatedAt)}`
        : undefined,
  });
  const baseView = issue
    ? {
        ...initialView,
        attributes: { ...initialView.attributes, 'data-health-error': true },
        status: {
          label: t(
            issue === 'model_missing'
              ? 'settings:capabilityCards.liveModelMissing'
              : 'settings:capabilityCards.liveServiceUnavailable'
          ),
          tone: 'warning' as const,
        },
      }
    : initialView;
  const view =
    baseView.domain === 'tts' && props.tts
      ? {
          ...baseView,
          voice: props.tts.voice,
          status: props.tts.status,
          footerActions: [
            ...(baseView.footerActions ?? []),
            ...props.tts.actions,
          ],
        }
      : baseView;
  /** 中文：当前渲染快照冻结完整身份，异步期间切换目标不会修改原请求参数。 */
  const onIntent = (intent: CapabilityCardIntent) => {
    if (intent.cardId !== view.id) return;
    if (
      props.tts &&
      ((intent.type === 'field' && intent.fieldId === 'voice') ||
        (intent.type === 'action' &&
          [
            'preview',
            'preview-stop',
            ...props.tts.actions.map(action => action.id),
          ].includes(intent.actionId)))
    ) {
      props.tts.onIntent(intent);
      return;
    }
    if (intent.type === 'select') {
      props.onSelect(props.providerId);
      return;
    }
    if (intent.type === 'source' && intent.value !== 'local') {
      props.onSourceChange(props.providerId, intent.value);
      return;
    }
    if (intent.type === 'field') {
      if (intent.fieldId === 'model')
        props.onModelChange(props.providerId, intent.value);
      if (intent.fieldId === 'credential')
        props.onByokKeySelect(props.providerId, intent.value);
      return;
    }
    if (intent.type !== 'action') return;
    switch (intent.actionId) {
      case 'edit': {
        const summary = props.byokKeySummaries.find(
          item => item.credentialId === props.selectedByokKeyId
        );
        if (summary)
          return props
            .onCredentialEdit?.({
              domain: props.domain,
              providerId: props.providerId,
              secretsProfileId: props.selectedByokSecretsProfileId,
              credentialId: props.selectedByokKeyId,
              displayName: summary.label,
            })
            .then(() => undefined);
        return;
      }
      case 'copy':
        return props.onByokKeyCopy?.(props.providerId);
      case 'delete-current':
        return props.onByokKeyDelete(props.providerId);
      case 'remove':
        return props.onRemove(props.providerId);
      case 'revalidate':
        return props.onRevalidate?.(props.providerId);
    }
  };
  return (
    <CapabilityCard
      view={view}
      copy={{
        ...copy,
        select: props.text.select,
        selected: props.text.selected,
        modelPlaceholder: props.text.modelPlaceholder,
        searchPlaceholder: props.text.modelSearchPlaceholder,
        noResults: props.text.modelSearchNoResults,
      }}
      onIntent={onIntent}
    />
  );
}
