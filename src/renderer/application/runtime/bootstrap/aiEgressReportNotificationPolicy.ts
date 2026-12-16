// Notification state policy for egress report reconciliation alerts.
type AiEgressReportSnapshot = {
  pendingCount: number;
  reconcilePendingCount: number;
};

type AiEgressReportNotificationDecision = {
  reconcilePendingCount: number;
  shouldNotifyPending: boolean;
  shouldNotifyRecovered: boolean;
  shouldDismissPending: boolean;
};

const RECOVERED_NOTIFICATION_COOLDOWN_MS = 10_000;

let lastReconcilePendingCount: number | null = null;
let lastRecoveredNotificationAt: number | null = null;

export const resolveAiEgressReportNotificationDecision = (
  snapshot: AiEgressReportSnapshot,
  now?: number
): AiEgressReportNotificationDecision => {
  const hadPendingBefore =
    lastReconcilePendingCount !== null && lastReconcilePendingCount > 0;

  if (snapshot.reconcilePendingCount > 0) {
    lastReconcilePendingCount = snapshot.reconcilePendingCount;
    return {
      reconcilePendingCount: snapshot.reconcilePendingCount,
      shouldNotifyPending: true,
      shouldNotifyRecovered: false,
      shouldDismissPending: false,
    };
  }

  const resolvedNow = now ?? Date.now();
  const inCooldown =
    lastRecoveredNotificationAt !== null &&
    resolvedNow - lastRecoveredNotificationAt <
      RECOVERED_NOTIFICATION_COOLDOWN_MS;
  const shouldNotifyRecovered = hadPendingBefore && !inCooldown;

  if (shouldNotifyRecovered) {
    lastRecoveredNotificationAt = resolvedNow;
  }
  lastReconcilePendingCount = 0;

  return {
    reconcilePendingCount: snapshot.reconcilePendingCount,
    shouldNotifyPending: false,
    shouldNotifyRecovered,
    shouldDismissPending: true,
  };
};

export const clearAiEgressReportNotificationPolicy = (): void => {
  lastReconcilePendingCount = null;
  lastRecoveredNotificationAt = null;
};

export const resetAiEgressReportNotificationPolicyForStories = (): void => {
  clearAiEgressReportNotificationPolicy();
};
