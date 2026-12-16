import i18next from 'i18next';
import type { Logger } from 'lib/logger/Logger';
import type { AuthDomainError } from 'shared/auth/types';

// Centralized mappings from auth/ai errors to product notification messages.
import type {
  NotificationCapabilityContext,
  NotificationInput,
} from '../../types/notificationTypes';
import { mapSharedNotification } from '../ai/notificationMappings.ai';
import { mapAuthDomainNotification } from '../auth/notificationMappings.auth';
import { mapSttNotification } from '../stt/notificationMappings.stt';
import {
  type NotificationErrorSource,
  type NotificationMappingResult,
  createFallbackTrace,
  normalizeNotificationCapabilityReason,
  parseErrorLike,
} from './notificationErrorNormalizer';
import { createFallbackUnknownNotification } from './notificationMappingCatalog';
import { normalizeSignal } from './notificationMappingSignals';

const actionLabel = (
  /** 中文：通知动作的国际化键。 */
  key: string,
  /** 中文：翻译资源不可用时的安全默认文案。 */
  fallback: string
): string =>
  i18next.t(key, { ns: 'notification', defaultValue: fallback }) || fallback;

/** 中文：只给设置可修复的配置错误补能力级文案；瞬时错误保持原映射。 */
const finalizeMapping = (
  /** 中文：既有错误映射结果，产品状态与错误分类保持不变。 */
  result: NotificationMappingResult,
  /** 中文：本次冻结路由的安全摘要；不含凭据值或档案 ID。 */
  context: NotificationCapabilityContext | undefined,
  /** 中文：已归一化的错误字段，用于生成稳定原因。 */
  parsed: ReturnType<typeof parseErrorLike>
): NotificationMappingResult => {
  if (!context || !result.notification) return result;

  const normalizedReason =
    normalizeNotificationCapabilityReason(parsed?.reason) ??
    normalizeNotificationCapabilityReason(result.notification.reason) ??
    normalizeNotificationCapabilityReason(parsed?.code) ??
    normalizeNotificationCapabilityReason(context.normalizedReason);
  const capabilityContext: NotificationCapabilityContext = {
    domain: context.domain,
    ...(context.providerId ? { providerId: context.providerId } : {}),
    ...(context.providerDisplayName
      ? { providerDisplayName: context.providerDisplayName }
      : {}),
    ...(context.serviceId ? { serviceId: context.serviceId } : {}),
    ...(context.source ? { source: context.source } : {}),
    ...(normalizedReason ? { normalizedReason } : {}),
  };
  const dedupeScope = [
    context.domain,
    context.serviceId ?? '-',
    context.providerId ?? '-',
    context.source ?? '-',
  ].join(':');
  let notification: NotificationInput = {
    ...result.notification,
    capabilityContext,
    dedupeKey: `${result.notification.dedupeKey ?? result.notification.code}:${dedupeScope}`,
  };
  const mappedReason = normalizeSignal(result.notification.reason);
  const needsCapabilityGuidance =
    !mappedReason ||
    mappedReason === 'provider_not_configured' ||
    mappedReason === 'provider_source_not_selected' ||
    mappedReason === 'tencent_realtime_auth_failed';

  if (normalizeSignal(parsed?.reason) === 'model_catalog_refresh_failed') {
    notification = {
      ...notification,
      code: 'retryable',
      reason: 'model_catalog_refresh_failed',
      message: i18next.t('ai.capabilityCatalogRefreshFailed', {
        ns: 'notification',
        defaultValue:
          '{{provider}} {{capability}} model list could not be refreshed. Your saved selection is unchanged. Check the connection or service address in Settings.',
        provider:
          context.providerDisplayName ?? context.providerId ?? 'AI Provider',
        capability: i18next.t(`ai.capabilityLabels.${context.domain}`, {
          ns: 'notification',
          defaultValue: context.domain.toUpperCase(),
        }),
      }),
      messageTranslation: {
        key: 'ai.capabilityCatalogRefreshFailed',
        params: {
          provider:
            context.providerDisplayName ?? context.providerId ?? 'AI Provider',
          capability: { key: `ai.capabilityLabels.${context.domain}` },
        },
      },
      action: {
        id: 'open_settings',
        label: actionLabel('actions.openSettings', 'Open Settings'),
        labelTranslation: { key: 'actions.openSettings' },
      },
    };
  }

  if (
    result.productState === 'provider_not_configured' &&
    normalizeSignal(parsed?.reason) !== 'available_providers_empty' &&
    needsCapabilityGuidance
  ) {
    const capability =
      i18next.t(`ai.capabilityLabels.${context.domain}`, {
        ns: 'notification',
        defaultValue: context.domain.toUpperCase(),
      }) || context.domain.toUpperCase();
    const provider =
      context.providerDisplayName ?? context.providerId ?? 'AI Provider';
    const isServer = context.source === 'server';
    const messageKey = isServer
      ? 'ai.capabilityServerUnavailable'
      : context.source === 'byok'
        ? 'ai.capabilityByokUnavailable'
        : context.source === 'local'
          ? 'ai.capabilityLocalUnavailable'
          : 'ai.capabilityUnavailable';
    const fallback = isServer
      ? `${provider} ${capability} server configuration is unavailable. Contact your administrator or support to check the Server capability.`
      : context.source === 'byok'
        ? `${provider} ${capability} configuration is unavailable. Check the selected model or BYOK credentials in Settings.`
        : context.source === 'local'
          ? `${provider} ${capability} local configuration is unavailable. Check the selected service or model in Settings.`
          : `${capability} configuration is unavailable. Check the selected service, model, or credentials in Settings.`;
    const message =
      i18next.t(messageKey, {
        ns: 'notification',
        defaultValue: fallback,
        provider,
        capability,
      }) || fallback;
    notification = {
      ...notification,
      message,
      messageTranslation: {
        key: messageKey,
        params: {
          provider,
          capability: { key: `ai.capabilityLabels.${context.domain}` },
        },
      },
      action: isServer
        ? {
            id: 'contact_support',
            label: actionLabel('actions.contactSupport', 'Contact Support'),
            labelTranslation: { key: 'actions.contactSupport' },
          }
        : {
            id: 'open_settings',
            label: actionLabel('actions.openSettings', 'Open Settings'),
            labelTranslation: { key: 'actions.openSettings' },
          },
    };
  }

  if (notification.action?.id === 'open_settings') {
    notification = {
      ...notification,
      action: {
        ...notification.action,
        settingsTarget: {
          section: 'provider',
          domain: context.domain,
          ...(context.providerId ? { providerId: context.providerId } : {}),
          ...(context.domain === 'stt' && context.serviceId
            ? { serviceId: context.serviceId }
            : {}),
        },
      },
    };
  }

  return { ...result, notification };
};

