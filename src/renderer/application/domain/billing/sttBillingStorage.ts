export type SttBillingSummary = {
  totalAttempts: number;
  successfulCommits: number;
  totalSeconds: number;
};

const STORAGE_PREFIX = 'stt-billing';

// Module-level session tracking to avoid circular imports with runtime.
// Set by React layer (useMainScreenContainerState) when session changes.
// null = no active session (live interview mode, pending billing until AI request).
let currentSessionId: string | null = null;

/**
 * 未选中 session 时的临时计费计数器。
 * 发送 AI 请求时合并到正式 session 中。
 */
let pendingBilling: SttBillingSummary | null = null;

export function setCurrentSessionId(sessionId: string | null): void {
  // 从有 session 切换到无 session 时，先 flush pending 再清空
  if (sessionId === null && currentSessionId !== null) {
    if (pendingBilling && pendingBilling.totalAttempts > 0) {
      // 将 pending 合并到上一个 session 并持久化
      const current = loadBillingSummary(currentSessionId) ?? {
        totalAttempts: 0,
        successfulCommits: 0,
        totalSeconds: 0,
      };
      current.totalAttempts += pendingBilling.totalAttempts;
      current.successfulCommits += pendingBilling.successfulCommits;
      current.totalSeconds += pendingBilling.totalSeconds;
      localStorage.setItem(storageKey(currentSessionId), JSON.stringify(current));
    }
    pendingBilling = null;
  }
  currentSessionId = sessionId;
}

/**
 * 获取当前 session ID。
 * - 已选中 session（回放模式）：返回 session ID
 * - 未选中 session（实时模式）：返回 null，billing 写入方应记录到 pending
 */
export function getCurrentSessionId(): string | null {
  return currentSessionId;
}

function storageKey(sessionId: string): string {
  return `${STORAGE_PREFIX}:${sessionId}`;
}


export function incrementAttempt(sessionId: string): void {
  const current = loadBillingSummary(sessionId) ?? {
    totalAttempts: 0,
    successfulCommits: 0,
    totalSeconds: 0,
  };
  current.totalAttempts += 1;
  localStorage.setItem(storageKey(sessionId), JSON.stringify(current));
}

/**
 * STT commit 时的 attempt 计数。
 * - 有 session ID：直接写入 localStorage
 * - 无 session ID（实时模式）：记录到 pending，等待 AI 请求时 flush
 */
export function incrementAttemptOrPending(sessionId: string | null): void {
  if (sessionId) {
    incrementAttempt(sessionId);
  } else {
    pendingBilling ??= { totalAttempts: 0, successfulCommits: 0, totalSeconds: 0 };
    pendingBilling.totalAttempts += 1;
  }
}

export function incrementSuccess(sessionId: string, durationSec: number): void {
  const current = loadBillingSummary(sessionId) ?? {
    totalAttempts: 0,
    successfulCommits: 0,
    totalSeconds: 0,
  };
  current.successfulCommits += 1;
  current.totalSeconds += durationSec;
  localStorage.setItem(storageKey(sessionId), JSON.stringify(current));
}

/**
 * STT commit 成功时的 success 计数。
 * - 有 session ID：直接写入 localStorage
 * - 无 session ID（实时模式）：记录到 pending，等待 AI 请求时 flush
 */
export function incrementSuccessOrPending(sessionId: string | null, durationSec: number): void {
  if (sessionId) {
    incrementSuccess(sessionId, durationSec);
  } else {
    pendingBilling ??= { totalAttempts: 0, successfulCommits: 0, totalSeconds: 0 };
    pendingBilling.successfulCommits += 1;
    pendingBilling.totalSeconds += durationSec;
  }
}

/**
 * 获取 pending 计费数据（未选中 session 时的临时计数）。
 */
export function getPendingBilling(): SttBillingSummary | null {
  return pendingBilling;
}

/**
 * 将 pending 计费数据合并到指定 session，并写入 localStorage。
 * 在 session 创建后调用（无论是通过 replay 系统还是 handleAiRequest）。
 */
export function flushPendingBilling(sessionId: string): void {
  if (!pendingBilling) return;

  const current = loadBillingSummary(sessionId) ?? {
    totalAttempts: 0,
    successfulCommits: 0,
    totalSeconds: 0,
  };
  current.totalAttempts += pendingBilling.totalAttempts;
  current.successfulCommits += pendingBilling.successfulCommits;
  current.totalSeconds += pendingBilling.totalSeconds;
  localStorage.setItem(storageKey(sessionId), JSON.stringify(current));
  pendingBilling = null;
}

export function loadBillingSummary(sessionId: string): SttBillingSummary | null {
  const raw = localStorage.getItem(storageKey(sessionId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SttBillingSummary;
  } catch {
    return null;
  }
}

export function resetBillingSummary(sessionId: string): void {
  localStorage.removeItem(storageKey(sessionId));
}
