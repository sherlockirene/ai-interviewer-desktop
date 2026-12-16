// Notification bridge helpers for STT flow orchestration.

import type { Logger } from 'lib/logger/Logger';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import type { NotificationCapabilityContext } from 'renderer/application/domain/notification/types/notificationTypes';
import { emitSttNotification } from './sttNotificationBridge';

export const emitSttFlowNotification = (
  notificationCenter: Pick<NotificationCenter, 'notify'> | undefined,
  error: unknown,
  logger?: Logger,
  /** 中文：错误对应的冻结 STT 路由；仅用于用户指引和后续设置定位。 */
  capabilityContext: NotificationCapabilityContext = { domain: 'stt' }
) => {
  emitSttNotification(notificationCenter, error, logger, capabilityContext);
};
