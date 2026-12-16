// Response parsing helpers for preload auth bridge requests.
import type {
  AuthProfileSnapshot,
  AuthRecentLedgerItem,
} from 'shared/auth/types';

export type AuthLoginResponse = {
  user?: {
    id?: unknown;
  };
  accessToken?: unknown;
  refreshToken?: unknown;
  sessionId?: unknown;
};

export type AuthRefreshResponse = {
  accessToken?: unknown;
  refreshToken?: unknown;
  sessionId?: unknown;
};

export type AuthLogoutResponse = {
  ok?: unknown;
};

export type AuthProfileResponse = {
  userId?: unknown;
  email?: unknown;
  planId?: unknown;
  /** 中文：服务端历史付费资格标记；旧服务端不返回时保留未知。 */
  hasEverPaid?: unknown;
  isBanned?: unknown;
  bannedAt?: unknown;
  banReason?: unknown;
  balance?: unknown;
  trialAllowance?: unknown;
  recentLedger?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const asNonEmptyString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

const normalizeRecentLedger = (value: unknown): AuthRecentLedgerItem[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  const ledger: AuthRecentLedgerItem[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const id = asNonEmptyString(item.id);
    const reason = asNonEmptyString(item.reason);
    const createdAt = asNonEmptyString(item.createdAt);
    const delta = typeof item.delta === 'number' ? item.delta : null;
    if (!id || !reason || !createdAt || delta === null) {
      continue;
    }
    ledger.push({
      id,
      delta,
      reason,
      createdAt,
      usageIntentId: asNonEmptyString(item.usageIntentId),
      traceId: asNonEmptyString(item.traceId),
    });
  }
  return ledger;
};

/**
 * Parses `/auth/login/password` success payload.
 */
export const parseLoginResponse = (
  payload: AuthLoginResponse | null
): {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  userId: string | null;
} | null => {
  const accessToken = asNonEmptyString(payload?.accessToken);
  const refreshToken = asNonEmptyString(payload?.refreshToken);
  const sessionId = asNonEmptyString(payload?.sessionId);
  const userId = asNonEmptyString(payload?.user?.id);
  if (!accessToken || !refreshToken || !sessionId) {
    return null;
  }
  return {
    accessToken,
    refreshToken,
    sessionId,
    userId,
  };
};

/**
 * Parses `/auth/token` success payload.
 */
export const parseRefreshResponse = (
  payload: AuthRefreshResponse | null
): {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
} | null => {
  const accessToken = asNonEmptyString(payload?.accessToken);
  const refreshToken = asNonEmptyString(payload?.refreshToken);
  const sessionId = asNonEmptyString(payload?.sessionId);
  if (!accessToken || !refreshToken || !sessionId) {
    return null;
  }
  return {
    accessToken,
    refreshToken,
    sessionId,
  };
};

/**
 * Parses `/me/profile` success payload.
 */
export const parseProfileResponse = (
  payload: AuthProfileResponse | null
): AuthProfileSnapshot | null => {
  const userId = asNonEmptyString(payload?.userId);
  const email = asNonEmptyString(payload?.email);
  const planId = asNonEmptyString(payload?.planId);
  if (!userId || !email || !planId) {
    return null;
  }
  const trial = isRecord(payload?.trialAllowance)
    ? payload.trialAllowance
    : null;
  const issuedAt = asNonEmptyString(trial?.issuedAt);
  const expiresAt = asNonEmptyString(trial?.expiresAt);
  const remainingPoints = trial?.remainingPoints;
  const status = trial?.status;
  return {
    userId,
    email,
    planId,
    isBanned: Boolean(payload?.isBanned),
    /** 中文：兼容尚未部署历史付费字段的旧服务端；缺省表示未知而非未付费。 */
    hasEverPaid:
      typeof payload?.hasEverPaid === 'boolean'
        ? payload.hasEverPaid
        : undefined,
    bannedAt: asNonEmptyString(payload?.bannedAt),
    banReason: asNonEmptyString(payload?.banReason),
    balance: typeof payload?.balance === 'number' ? payload.balance : 0,
    trialAllowance:
      issuedAt &&
      expiresAt &&
      Number.isFinite(Date.parse(issuedAt)) &&
      Number.isFinite(Date.parse(expiresAt)) &&
      typeof remainingPoints === 'number' &&
      Number.isInteger(remainingPoints) &&
      remainingPoints >= 0 &&
      (status === 'active' || status === 'expired')
        ? { issuedAt, expiresAt, remainingPoints, status }
        : null,
    recentLedger: normalizeRecentLedger(payload?.recentLedger),
  };
};
