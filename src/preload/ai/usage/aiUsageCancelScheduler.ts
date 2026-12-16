// Scheduler for replaying deferred usage cancel reports.
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { preloadLogger } from '../../logger';
import { tryUsageCancelOnce } from './aiUsageCancel';
import {
  createRetriedUsageCancel,
  drainUsageCancelQueue,
  ensureUsageCancelOutboxReady,
  finalizeUsageCancelDrain,
  getUsageCancelRetryableCount,
  markUsageCancelReconcilePending,
  requeueUsageCancel,
} from './aiUsageCancelOutbox';

const MAX_USAGE_CANCEL_RETRY_ATTEMPTS = 3;
const MAX_USAGE_CANCEL_OUTBOX_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

/**
 * Replays pending cancel reports for the current authenticated owner.
 */
export const flushPendingCancelReports = async (input: {
  authStore?: AuthSessionStore;
  controlPlaneClient?: ControlPlaneRequestExecutor;
  timeoutMs: number;
}): Promise<void> => {
  await ensureUsageCancelOutboxReady();
  const retryableCount = getUsageCancelRetryableCount({
    authStore: input.authStore,
  });
  if (retryableCount === 0) {
    return;
  }
  preloadLogger.info('[ai] usage cancel replay flush started', {
    retryableCount,
  });
  const queued = drainUsageCancelQueue({ authStore: input.authStore });
  if (queued.length === 0) {
    await finalizeUsageCancelDrain();
    return;
  }
  for (const item of queued) {
    if (Date.now() - item.firstQueuedAt >= MAX_USAGE_CANCEL_OUTBOX_AGE_MS) {
      markUsageCancelReconcilePending(item, 'max_age_exceeded');
      preloadLogger.warn('[ai] usage cancel moved to reconcile_pending', {
        usageIntentId: item.payload.usageIntentId,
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
    const result = await tryUsageCancelOnce(nextInput).catch(error => ({
      ok: false,
      error: {
        code: 'retryable' as const,
        reason: 'usage_cancel_pending',
        message: error instanceof Error ? error.message : String(error),
      },
    }));
    if (result.ok) {
      preloadLogger.info('[ai] usage cancel replay succeeded', {
        usageIntentId: item.payload.usageIntentId,
        attempts: item.attempts,
      });
      continue;
    }
    const retryItem = createRetriedUsageCancel(item, nextInput, result.error);
    if (result.error?.code !== 'retryable') {
      markUsageCancelReconcilePending(
        retryItem,
        result.error?.reason ?? 'non_retryable_error'
      );
      preloadLogger.warn('[ai] usage cancel moved to reconcile_pending', {
        usageIntentId: retryItem.payload.usageIntentId,
        attempts: retryItem.attempts,
        errorCode: result.error?.code,
        errorReason: result.error?.reason,
      });
      continue;
    }
    if (retryItem.attempts >= MAX_USAGE_CANCEL_RETRY_ATTEMPTS) {
      markUsageCancelReconcilePending(
        retryItem,
        result.error?.reason ?? 'retry_limit_reached'
      );
      preloadLogger.warn('[ai] usage cancel moved to reconcile_pending', {
        usageIntentId: retryItem.payload.usageIntentId,
        attempts: retryItem.attempts,
        errorCode: result.error?.code,
        errorReason: result.error?.reason,
      });
      continue;
    }
    requeueUsageCancel(retryItem);
    preloadLogger.info('[ai] usage cancel replay deferred', {
      usageIntentId: retryItem.payload.usageIntentId,
      attempts: retryItem.attempts,
      errorCode: result.error?.code,
      errorReason: result.error?.reason,
    });
  }
  await finalizeUsageCancelDrain();
};
