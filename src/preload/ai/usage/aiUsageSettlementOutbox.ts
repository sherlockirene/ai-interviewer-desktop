// In-memory outbox for deferred usage settle reports.
import type { PersistedAiSettlementOutboxItem } from 'shared/ai/settlementOutbox';
import type { AppError } from 'shared/appError';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { UsageSettleReportInput } from './aiUsageSettleClient';
import type { AiUsageSettlementStore } from './aiUsageSettlementStore';
import { preloadLogger } from '../../logger';

type UsageSettlementQueueItem = {
  ownerUserId: string | null;
  payload: UsageSettleReportInput;
  attempts: number;
  status: 'pending' | 'reconcile_pending';
  firstQueuedAt: number;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  lastErrorCode?: string;
  lastErrorReason?: string;
  deadLetterReason?: string;
};

type UsageSettlementStatusSnapshot = {
  pendingCount: number;
  reconcilePendingCount: number;
  dueCount: number;
  nextAttemptAt?: number;
};

type UsageSettlementStatusListener = (
  snapshot: UsageSettlementStatusSnapshot
) => void;

const pendingQueue: UsageSettlementQueueItem[] = [];
const listeners = new Set<UsageSettlementStatusListener>();
let persistenceStore: AiUsageSettlementStore | null = null;
let hydrateInFlight: Promise<void> | null = null;
let persistInFlight: Promise<void> = Promise.resolve();
let drainPersistencePending = false;
let lastPersistenceError: Error | null = null;

const toPersistedItem = (
  item: UsageSettlementQueueItem
): PersistedAiSettlementOutboxItem => ({
  version: 2,
  attempts: item.attempts,
  status: item.status,
  firstQueuedAt: item.firstQueuedAt,
  lastAttemptAt: item.lastAttemptAt,
  nextAttemptAt: item.nextAttemptAt,
  lastErrorCode: item.lastErrorCode,
  lastErrorReason: item.lastErrorReason,
  deadLetterReason: item.deadLetterReason,
  ownerUserId: item.ownerUserId,
  baseUrl: item.payload.baseUrl,
  timeoutMs: item.payload.timeoutMs,
  usageIntentId: item.payload.usageIntentId,
  provider: item.payload.provider,
  mode: item.payload.mode,
  providerRequestId: item.payload.providerRequestId,
  usage: item.payload.usage,
  finishReason: item.payload.finishReason,
  cancelReason: item.payload.cancelReason,
  clientTraceId: item.payload.clientTraceId,
  evidenceLevel: item.payload.evidenceLevel,
  providerRequestIdSource: item.payload.providerRequestIdSource,
  usageSource: item.payload.usageSource,
  persistedAt: Date.now(),
});

const fromPersistedItem = (
  item: PersistedAiSettlementOutboxItem
): UsageSettlementQueueItem => ({
  ownerUserId: item.version === 2 ? item.ownerUserId : null,
  attempts: item.attempts,
  status: item.status,
  firstQueuedAt: item.firstQueuedAt,
  lastAttemptAt: item.lastAttemptAt,
  nextAttemptAt: item.nextAttemptAt,
  lastErrorCode: item.lastErrorCode,
  lastErrorReason: item.lastErrorReason,
  deadLetterReason: item.deadLetterReason,
  payload: {
    baseUrl: item.baseUrl,
    timeoutMs: item.timeoutMs,
    usageIntentId: item.usageIntentId,
    provider: item.provider,
    mode: item.mode,
    providerRequestId: item.providerRequestId,
    usage: item.usage,
    finishReason: item.finishReason,
    cancelReason: item.cancelReason,
    clientTraceId: item.clientTraceId,
    evidenceLevel: item.evidenceLevel,
    providerRequestIdSource: item.providerRequestIdSource,
    usageSource: item.usageSource,
  },
});

const persistQueueSnapshot = (): Promise<void> => {
  if (!persistenceStore) {
    return Promise.resolve();
  }
  const items = pendingQueue.map(toPersistedItem);
  return (
    items.length === 0 ? persistenceStore.clear() : persistenceStore.set(items)
  )
    .then(() => {
      lastPersistenceError = null;
    })
    .catch(error => {
      lastPersistenceError =
        error instanceof Error ? error : new Error(String(error));
      preloadLogger.error('[ai] usage settlement outbox persist failed', {
        pendingCount: getUsageSettlementQueueSize(),
        reconcilePendingCount: getUsageSettlementReconcilePendingCount(),
        errorMessage: lastPersistenceError.message,
      });
    });
};

