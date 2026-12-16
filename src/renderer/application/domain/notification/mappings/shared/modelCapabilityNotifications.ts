// 中文：模型能力守门提示不绑定具体 Provider 或推荐其他厂商模型。
import { translateI18nText } from 'i18n/proxyText';
import type { NotificationInput } from '../../types/notificationTypes';
import { createNotificationFromProductState } from './notificationProductStates';

/** 中文：有附件时拒绝不兼容或未知模型，同时保留原稿和图片。 */
export const IMAGE_INPUT_UNAVAILABLE_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'capability_unavailable',
    reason: 'image_input_unavailable',
    message: translateI18nText(
      'notification',
      'ai.imageInputUnavailable',
      '当前选择或模式无法发送已有图片。请确认模型支持读图并选择直接发送图片，或移除附件；草稿和图片已保留。'
    ),
    dedupeSuffix: 'ai:image_input_unavailable',
  }),
  messageTranslation: { key: 'ai.imageInputUnavailable' },
  capabilityContext: {
    domain: 'ai',
    normalizedReason: 'image_input_unavailable',
  },
};
