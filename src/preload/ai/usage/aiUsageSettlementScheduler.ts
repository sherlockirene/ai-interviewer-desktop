// Scheduler for replaying deferred usage settle reports.
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { preloadLogger } from '../../logger';
import { tryUsageSettleReportOnce } from './aiUsageSettleClient';
import {
  createRetriedUsageSettlement,
  drainUsageSettlementQueue,
  ensureUsageSettlementOutboxReady,
  finalizeUsageSettlementDrain,
  getUsageSettlementRetryableCount,
  markUsageSettlementReconcilePending,
  requeueUsageSettlement,
} from './aiUsageSettlementOutbox';

const MAX_USAGE_SETTLEMENT_RETRY_ATTEMPTS = 3;
const MAX_USAGE_SETTLEMENT_OUTBOX_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

export const flushPendingSettleReports = async (input: {
  authStore?: AuthSessionStore;
  controlPlaneClient?: ControlPlaneRequestExecutor;
  timeoutMs: number;
}): Promise<void> => {
  await ensureUsageSettlementOutboxReady();
  const retryableCount = getUsageSettlementRetryableCount({
    authStore: input.authStore,
  });
  if (retryableCount === 0) {
    const totalRetryableCount = getUsageSettlementRetryableCount();
    if (totalRetryableCount > 0) {
      preloadLogger.info('[ai] usage settle replay skipped (owner mismatch)', {
        retryableCount,
        totalRetryableCount,
      });
    }
    return;
  }
  preloadLogger.info('[ai] usage settle replay flush started', {
    retryableCount,
  });
  const queued = drainUsageSettlementQueue({
    authStore: input.authStore,
  });
  if (queued.length === 0) {
    await finalizeUsageSettlementDrain();
    return;
  }
  for (const item of queued) {
    if (Date.now() - item.firstQueuedAt >= MAX_USAGE_SETTLEMENT_OUTBOX_AGE_MS) {
      markUsageSettlementReconcilePending(item, 'max_age_exceeded');
      preloadLogger.warn('[ai] usage settle moved to reconcile_pending', {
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
    const result = await tryUsageSettleReportOnce(nextInput).catch(error => ({
      ok: false,
      error: {
        code: 'retryable' as const,
        reason: 'settle_report_pending',
        message: error instanceof Error ? error.message : String(error),
      },
    }));
    if (result.ok) {
      preloadLogger.info('[ai] usage settle replay succeeded', {
        usageIntentId: item.payload.usageIntentId,
        clientTraceId: item.payload.clientTraceId,
        previousStatus: item.status,
        attempts: item.attempts,
      });
      continue;
    }
    const retryItem = createRetriedUsageSettlement(
      item,
      nextInput,
      result.error
    );
    if (result.error?.code !== 'retryable') {
      markUsageSettlementReconcilePending(
        retryItem,
        result.error?.reason ?? 'non_retryable_error'
      );
      preloadLogger.warn('[ai] usage settle moved to reconcile_pending', {
        usageIntentId: retryItem.payload.usageIntentId,
        clientTraceId: retryItem.payload.clientTraceId,
        attempts: retryItem.attempts,
        errorCode: result.error?.code,
        errorReason: result.error?.reason,
      });
      continue;
    }
    if (retryItem.attempts >= MAX_USAGE_SETTLEMENT_RETRY_ATTEMPTS) {
      markUsageSettlementReconcilePending(
        retryItem,
        result.error?.reason ?? 'retry_limit_reached'
      );
      if (item.status !== 'reconcile_pending') {
        preloadLogger.warn('[ai] usage settle moved to reconcile_pending', {
          usageIntentId: retryItem.payload.usageIntentId,
          clientTraceId: retryItem.payload.clientTraceId,
          attempts: retryItem.attempts,
          errorCode: result.error?.code,
          errorReason: result.error?.reason,
        });
      }
      continue;
    }
    requeueUsageSettlement(retryItem);
    preloadLogger.info('[ai] usage settle replay deferred', {
      usageIntentId: retryItem.payload.usageIntentId,
      clientTraceId: retryItem.payload.clientTraceId,
      attempts: retryItem.attempts,
      errorCode: result.error?.code,
      errorReason: result.error?.reason,
    });
  }
  await finalizeUsageSettlementDrain();
};
