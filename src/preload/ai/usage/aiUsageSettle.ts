// Settle-report facade that preserves the existing preload API surface.
import type { AppError } from 'shared/appError';
import {
  type UsageEvidenceLevel,
  type UsageSettleReportInput,
  tryUsageSettleReportOnce,
} from './aiUsageSettleClient';
import {
  createQueuedUsageSettlement,
  markUsageSettlementReconcilePending,
  requeueUsageSettlement,
  waitForUsageSettlementPersistence,
} from './aiUsageSettlementOutbox';
import { flushPendingSettleReports as flushPendingSettleReportsInternal } from './aiUsageSettlementScheduler';

export type UsageSettleReportResult = {
  ok: boolean;
  deferred: boolean;
  error?: AppError;
};

export const flushPendingSettleReports = flushPendingSettleReportsInternal;

export const reportUsageSettle = async (
  input: UsageSettleReportInput
): Promise<UsageSettleReportResult> => {
  const result = await tryUsageSettleReportOnce(input);
  if (result.ok) {
    return { ok: true, deferred: false };
  }
  const retryable = result.error?.code === 'retryable';
  if (retryable) {
    requeueUsageSettlement(createQueuedUsageSettlement(input));
    await waitForUsageSettlementPersistence();
    return {
      ok: false,
      deferred: true,
      error: result.error,
    };
  }
  const reconcileItem = createQueuedUsageSettlement(input);
  markUsageSettlementReconcilePending(
    reconcileItem,
    result.error?.reason ?? 'non_retryable_error'
  );
  await waitForUsageSettlementPersistence();
  return {
    ok: false,
    deferred: false,
    error: result.error,
  };
};

export type { UsageEvidenceLevel, UsageSettleReportInput };
