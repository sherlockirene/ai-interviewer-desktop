import { beforeEach, describe, expect, it } from 'vitest';

import {
  clearAiSettlementNotificationPolicy,
  resolveAiSettlementNotificationDecision,
  resetAiSettlementNotificationPolicyForStories,
} from '../bootstrap/aiSettlementNotificationPolicy';

describe('aiSettlementNotificationPolicy', () => {
  beforeEach(() => {
    resetAiSettlementNotificationPolicyForStories();
  });

  it('emits a pending decision when reconcile pending exists', () => {
    expect(
      resolveAiSettlementNotificationDecision({
        pendingCount: 0,
        reconcilePendingCount: 2,
      })
    ).toEqual({
      reconcilePendingCount: 2,
      shouldNotifyPending: true,
      shouldNotifyRecovered: false,
      shouldDismissPending: false,
    });
  });

  it('emits a recovered decision when reconcile pending clears', () => {
    resolveAiSettlementNotificationDecision({
      pendingCount: 0,
      reconcilePendingCount: 1,
    });

    expect(
      resolveAiSettlementNotificationDecision(
        {
          pendingCount: 0,
          reconcilePendingCount: 0,
        },
        1_000
      )
    ).toEqual({
      reconcilePendingCount: 0,
      shouldNotifyPending: false,
      shouldNotifyRecovered: true,
      shouldDismissPending: true,
    });
  });

  it('suppresses repeated recovered decisions within cooldown', () => {
    resolveAiSettlementNotificationDecision({
      pendingCount: 0,
      reconcilePendingCount: 1,
    });
    resolveAiSettlementNotificationDecision(
      {
        pendingCount: 0,
        reconcilePendingCount: 0,
      },
      1_000
    );
    resolveAiSettlementNotificationDecision({
      pendingCount: 0,
      reconcilePendingCount: 1,
    });

    expect(
      resolveAiSettlementNotificationDecision(
        {
          pendingCount: 0,
          reconcilePendingCount: 0,
        },
        5_000
      )
    ).toEqual({
      reconcilePendingCount: 0,
      shouldNotifyPending: false,
      shouldNotifyRecovered: false,
      shouldDismissPending: true,
    });
  });

  it('resets state when cleared', () => {
    resolveAiSettlementNotificationDecision({
      pendingCount: 0,
      reconcilePendingCount: 1,
    });

    clearAiSettlementNotificationPolicy();

    expect(
      resolveAiSettlementNotificationDecision({
        pendingCount: 0,
        reconcilePendingCount: 0,
      })
    ).toEqual({
      reconcilePendingCount: 0,
      shouldNotifyPending: false,
      shouldNotifyRecovered: false,
      shouldDismissPending: true,
    });
  });
});
