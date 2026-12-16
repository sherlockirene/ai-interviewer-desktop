// Scheduler for replaying deferred egress outcome reports.
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { preloadLogger } from '../../logger';
import { reportEgressOutcome } from './aiEgressReport';
import {
  createRetriedEgressReport,
  drainEgressReportQueue,
  ensureEgressReportOutboxReady,
  finalizeEgressReportDrain,
  markEgressReportReconcilePending,
  requeueEgressReport,
} from './aiEgressReportOutbox';

const MAX_EGRESS_REPORT_RETRY_ATTEMPTS = 3;
const MAX_EGRESS_REPORT_OUTBOX_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

export const flushPendingEgressReports = async (input: {
  authStore?: AuthSessionStore;
  controlPlaneClient?: ControlPlaneRequestExecutor;
  timeoutMs: number;
}): Promise<void> => {
  await ensureEgressReportOutboxReady();
  const queued = drainEgressReportQueue({
    authStore: input.authStore,
  });
  for (const item of queued) {
    if (Date.now() - item.firstQueuedAt >= MAX_EGRESS_REPORT_OUTBOX_AGE_MS) {
      markEgressReportReconcilePending(item, 'max_age_exceeded');
      preloadLogger.warn('[ai] egress report moved to reconcile_pending', {
        usageIntentId: item.payload.usageIntentId,
        clientTraceId: item.payload.clientTraceId,
        attempts: item.attempts,
        errorReason: 'max_age_exceeded',
      });
      continue;
    }
    const nextInput = {
      ...item.payload,
      authStore: input.authStore,
      controlPlaneClient: input.controlPlaneClient,
      timeoutMs: input.timeoutMs,
    };
    const result = await reportEgressOutcome(nextInput).catch(error => ({
      ok: false,
      error: {
        code: 'retryable' as const,
        reason: 'egress_report_failed',
        message: error instanceof Error ? error.message : String(error),
      },
    }));
    if (result.ok) {
      preloadLogger.info('[ai] egress report replay succeeded', {
        usageIntentId: item.payload.usageIntentId,
        clientTraceId: item.payload.clientTraceId,
        attempts: item.attempts,
      });
      continue;
    }
    const retryItem = createRetriedEgressReport(item, nextInput, result.error);
    if (result.error?.code !== 'retryable') {
      markEgressReportReconcilePending(
        retryItem,
        result.error?.reason ?? 'non_retryable_error'
      );
      preloadLogger.warn('[ai] egress report moved to reconcile_pending', {
        usageIntentId: retryItem.payload.usageIntentId,
        clientTraceId: retryItem.payload.clientTraceId,
        attempts: retryItem.attempts,
        errorCode: result.error?.code,
        errorReason: result.error?.reason,
      });
      continue;
    }
    if (retryItem.attempts >= MAX_EGRESS_REPORT_RETRY_ATTEMPTS) {
      markEgressReportReconcilePending(
        retryItem,
        result.error?.reason ?? 'retry_limit_reached'
      );
      preloadLogger.warn('[ai] egress report moved to reconcile_pending', {
        usageIntentId: retryItem.payload.usageIntentId,
        clientTraceId: retryItem.payload.clientTraceId,
        attempts: retryItem.attempts,
        errorCode: result.error?.code,
        errorReason: result.error?.reason,
      });
      continue;
    }
    requeueEgressReport(retryItem);
    preloadLogger.info('[ai] egress report replay deferred', {
      usageIntentId: retryItem.payload.usageIntentId,
      clientTraceId: retryItem.payload.clientTraceId,
      attempts: retryItem.attempts,
      errorCode: result.error?.code,
      errorReason: result.error?.reason,
    });
  }
  await finalizeEgressReportDrain();
};
