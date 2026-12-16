/** 中文：STT 服务适配保留现有一次选择与精确凭据动作，共用公共卡片布局。 */
import { useTranslation } from 'react-i18next';
import { formatTimestamp } from '../SettingsProviderCardHelpers';
import { LocalResourceCapabilityCard } from './LocalResourceCapabilityCard';
import { CapabilityCard } from './capability/CapabilityCard';
import type { CapabilityCardIntent } from './capability/capabilityCardTypes';
import { useCapabilityCardCopy } from './capability/useCapabilityCardCopy';
import type { SttProviderCardProps } from './cardShared';
import { buildSttCapabilityCard } from './sttCapabilityCardView';

export function SttProviderCard(props: SttProviderCardProps) {
  const { t } = useTranslation(['common', 'settings']);
  const copy = useCapabilityCardCopy();
  const execution = t(
    `settings:capabilityCards.sttExecution.${props.service.executionKind}`
  );
  const billing =
    props.source === 'server' && props.service.serverBillingKind
      ? t(
          `settings:capabilityCards.sttBilling.${props.service.serverBillingKind}`
        )
      : '';
  const view = buildSttCapabilityCard(props, {
    byok: t('common:badge.byok'),
    server: t('common:badge.server'),
    timestamp: props.lastValidatedAt
      ? `${props.text.lastValidated}: ${formatTimestamp(props.lastValidatedAt)}`
      : undefined,
    execution: [execution, billing].filter(Boolean).join(' · '),
  });
  /** 中文：卡片只上报一次完整服务/来源/Binding，不先写 Provider 再补 Service。 */
  const onIntent = (intent: CapabilityCardIntent) => {
    if (intent.cardId !== view.id) return;
    if (intent.type === 'select')
      props.onServiceSelect(
        props.providerId,
        props.service.serviceId,
        props.source,
        props.bindingId
      );
    if (intent.type === 'source')
      props.onServiceSelect(
        props.providerId,
        props.service.serviceId,
        intent.value,
        props.bindingIdBySource?.[intent.value]
      );
    if (intent.type !== 'action') return;
    if (intent.actionId === 'remove')
      return props.onRemove(props.providerId, props.service.serviceId);
    if (intent.actionId === 'revalidate')
      return props.onRevalidate?.(props.providerId);
    if (intent.actionId === 'authorize') props.onRequestMacosAuthStatus?.();
    if (
      intent.actionId === 'edit' &&
      props.secretsProfileId &&
      props.credentialId
    )
      return props
        .onCredentialEdit?.({
          domain: 'stt',
          providerId: props.providerId,
          secretsProfileId: props.secretsProfileId,
          credentialId: props.credentialId,
          displayName: props.credentialDisplayName ?? undefined,
        })
        .then(() => undefined);
  };
  const cardProps = {
    view,
    copy: {
      ...copy,
      select: props.text.select,
      selected: props.text.selected,
      actionFailed: props.text.removeFailed,
      pending: props.text.removePending,
    },
    onIntent,
  };
  return props.source === 'local' ? (
    <LocalResourceCapabilityCard
      {...cardProps}
      resourceId={props.service.resource?.modelId}
    />
  ) : (
    <CapabilityCard {...cardProps} />
  );
}
