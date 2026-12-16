// OCR 专属提示保留能力上下文与本地化引用，供运行时和截图入口复用。
import { translateI18nText } from 'i18n/proxyText';
import type { NotificationInput } from '../../types/notificationTypes';
import { createNotificationFromProductState } from './notificationProductStates';

/** 中文：截图成功后的识别失败，避免落入与 OCR 无关的未知错误文案。 */
export const OCR_RECOGNITION_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_model',
    code: 'retryable',
    reason: 'ocr_recognition_failed',
    message: translateI18nText(
      'notification',
      'ocr.recognitionFailed',
      'OCR 识别失败，请重试。'
    ),
    ttlMs: 5_000,
    dedupeSuffix: 'ocr:recognition_failed',
  }),
  level: 'warning',
  messageTranslation: { key: 'ocr.recognitionFailed' },
  capabilityContext: {
    domain: 'ocr',
    normalizedReason: 'ocr_recognition_failed',
  },
};

/** 中文：缺少 OCR 执行入口时，引导到 OCR 设置而非在输入框报错。 */
export const OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'provider_not_configured',
    reason: 'ocr_provider_not_configured',
    message: translateI18nText(
      'notification',
      'ocr.providerNotConfigured',
      '当前没有可用的 OCR 服务。请先在设置中选择服务；本地 OCR 需要先下载并部署。'
    ),
    dedupeSuffix: 'ocr:provider_not_configured',
    action: {
      id: 'open_settings',
      label: translateI18nText(
        'notification',
        'actions.openSettings',
        '打开设置'
      ),
      labelTranslation: { key: 'actions.openSettings' },
      settingsTarget: { section: 'provider', domain: 'ocr' },
    },
  }),
  messageTranslation: { key: 'ocr.providerNotConfigured' },
  capabilityContext: {
    domain: 'ocr',
    normalizedReason: 'provider_not_configured',
  },
};
