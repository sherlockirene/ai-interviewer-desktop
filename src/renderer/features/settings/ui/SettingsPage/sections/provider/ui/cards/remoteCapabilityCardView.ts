import { getProviderModelDisplayName } from 'shared/ai/modelDisplayNames';
import type {
  CapabilityCardView,
  CardAction,
} from './capability/capabilityCardTypes';
import {
  formatByokCredentialLabel,
  resolveCapabilityCardState,
} from './capabilityCardState';
import { resolveProviderHealthMessage } from './cardShared';
/** 中文：远程来源投影复用原策略，只聚合安全展示信息，不操作业务状态。 */
import type { RemoteCapabilityCardInput } from './remoteCapabilityCardProps';

/** 中文：来源标签和已格式化验证时间由本地化边界提供。 */
export interface RemoteCardLabels {
  byok: string;
  server: string;
  timestamp?: string;
  /** 中文：仅按验证事实提供的简短状态，不推断服务可用性。 */
  verified: string;
  unverified: string;
  validate: string;
}

export function buildRemoteCapabilityCard(
  props: RemoteCapabilityCardInput,
  labels: RemoteCardLabels
): CapabilityCardView {
  const state = resolveCapabilityCardState(props);
  const healthMessage = resolveProviderHealthMessage(props.text, props.health);
  const error =
    healthMessage ||
    (props.errorCode
      ? (props.text.providerModelErrorMessages?.[props.providerId]?.[
          props.errorCode
        ] ?? props.text.modelErrorMessages[props.errorCode])
      : undefined);
  const invalid =
    props.health?.status === 'invalid' || Boolean(props.errorCode);
  const current = props.byokKeySummaries.find(
    item => item.credentialId === props.selectedByokKeyId
  );
  const edit: CardAction = {
    id: 'edit',
    label: props.text.editCredential,
    icon: 'edit',
    variant: 'quiet',
    disabled: !current,
    testId: 'byok-credential-edit',
  };
  const menuActions: CardAction[] = [];
  if (props.source === 'byok' && state.hasByokKeys) {
    if (props.onByokKeyCopy)
      menuActions.push({
        id: 'copy',
        label: props.text.byokKeyCopy,
        icon: 'copy',
        variant: 'quiet',
        disabled: !props.selectedByokKeyId,
      });
    menuActions.push({
      id: 'delete-current',
      label: props.text.byokKeyDelete,
      icon: 'trash',
      variant: 'quiet',
      destructive: true,
      disabled: !props.selectedByokKeyId,
      failureMessage: props.text.removeFailed,
    });
  }
  if (
    props.source === 'server' &&
    props.sourceCapabilities.byok &&
    state.hasByokKeys &&
    props.onCredentialEdit
  )
    menuActions.push(edit);
  if (invalid ? props.health?.canDelete : state.removePolicy.showRemove)
    menuActions.push({
      id: 'remove',
      label: props.text.remove,
      icon: 'trash',
      variant: 'quiet',
      destructive: true,
      disabled: state.removePolicy.disabled && !invalid,
      failureMessage: props.text.removeFailed,
    });
  const hint =
    error ||
    (state.showModelRequiredHint ? props.text.modelRequiredHint : undefined);
  return {
    id: JSON.stringify([
      props.domain,
      props.providerId,
      props.serviceId,
      props.source,
      props.selectedByokSecretsProfileId,
      props.selectedByokKeyId,
    ]),
    domain: props.domain,
    title: props.providerName,
    attributes: {
      ...(props.dataAttribute
        ? { [props.dataAttribute.name]: props.dataAttribute.value }
        : {}),
      'data-health-error': state.hasError,
    },
    selection: {
      selected: props.isSelected,
      visible: true,
      disabled: props.selectionDisabled,
    },
    sourceOptions: state.sourceBadges
      .filter(badge => badge.visible)
      .map(badge => ({
        value: badge.source,
        label: labels[badge.source],
        disabled: badge.disabled,
      })),
    fields: [
      {
        kind: 'catalog',
        id: 'model',
        label: props.text.modelLabel,
        value: props.selectedModel,
        options: props.modelOptions,
        displayNames: Object.fromEntries(
          props.modelOptions.map(modelId => [
            modelId,
            getProviderModelDisplayName(props.providerId, modelId),
          ])
        ),
      },
    ],
    access:
      props.source === 'byok'
        ? {
            kind: 'byok',
            credential: state.hasByokKeys
              ? {
                  kind: 'choice',
                  id: 'credential',
                  label: props.text.byokKeyLabel,
                  value: props.selectedByokKeyId,
                  options: props.byokKeySummaries.map(item => ({
                    value: item.credentialId,
                    label: formatByokCredentialLabel(
                      item.label,
                      item.credentialId,
                      item.displayMask
                    ),
                  })),
                  actions: props.onCredentialEdit ? [edit] : [],
                }
              : {
                  kind: 'value',
                  id: 'credential',
                  label: props.text.byokKeyLabel,
                  value: props.text.byokKeyEmpty,
                },
          }
        : { kind: 'server' },
    status: hint
      ? { label: hint, tone: 'warning' }
      : {
          label:
            props.health?.status === 'valid'
              ? labels.verified
              : labels.unverified,
          tone: props.health?.status === 'valid' ? 'success' : 'neutral',
        },
    footnote: labels.timestamp,
    menuActions,
    footerActions:
      props.source === 'byok' && props.onRevalidate
        ? [
            {
              id: 'revalidate',
              label:
                props.health?.status === 'valid' || invalid
                  ? props.text.revalidate
                  : labels.validate,
              icon: 'refresh',
              variant: 'secondary',
              disabled: !props.selectedByokKeyId,
            },
          ]
        : [],
  };
}