const schedulePersistQueueSnapshot = (): void => {
  persistInFlight = persistInFlight
    .catch(() => undefined)
    .then(() => persistQueueSnapshot());
};

const resolveUsageSettlementOwnerUserId = (
  authStore?: AuthSessionStore
): string | null => {
  const userId = authStore?.getSnapshot().userId;
  return typeof userId === 'string' && userId.trim().length > 0 ? userId : null;
};

const matchesUsageSettlementOwner = (
  item: UsageSettlementQueueItem,
  ownerUserId: string | null
): boolean => item.ownerUserId === ownerUserId;

const emitStatusSnapshot = (): void => {
  const snapshot = getUsageSettlementStatusSnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
};

export const initializeUsageSettlementOutbox = async (
  store: AiUsageSettlementStore
): Promise<void> => {
  persistenceStore = store;
  if (hydrateInFlight) {
    return hydrateInFlight;
  }
  hydrateInFlight = (async () => {
    if (pendingQueue.length > 0) {
      return;
    }
    const persisted = await store.get();
    if (persisted.length === 0) {
      return;
    }
    pendingQueue.push(...persisted.map(fromPersistedItem));
    const legacyOwnerNullCount = pendingQueue.filter(
      item => item.ownerUserId === null
    ).length;
    preloadLogger.info('[ai] usage settlement outbox restored', {
      restoredCount: persisted.length,
      retryableCount: pendingQueue.length,
      pendingCount: getUsageSettlementQueueSize(),
      reconcilePendingCount: getUsageSettlementReconcilePendingCount(),
      legacyOwnerNullCount,
    });
    emitStatusSnapshot();
  })().finally(() => {
    hydrateInFlight = null;
  });
  return hydrateInFlight;
};

export const ensureUsageSettlementOutboxReady = async (): Promise<void> => {
  if (!hydrateInFlight) {
    await persistInFlight;
    if (lastPersistenceError) {
      throw lastPersistenceError;
    }
    return;
  }
  await hydrateInFlight;
  await persistInFlight;
  if (lastPersistenceError) {
    throw lastPersistenceError;
  }
};

export const enqueueUsageSettlement = (item: UsageSettleReportInput): void => {
  pendingQueue.push({
    ownerUserId: resolveUsageSettlementOwnerUserId(item.authStore),
    payload: item,
    attempts: 0,
    status: 'pending',
    firstQueuedAt: Date.now(),
  });
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  emitStatusSnapshot();
};

export const drainUsageSettlementQueue = (input?: {
  authStore?: AuthSessionStore;
}): UsageSettlementQueueItem[] => {
  if (pendingQueue.length === 0) {
    return [];
  }
  const ownerUserId = resolveUsageSettlementOwnerUserId(input?.authStore);
  const now = Date.now();
  const queuedItems: UsageSettlementQueueItem[] = [];
  for (let index = pendingQueue.length - 1; index >= 0; index -= 1) {
    const item = pendingQueue[index];
    if (item.status !== 'pending') {
      continue;
    }
    if (typeof item.nextAttemptAt === 'number' && item.nextAttemptAt > now) {
      continue;
    }
    if (input && !matchesUsageSettlementOwner(item, ownerUserId)) {
      continue;
    }
    queuedItems.unshift(item);
    pendingQueue.splice(index, 1);
  }
  if (queuedItems.length === 0) {
    return [];
  }
  drainPersistencePending = true;
  emitStatusSnapshot();
  return queuedItems;
};

export const finalizeUsageSettlementDrain = async (): Promise<void> => {
  if (!drainPersistencePending) {
    await persistInFlight;
    return;
  }
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  await persistInFlight;
};

export const requeueUsageSettlement = (
  item: UsageSettlementQueueItem
): void => {
  pendingQueue.push(item);
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  emitStatusSnapshot();
};

