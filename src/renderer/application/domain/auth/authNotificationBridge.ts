// Bridge helper that emits auth error notifications through NotificationCenter.
import type { AuthDomainError } from 'shared/auth/types';
import type { Logger } from 'lib/logger/Logger';
import type { NotificationCenter } from
  'renderer/application/domain/notification/core/NotificationCenter';
import { mapErrorToNotification } from
  'renderer/application/domain/notification/mappings/shared/notificationMappings';

/**
 * Emits mapped auth error notifications through the shared center.
 */
export const emitAuthNotification = (
  notificationCenter: NotificationCenter | undefined,
  error: AuthDomainError,
  logger?: Logger
): void => {
  const notification = mapErrorToNotification({
    source: 'auth',
    error,
    logger,
  }).notification;
  if (!notification) {
    return;
  }
  notificationCenter?.notify(notification);
};
