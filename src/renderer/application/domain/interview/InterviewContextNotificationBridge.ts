// Notification helpers for interview-context user-visible failures.

import i18next from 'i18next';
import type { NotificationCenter } from
  'renderer/application/domain/notification/core/NotificationCenter';

const t = (key: string, defaultValue: string): string =>
  i18next.t(key, { ns: 'notification', defaultValue }) || defaultValue;

/**
 * Emits a persistence failure notification for interview-context saves.
 */
export const emitInterviewContextPersistenceNotification = (
  notificationCenter: Pick<NotificationCenter, 'notify'> | undefined
): void => {
  notificationCenter?.notify({
    level: 'warning',
    code: 'interview_context_persist_failed',
    message: t('interviewContext.persistFailed', '面试上下文保存失败，请重试。'),
    ttlMs: 4_000,
    dedupeKey: 'interview-context:persist-failed',
  });
};
