/** 中文：STT 保留完整 Binding、来源策略和权限映射，只投影可见模块。 */
import { resolveMacosAuthPresentation } from '../../providerCardModel';
import {
  resolveProviderRemovePolicy,
  resolveProviderSourceBadges,
} from '../../providerCardPolicy';
import type {
  CapabilityCardView,
  CardAction,
} from './capability/capabilityCardTypes';
import {
  type SttProviderCardProps,
  resolveProviderHealthMessage,
} from './cardShared';
import { resolveSttProviderDisplayName } from './sttProviderDisplayName';

/** 中文：本地化来源与服务执行说明，不在布局写死英文。 */
export interface SttCardLabels {
  /** 中文：已本地化的自有凭据来源标签。 */
  byok: string;
  /** 中文：已本地化的平台来源标签。 */
  server: string;
  /** 中文：只有真实验证时间才提供。 */ timestamp?: string;
  /** 中文：来自服务声明的执行和计费粒度。 */ execution: string;
}
export function buildSttCapabilityCard(
  props: SttProviderCardProps,
  labels: SttCardLabels
): CapabilityCardView {
  const { source, text, service, providerId } = props;
  const remoteSource = source === 'local' ? null : source;
  const permission =
    source === 'local' && service.requiredPermissions?.includes('speech');
  const auth = resolveMacosAuthPresentation(props);
  const healthMessage = resolveProviderHealthMessage(text, props.health);
  const policy = resolveProviderRemovePolicy({
    domain: 'stt',
    origin: remoteSource,
    sourceCapabilities: props.sourceCapabilities,
    hasByokData: props.sourceCapabilities.byok,
  });
  const invalid = props.isSelected && props.health?.status === 'invalid';
  const edit: CardAction | undefined =
    props.secretsProfileId &&
    props.credentialId &&
    props.sourceCapabilities.byok &&
    props.onCredentialEdit
      ? {
          id: 'edit',
          label: text.editCredential,
          icon: 'edit',
          variant: 'quiet',
          disabled: props.selectionLocked,
          testId: 'byok-credential-edit',
        }
      : undefined;
  const remove: CardAction | undefined = invalid
    ? props.health?.canDelete
      ? {
          id: 'remove',
          label: text.delete,
          variant: 'quiet',
          icon: 'trash',
          destructive: true,
        }
      : undefined
    : props.isSelected && !permission && policy.showRemove
      ? {
          id: 'remove',
          label: text.remove,
          variant: 'quiet',
          icon: 'trash',
          destructive: true,
          disabled: policy.disabled,
        }
      : undefined;
  const title = resolveSttProviderDisplayName(providerId, text);
  return {
    id: JSON.stringify([
      props.bindingId,
      source,
      props.secretsProfileId,
      props.credentialId,
    ]),
    domain: 'stt',
    title,
    subtitle:
      service.displayName?.trim() !== title
        ? service.displayName?.trim()
        : undefined,
    attributes: {
      'data-stt-provider-id': providerId,
      'data-stt-service-id': service.serviceId,
      'data-stt-binding-id': props.bindingId,
      'data-health-error': Boolean(healthMessage),
    },
    selection: {
      selected: props.isSelected,
      visible: true,
      disabled: props.selectionLocked,
      reason: props.selectionLockedHint,
      testId: 'stt-provider-select',
    },
    sourceOptions:
      source === 'local'
        ? [{ value: 'local', label: text.local }]
        : resolveProviderSourceBadges({
            origin: remoteSource,
            sourceCapabilities: props.sourceCapabilities,
          })
            .filter(badge => badge.visible)
            .map(badge => ({
              value: badge.source,
              label: labels[badge.source],
              disabled: badge.disabled || props.selectionLocked,
            })),
    fields: [],
    access:
      source === 'local'
        ? {
            kind: 'local',
            authorization: permission
              ? {
                  status: {
                    label: text.authStatusValues[auth.speechStatus],
                    tone: auth.isAuthorized ? 'success' : 'warning',
                    detail:
                      [auth.authErrorMessage, auth.authStatusMessage]
                        .filter(Boolean)
                        .join(' ') || undefined,
                  },
                  action:
                    auth.authAction !== 'none' && auth.authActionLabel
                      ? {
                          id: 'authorize',
                          label: auth.authActionLabel,
                          variant: 'secondary',
                          icon: 'external',
                          testId: 'provider-auth-action',
                        }
                      : undefined,
                }
              : undefined,
          }
        : source === 'byok'
          ? {
              kind: 'byok',
              credential:
                props.credentialLabel || edit
                  ? {
                      kind: 'value',
                      id: 'credential',
                      label: text.byokKeyLabel,
                      value: props.credentialLabel ?? '',
                      actions: edit ? [edit] : [],
                    }
                  : undefined,
            }
          : { kind: 'server' },
    status: healthMessage
      ? { label: healthMessage, tone: 'warning' }
      : undefined,
    footnote: [labels.execution, labels.timestamp].filter(Boolean).join(' · '),
    footerActions:
      props.isSelected &&
      source === 'byok' &&
      props.credentialId &&
      props.secretsProfileId &&
      props.onRevalidate
        ? [
            {
              id: 'revalidate',
              label: text.revalidate,
              variant: 'secondary',
              icon: 'refresh',
              disabled: props.selectionLocked,
            },
          ]
        : [],
    menuActions: [
      remove
        ? {
            ...remove,
            disabled: remove.disabled || props.selectionLocked,
            failureMessage: text.removeFailed,
          }
        : undefined,
      source !== 'byok' ? edit : undefined,
    ].filter((item): item is CardAction => Boolean(item)),
  };
}
