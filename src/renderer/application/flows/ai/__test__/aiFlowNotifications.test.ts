// Tests for AI flow notification payload semantics.
import { describe, expect, it } from 'vitest';

import {
  AI_EGRESS_REPORT_RECONCILE_PENDING_NOTIFICATION,
  AI_USAGE_RECONCILE_PENDING_NOTIFICATION,
} from '../aiFlowNotifications';

describe('aiFlowNotifications', () => {
  it('does not promise automatic retry for usage reconciliation items', () => {
    const notification = AI_USAGE_RECONCILE_PENDING_NOTIFICATION(2);

    expect(notification.code).toBe('usage_reconcile_pending');
    expect(notification.message).not.toContain('自动重试');
    expect(notification.message).not.toContain('auto-retry');
  });

  it('does not promise automatic retry for egress report reconciliation items', () => {
    const notification = AI_EGRESS_REPORT_RECONCILE_PENDING_NOTIFICATION(1);

    expect(notification.code).toBe('egress_report_reconcile_pending');
    expect(notification.message).not.toContain('自动重试');
    expect(notification.message).not.toContain('auto-retry');
  });
});
