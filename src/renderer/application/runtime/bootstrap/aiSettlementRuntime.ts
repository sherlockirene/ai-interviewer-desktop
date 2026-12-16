// Runtime bootstrap for one-shot AI settlement reconciliation notifications.
import {
  AI_EGRESS_REPORT_RECONCILE_RECOVERED_NOTIFICATION,
  AI_EGRESS_REPORT_RECONCILE_PENDING_NOTIFICATION,
  AI_USAGE_RECONCILE_RECOVERED_NOTIFICATION,
  AI_USAGE_RECONCILE_PENDING_NOTIFICATION,
} from 'renderer/application/flows/ai/aiFlowNotifications';
import type { AuthSessionService } from 'renderer/application/domain/auth/AuthSessionService';
import {
  clearAiSettlementNotificationPolicy,
  resolveAiSettlementNotificationDecision,
  resetAiSettlementNotificationPolicyForStories,
} from './aiSettlementNotificationPolicy';
import {
  clearAiEgressReportNotificationPolicy,
  resolveAiEgressReportNotificationDecision,
  resetAiEgressReportNotificationPolicyForStories,
} from './aiEgressReportNotificationPolicy';
import { getNotificationRuntime } from './notificationRuntime';
import { getWindowLogger } from '../factories/runtimeHelpers';

let checkInFlight: Promise<void> | null = null;
let stopMonitoring: (() => void) | null = null;
const RECONCILE_PENDING_DEDUPE_KEY = 'ai:usage_reconcile_pending';
const EGRESS_RECONCILE_PENDING_DEDUPE_KEY =
  'ai:egress_report_reconcile_pending';

export const checkAiSettlementRuntime = (): Promise<void> => {
  if (checkInFlight) {
    return checkInFlight;
  }
  checkInFlight = (async () => {
    const aiApi = typeof window === 'undefined' ? undefined : window.App?.ai;
    if (!aiApi?.getUsageSettlementState && !aiApi?.getEgressReportState) {
      return;
    }
    try {
      if (aiApi?.getUsageSettlementState) {
        const snapshot = await aiApi.getUsageSettlementState();
        const decision = resolveAiSettlementNotificationDecision(snapshot);
        if (decision.shouldNotifyPending) {
          getNotificationRuntime().center.notify(
            AI_USAGE_RECONCILE_PENDING_NOTIFICATION(
              decision.reconcilePendingCount
            )
          );
          getWindowLogger()?.warn('[ai-settlement-runtime] reconcile pending', {
            reconcilePendingCount: decision.reconcilePendingCount,
            pendingCount: snapshot.pendingCount,
          });
        } else if (decision.shouldNotifyRecovered) {
          getNotificationRuntime().center.notify(
            AI_USAGE_RECONCILE_RECOVERED_NOTIFICATION
          );
        }
        if (decision.shouldDismissPending) {
          getNotificationRuntime().center.dismissByDedupeKey(
            RECONCILE_PENDING_DEDUPE_KEY
          );
        }
      }
      if (aiApi?.getEgressReportState) {
        const snapshot = await aiApi.getEgressReportState();
        const decision = resolveAiEgressReportNotificationDecision(snapshot);
        if (decision.shouldNotifyPending) {
          getNotificationRuntime().center.notify(
            AI_EGRESS_REPORT_RECONCILE_PENDING_NOTIFICATION(
              decision.reconcilePendingCount
            )
          );
          getWindowLogger()?.warn('[ai-settlement-runtime] egress pending', {
            reconcilePendingCount: decision.reconcilePendingCount,
            pendingCount: snapshot.pendingCount,
          });
        } else if (decision.shouldNotifyRecovered) {
          getNotificationRuntime().center.notify(
            AI_EGRESS_REPORT_RECONCILE_RECOVERED_NOTIFICATION
          );
        }
        if (decision.shouldDismissPending) {
          getNotificationRuntime().center.dismissByDedupeKey(
            EGRESS_RECONCILE_PENDING_DEDUPE_KEY
          );
        }
      }
    } finally {
      checkInFlight = null;
    }
  })();
  return checkInFlight;
};

export const startAiSettlementRuntime = (
  authService: AuthSessionService
): (() => void) => {
  if (stopMonitoring) {
    return stopMonitoring;
  }
  const aiApi = typeof window === 'undefined' ? undefined : window.App?.ai;
  let lastStatus: string | null = null;
  void checkAiSettlementRuntime();
  const unsubscribeSettlement =
    aiApi?.onUsageSettlementStateChange?.(() => {
      void checkAiSettlementRuntime();
    }) ?? (() => undefined);
  const unsubscribeEgress =
    aiApi?.onEgressReportStateChange?.(() => {
      void checkAiSettlementRuntime();
    }) ?? (() => undefined);
  const unsubscribe = authService.subscribe(state => {
    const nextStatus = state.session.status;
    const enteredAuthenticated =
      nextStatus === 'authenticated' &&
      lastStatus !== 'authenticated';
    lastStatus = nextStatus;
    if (enteredAuthenticated) {
      void checkAiSettlementRuntime();
      return;
    }
    if (nextStatus !== 'authenticated') {
      clearAiSettlementNotificationPolicy();
      clearAiEgressReportNotificationPolicy();
      getNotificationRuntime().center.dismissByDedupeKey(
        RECONCILE_PENDING_DEDUPE_KEY
      );
      getNotificationRuntime().center.dismissByDedupeKey(
        EGRESS_RECONCILE_PENDING_DEDUPE_KEY
      );
    }
  });
  stopMonitoring = () => {
    unsubscribeSettlement();
    unsubscribeEgress();
    unsubscribe();
    if (stopMonitoring === cleanup) {
      stopMonitoring = null;
    }
  };
  const cleanup = stopMonitoring;
  return cleanup;
};

export const resetAiSettlementRuntimeForStories = (): void => {
  stopMonitoring?.();
  stopMonitoring = null;
  checkInFlight = null;
  resetAiSettlementNotificationPolicyForStories();
  resetAiEgressReportNotificationPolicyForStories();
};