/**
 * Maps auth-domain failures to notification payloads.
 */
export const mapAuthErrorToNotification = (
  error: AuthDomainError
): NotificationInput | null =>
  mapErrorToNotification({
    source: 'auth',
    error,
  }).notification;

/**
 * Maps AI-layer errors to notification payloads.
 */
export const mapAiErrorToNotification = (
  /** 中文：Provider/公共执行层传来的错误对象；不会原样拼进能力级配置提示。 */
  error: unknown,
  /** 中文：请求使用的安全能力路由摘要；缺省时保留历史通用映射。 */
  capabilityContext?: NotificationCapabilityContext
): NotificationInput | null =>
  mapErrorToNotification({
    source: 'ai',
    error,
    capabilityContext,
  }).notification;

/**
 * Unified mapping entry for auth/ai/replay notification conversion.
 */
export const mapErrorToNotification = (input: {
  /** 中文：错误映射所属的现有错误来源，和能力域语义相互独立。 */
  source: NotificationErrorSource;
  /** 中文：底层错误对象，只读取稳定 code/reason 等字段。 */
  error: unknown;
  /** 中文：本次请求冻结的安全能力摘要，不得包含凭据内容或凭据档案 ID。 */
  capabilityContext?: NotificationCapabilityContext;
  /** 中文：用于记录未知错误映射诊断的可选日志接口。 */
  logger?: Logger;
}): NotificationMappingResult => {
  const parsed = parseErrorLike(input.error);
  const trace = createFallbackTrace(input.source, parsed);
  const finish = (
    result: NotificationMappingResult
  ): NotificationMappingResult =>
    finalizeMapping(result, input.capabilityContext, parsed);

  if (input.source === 'auth') {
    const authResult = mapAuthDomainNotification({
      error: input.error,
      trace,
    });
    if (authResult) {
      return finish(authResult);
    }
  }

  if (!parsed || typeof parsed.code !== 'string') {
    const fallback = createFallbackUnknownNotification(input.source);
    input.logger?.warn('notification.mapping.fallback', {
      ...trace,
      fallbackState: 'fatal_unknown',
    });
    return finish({
      notification: { ...fallback, message: fallback.message },
      productState: 'fatal_unknown',
      trace,
    });
  }

  const sttResult = mapSttNotification({
    source: input.source,
    parsed,
    trace,
  });
  if (sttResult) {
    return finish(sttResult);
  }

  const sharedResult = mapSharedNotification({
    parsed,
    trace,
  });
  if (sharedResult) {
    return finish(sharedResult);
  }

  const fallback = createFallbackUnknownNotification(input.source);
  const message =
    !input.capabilityContext &&
    typeof parsed.message === 'string' &&
    parsed.message
      ? parsed.message
      : fallback.message;
  input.logger?.warn('notification.mapping.fallback', {
    ...trace,
    fallbackState: 'fatal_unknown',
  });
  return finish({
    notification: { ...fallback, message },
    productState: 'fatal_unknown',
    trace,
  });
};