export const markUsageSettlementReconcilePending = (
  item: UsageSettlementQueueItem,
  deadLetterReason?: string
): void => {
  pendingQueue.push({
    ...item,
    status: 'reconcile_pending',
    deadLetterReason: deadLetterReason ?? item.deadLetterReason,
  });
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  emitStatusSnapshot();
};

export const waitForUsageSettlementPersistence = async (): Promise<void> => {
  await persistInFlight;
};

const getFilteredUsageSettlementItems = (input?: {
  authStore?: AuthSessionStore;
}): UsageSettlementQueueItem[] => {
  if (!input) {
    return pendingQueue;
  }
  const ownerUserId = resolveUsageSettlementOwnerUserId(input.authStore);
  return pendingQueue.filter(item =>
    matchesUsageSettlementOwner(item, ownerUserId)
  );
};

export const getUsageSettlementQueueSize = (input?: {
  authStore?: AuthSessionStore;
}): number =>
  getFilteredUsageSettlementItems(input).filter(
    item => item.status === 'pending'
  ).length;

export const getUsageSettlementReconcilePendingCount = (input?: {
  authStore?: AuthSessionStore;
}): number =>
  getFilteredUsageSettlementItems(input).filter(
    item => item.status === 'reconcile_pending'
  ).length;

export const getUsageSettlementRetryableCount = (input?: {
  authStore?: AuthSessionStore;
}): number => getUsageSettlementQueueSize(input);

export const getUsageSettlementStatusSnapshot = (input?: {
  authStore?: AuthSessionStore;
}): UsageSettlementStatusSnapshot => {
  const now = Date.now();
  let dueCount = 0;
  let nextAttemptAt: number | undefined;
  for (const item of getFilteredUsageSettlementItems(input)) {
    if (item.status !== 'pending') {
      continue;
    }
    if (typeof item.nextAttemptAt !== 'number' || item.nextAttemptAt <= now) {
      dueCount += 1;
      continue;
    }
    nextAttemptAt =
      typeof nextAttemptAt === 'number'
        ? Math.min(nextAttemptAt, item.nextAttemptAt)
        : item.nextAttemptAt;
  }
  return {
    pendingCount: getUsageSettlementQueueSize(input),
    reconcilePendingCount: getUsageSettlementReconcilePendingCount(input),
    dueCount,
    ...(typeof nextAttemptAt === 'number' ? { nextAttemptAt } : {}),
  };
};

export const subscribeUsageSettlementStatus = (
  listener: UsageSettlementStatusListener
): (() => void) => {
  listeners.add(listener);
  listener(getUsageSettlementStatusSnapshot());
  return () => {
    listeners.delete(listener);
  };
};

export const createQueuedUsageSettlement = (
  payload: UsageSettleReportInput
): UsageSettlementQueueItem => ({
  ownerUserId: resolveUsageSettlementOwnerUserId(payload.authStore),
  payload,
  attempts: 0,
  status: 'pending',
  firstQueuedAt: Date.now(),
});

const computeNextAttemptAt = (attempts: number, error?: AppError): number => {
  if (typeof error?.retryAfterSeconds === 'number') {
    return Date.now() + Math.max(0, error.retryAfterSeconds) * 1_000;
  }
  if (typeof error?.retryAt === 'string') {
    const retryAtMs = Date.parse(error.retryAt);
    if (Number.isFinite(retryAtMs)) {
      return retryAtMs;
    }
  }
  const baseDelayMs = 1_000 * 2 ** Math.max(0, attempts - 1);
  const jitterMs = Math.floor(Math.random() * 250);
  return Date.now() + Math.min(baseDelayMs + jitterMs, 60_000);
};

export const createRetriedUsageSettlement = (
  item: UsageSettlementQueueItem,
  payload: UsageSettleReportInput,
  error?: AppError
): UsageSettlementQueueItem => ({
  ...item,
  ownerUserId:
    resolveUsageSettlementOwnerUserId(payload.authStore) ?? item.ownerUserId,
  payload,
  attempts: item.attempts + 1,
  lastAttemptAt: Date.now(),
  nextAttemptAt: computeNextAttemptAt(item.attempts + 1, error),
  lastErrorCode: error?.code,
  lastErrorReason: error?.reason,
});
