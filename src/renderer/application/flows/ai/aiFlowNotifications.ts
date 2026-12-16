// Notification payload helpers for AI flow.
import i18next from 'i18next';
import type { NotificationInput } from '../../domain/notification/types/notificationTypes';

export const AI_USAGE_RESERVED_NOTIFICATION: NotificationInput = {
  level: 'info',
  code: 'usage_reserved',
  message: i18next.t('aiNotifications.usageReserved', {
    ns: 'interview',
    defaultValue: 'Quota reserved, generating answer.',
  }),
  ttlMs: 2_500,
  dedupeKey: 'ai:usage_reserved',
};

export const AI_USAGE_SETTLED_NOTIFICATION: NotificationInput = {
  level: 'success',
  code: 'usage_settled',
  message: i18next.t('aiNotifications.usageSettled', {
    ns: 'interview',
    defaultValue: 'Request settled successfully.',
  }),
  ttlMs: 2_500,
  dedupeKey: 'ai:usage_settled',
};

export const AI_USAGE_PENDING_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'usage_settle_pending',
  message: i18next.t('aiNotifications.usageSettlePending', {
    ns: 'interview',
    defaultValue: 'Settlement unconfirmed. System will retry reporting later.',
  }),
  ttlMs: 5_000,
  dedupeKey: 'ai:usage_settle_pending',
};

export const AI_USAGE_RECONCILE_PENDING_NOTIFICATION = (
  count: number
): NotificationInput => ({
  level: 'warning',
  code: 'usage_reconcile_pending',
  reason: 'usage_reconcile_pending',
  message: i18next.t(
    count > 1
      ? 'aiNotifications.usageReconcilePending_other'
      : 'aiNotifications.usageReconcilePending_one',
    {
      ns: 'interview',
      defaultValue:
        count > 1
          ? '{{count}} billing results pending reconciliation. Manual review may be required.'
          : '1 billing result pending reconciliation. Manual review may be required.',
      count,
    }
  ),
  ttlMs: 6_000,
  dedupeKey: 'ai:usage_reconcile_pending',
});

export const AI_USAGE_RECONCILE_RECOVERED_NOTIFICATION: NotificationInput = {
  level: 'success',
  code: 'usage_reconcile_recovered',
  reason: 'usage_reconcile_recovered',
  message: i18next.t('aiNotifications.usageReconcileRecovered', {
    ns: 'interview',
    defaultValue: 'Pending billing results reconciled successfully.',
  }),
  ttlMs: 3_500,
  dedupeKey: 'ai:usage_reconcile_recovered',
};

export const AI_EGRESS_REPORT_RECONCILE_PENDING_NOTIFICATION = (
  count: number
): NotificationInput => ({
  level: 'warning',
  code: 'egress_report_reconcile_pending',
  reason: 'egress_report_reconcile_pending',
  message: i18next.t(
    count > 1
      ? 'aiNotifications.egressReportReconcilePending_other'
      : 'aiNotifications.egressReportReconcilePending_one',
    {
      ns: 'interview',
      defaultValue:
        count > 1
          ? '{{count}} provider audit reports pending reconciliation. Manual review may be required.'
          : '1 provider audit report pending reconciliation. Manual review may be required.',
      count,
    }
  ),
  ttlMs: 6_000,
  dedupeKey: 'ai:egress_report_reconcile_pending',
});

export const AI_EGRESS_REPORT_RECONCILE_RECOVERED_NOTIFICATION: NotificationInput =
  {
    level: 'success',
    code: 'egress_report_reconcile_recovered',
    reason: 'egress_report_reconcile_recovered',
    message: i18next.t('aiNotifications.egressReportReconcileRecovered', {
      ns: 'interview',
      defaultValue: 'Pending provider audit reports reconciled successfully.',
    }),
    ttlMs: 3_500,
    dedupeKey: 'ai:egress_report_reconcile_recovered',
  };

export const AI_STREAM_FALLBACK_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'ai_stream_fallback',
  message: i18next.t('aiNotifications.streamFallback', {
    ns: 'interview',
    defaultValue:
      'Stream response unstable. Automatically switched to stable mode.',
  }),
  ttlMs: 4_000,
  dedupeKey: 'ai:stream_fallback',
};

export const AI_CANCEL_UNCONFIRMED_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'usage_cancel_unconfirmed',
  message: i18next.t('aiNotifications.usageCancelUnconfirmed', {
    ns: 'interview',
    defaultValue: 'Request cancelled. Billing result pending confirmation.',
  }),
  ttlMs: 5_000,
  dedupeKey: 'ai:usage_cancel_unconfirmed',
};

export const buildMemorySearchDegradedNotification = (
  reason: string
): NotificationInput => ({
  level: 'warning',
  code: 'memory_search_degraded',
  reason,
  message: i18next.t('aiNotifications.memorySearchDegraded', {
    ns: 'interview',
    defaultValue:
      'Long-term memory unavailable. This answer did not use long-term memory.',
  }),
  ttlMs: 4_000,
  dedupeKey: `ai:memory_search_degraded:${reason}`,
});
