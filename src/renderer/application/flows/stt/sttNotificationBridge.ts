// Bridge helper that emits STT error notifications through NotificationCenter.
import type { Logger } from 'lib/logger/Logger';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { mapErrorToNotification } from 'renderer/application/domain/notification/mappings/shared/notificationMappings';
import type { NotificationCapabilityContext } from 'renderer/application/domain/notification/types/notificationTypes';

/**
 * Emits mapped STT error notifications through the shared center.
 */
export const emitSttNotification = (
  notificationCenter: Pick<NotificationCenter, 'notify'> | undefined,
  error: unknown,
  logger?: Logger,
  /** 中文：错误发生时的冻结 STT 路由；缺失时至少保留 STT 能力域。 */
  capabilityContext: NotificationCapabilityContext = { domain: 'stt' }
): void => {
  const notification = mapErrorToNotification({
    source: 'stt',
    error,
    logger,
    capabilityContext,
  }).notification;
  if (!notification) {
    return;
  }
  notificationCenter?.notify(notification);
};
