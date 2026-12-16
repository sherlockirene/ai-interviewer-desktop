// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  setCurrentSessionId,
  getCurrentSessionId,
  incrementAttempt,
  incrementSuccess,
  incrementAttemptOrPending,
  incrementSuccessOrPending,
  flushPendingBilling,
  getPendingBilling,
  loadBillingSummary,
  resetBillingSummary,
} from '../sttBillingStorage';

describe('sttBillingStorage', () => {
  beforeEach(() => {
    localStorage.clear();
    // Reset module-level session state
    setCurrentSessionId(null);
  });

  afterEach(() => {
    localStorage.clear();
    setCurrentSessionId(null);
  });

  describe('basic CRUD', () => {
    it('returns null for unknown session', () => {
      const summary = loadBillingSummary('unknown-session');
      expect(summary).toBeNull();
    });

    it('increments attempt and persists', () => {
      incrementAttempt('session-1');
      const summary = loadBillingSummary('session-1');
      expect(summary).toEqual({
        totalAttempts: 1,
        successfulCommits: 0,
        totalSeconds: 0,
      });
    });

    it('increments success with duration', () => {
      incrementSuccess('session-1', 5);
      const summary = loadBillingSummary('session-1');
      expect(summary).toEqual({
        totalAttempts: 0,
        successfulCommits: 1,
        totalSeconds: 5,
      });
    });

    it('deletes billing summary from localStorage on reset', () => {
      incrementAttempt('session-1');
      incrementSuccess('session-1', 5);
      resetBillingSummary('session-1');
      const summary = loadBillingSummary('session-1');
      expect(summary).toBeNull();
    });
  });

  describe('session isolation', () => {
    it('session A billing data is NOT returned when reading session B', () => {
      // Write billing for session A
      incrementAttempt('session-A');
      incrementSuccess('session-A', 10);

      // Read session B — should NOT get session A's data
      const summaryB = loadBillingSummary('session-B');
      expect(summaryB).toBeNull();
    });

    it('setCurrentSessionId syncs the session ID for getCurrentSessionId', () => {
      setCurrentSessionId('session-X');
      expect(getCurrentSessionId()).toBe('session-X');
    });

    it('getCurrentSessionId returns null when currentSessionId is null (no lazy generation)', () => {
      setCurrentSessionId(null);
      const id = getCurrentSessionId();
      expect(id).toBeNull();
    });

    it('getCurrentSessionId returns null on fresh module state', () => {
      // Simulate module fresh state (null by default)
      setCurrentSessionId(null);
      const id = getCurrentSessionId();
      expect(id).toBeNull();
    });

    it('flushPendingBilling merges pending data to session', () => {
      // No session active — record to pending
      incrementAttemptOrPending(null);
      incrementSuccessOrPending(null, 5);
      incrementAttemptOrPending(null);

      // Now session is created
      flushPendingBilling('session-new');

      const summary = loadBillingSummary('session-new');
      expect(summary).toEqual({
        totalAttempts: 2,
        successfulCommits: 1,
        totalSeconds: 5,
      });
    });

    it('flushPendingBilling accumulates on existing session data', () => {
      // Session already has data
      incrementAttempt('session-1');
      incrementSuccess('session-1', 10);

      // No session active — record to pending
      incrementAttemptOrPending(null);
      incrementSuccessOrPending(null, 3);

      // Flush to session
      flushPendingBilling('session-1');

      const summary = loadBillingSummary('session-1');
      expect(summary).toEqual({
        totalAttempts: 2,
        successfulCommits: 2,
        totalSeconds: 13,
      });
    });

    it('setCurrentSessionId(null) clears pending billing when switching from active session', () => {
      setCurrentSessionId('session-1');
      incrementAttemptOrPending('session-1');

      // Switch to no session
      setCurrentSessionId(null);

      const pending = getPendingBilling();
      expect(pending).toBeNull();
    });

    it('after switching session via setCurrentSessionId, getCurrentSessionId returns new ID', () => {
      // Session A active
      setCurrentSessionId('session-A');
      incrementAttempt('session-A');

      // Switch to session B
      setCurrentSessionId('session-B');

      // getCurrentSessionId should return session-B, NOT session-A
      expect(getCurrentSessionId()).toBe('session-B');

      // Billing for session-A is untouched
      const summaryA = loadBillingSummary('session-A');
      expect(summaryA?.totalAttempts).toBe(1);

      // Billing for session-B is still empty
      const summaryB = loadBillingSummary('session-B');
      expect(summaryB).toBeNull();
    });

    it('billing writes after session switch go to the new session only', () => {
      setCurrentSessionId('session-A');
      incrementAttempt('session-A');
      incrementSuccess('session-A', 5);

      // Switch to session B
      setCurrentSessionId('session-B');

      // Writes after switch go to session B
      incrementAttempt('session-B');
      incrementSuccess('session-B', 3);

      // Session A: 1 attempt, 1 success
      const summaryA = loadBillingSummary('session-A');
      expect(summaryA).toEqual({
        totalAttempts: 1,
        successfulCommits: 1,
        totalSeconds: 5,
      });

      // Session B: 1 attempt, 1 success (NOT accumulated from A)
      const summaryB = loadBillingSummary('session-B');
      expect(summaryB).toEqual({
        totalAttempts: 1,
        successfulCommits: 1,
        totalSeconds: 3,
      });
    });

    it('full live-to-session flow: pending -> session creation -> flush -> localStorage', () => {
      // Simulate live interview mode: no session active
      setCurrentSessionId(null);
      expect(getCurrentSessionId()).toBeNull();

      // STT commits accumulate to pending
      incrementAttemptOrPending(null);
      incrementSuccessOrPending(null, 7);
      incrementAttemptOrPending(null);
      incrementSuccessOrPending(null, 3);

      // Pending holds the data, nothing in localStorage yet
      const pending = getPendingBilling();
      expect(pending).toEqual({
        totalAttempts: 2,
        successfulCommits: 2,
        totalSeconds: 10,
      });
      expect(loadBillingSummary('any-session')).toBeNull();

      // User sends AI request → session created
      const newSessionId = 'interview_1234567890_abc123';
      setCurrentSessionId(newSessionId);
      flushPendingBilling(newSessionId);

      // Pending cleared, data merged to session
      expect(getPendingBilling()).toBeNull();
      const summary = loadBillingSummary(newSessionId);
      expect(summary).toEqual({
        totalAttempts: 2,
        successfulCommits: 2,
        totalSeconds: 10,
      });
    });

    it('flushPendingBilling is idempotent — second flush is no-op', () => {
      setCurrentSessionId(null);
      incrementAttemptOrPending(null);
      incrementSuccessOrPending(null, 5);

      flushPendingBilling('session-1');
      const first = loadBillingSummary('session-1');
      expect(first).toEqual({ totalAttempts: 1, successfulCommits: 1, totalSeconds: 5 });

      // Second flush with no pending data should not change anything
      flushPendingBilling('session-1');
      const second = loadBillingSummary('session-1');
      expect(second).toEqual({ totalAttempts: 1, successfulCommits: 1, totalSeconds: 5 });
    });

    it('getPendingBilling returns same type as loadBillingSummary', () => {
      setCurrentSessionId(null);
      incrementAttemptOrPending(null);
      incrementSuccessOrPending(null, 42);

      const pending = getPendingBilling();
      expect(pending).not.toBeNull();
      expect(pending).toHaveProperty('totalAttempts');
      expect(pending).toHaveProperty('successfulCommits');
      expect(pending).toHaveProperty('totalSeconds');
    });
  });
});
