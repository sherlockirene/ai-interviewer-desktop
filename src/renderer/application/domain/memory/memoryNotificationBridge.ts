// Bridge helper that emits memory write notifications through NotificationCenter.

import i18next from 'i18next';
import type { NotificationCenter } from
  '../notification/core/NotificationCenter';
import type { NotificationInput } from
  '../notification/types/notificationTypes';

type MemoryWriteNotificationInput = {
  operation: string;
  reason: string;
  kind: 'skipped' | 'failed';
};

const t = (key: string, defaultValue: string): string =>
  i18next.t(key, { ns: 'notification', defaultValue }) || defaultValue;

const MEMORY_WRITE_SKIPPED_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'memory_write_skipped',
  message: t('memory.writeSkipped', '本次内容未写入长期记忆。'),
  ttlMs: 4_000,
};

const MEMORY_WRITE_FAILED_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'memory_write_failed',
  message: t('memory.writeFailed', '长期记忆写入失败，本次内容未被保存。'),
  ttlMs: 4_000,
};

/**
 * Emits low-frequency memory write notifications for user-visible degradations.
 */
export const emitMemoryWriteNotification = (
  notificationCenter: Pick<NotificationCenter, 'notify'> | undefined,
  input: MemoryWriteNotificationInput
): void => {
  const base =
    input.kind === 'skipped'
      ? MEMORY_WRITE_SKIPPED_NOTIFICATION
      : MEMORY_WRITE_FAILED_NOTIFICATION;

  notificationCenter?.notify({
    ...base,
    reason: input.reason,
    dedupeKey: `memory:${input.kind}:${input.operation}:${input.reason}`,
  });
};
