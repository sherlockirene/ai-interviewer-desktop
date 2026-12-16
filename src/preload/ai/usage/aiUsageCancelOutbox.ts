// In-memory outbox for deferred usage cancel reports.
/**
 * File Size and Split Recommendation
 * This file is in the split evaluation zone because it owns queue state,
 * persistence mapping, owner filtering, and retry timing helpers. Keep it
 * together for this focused cancel outbox patch so the public entry remains
 * `aiUsageCancelOutbox.ts`. If it grows again, split into
 * `aiUsageCancelOutboxStore.ts` for persistence/hydration,
 * `aiUsageCancelOutboxQueue.ts` for queue mutations, and keep this file as
 * the single public barrel.
 */
import type { AppError } from 'shared/appError';
import type { PersistedAiCancelOutboxItem } from 'shared/ai/cancelOutbox';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { UsageCancelInput } from './aiUsageCancel';
import type { AiUsageCancelStore } from './aiUsageCancelStore';
import { preloadLogger } from '../../logger';

type UsageCancelQueueItem = {
  ownerUserId: string | null;
  payload: UsageCancelInput;
  attempts: number;
  status: 'pending' | 'reconcile_pending';
  firstQueuedAt: number;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  lastErrorCode?: string;
  lastErrorReason?: string;
  deadLetterReason?: string;
};

type UsageCancelStatusSnapshot = {
  pendingCount: number;
  reconcilePendingCount: number;
  dueCount: number;
  nextAttemptAt?: number;
};

type UsageCancelStatusListener = (snapshot: UsageCancelStatusSnapshot) => void;

const pendingQueue: UsageCancelQueueItem[] = [];
const listeners = new Set<UsageCancelStatusListener>();
let persistenceStore: AiUsageCancelStore | null = null;
let hydrateInFlight: Promise<void> | null = null;
let persistInFlight: Promise<void> = Promise.resolve();
let drainPersistencePending = false;
let lastPersistenceError: Error | null = null;

const resolveUsageCancelOwnerUserId = (
  authStore?: AuthSessionStore
): string | null => {
  const userId = authStore?.getSnapshot().userId;
  return typeof userId === 'string' && userId.trim().length > 0 ? userId : null;
};

const matchesUsageCancelOwner = (
  item: UsageCancelQueueItem,
  ownerUserId: string | null
): boolean => item.ownerUserId === ownerUserId;

const toPersistedItem = (
  item: UsageCancelQueueItem
): PersistedAiCancelOutboxItem => ({
  version: 1,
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
  persistedAt: Date.now(),
});

const fromPersistedItem = (
  item: PersistedAiCancelOutboxItem
): UsageCancelQueueItem => ({
  ownerUserId: item.ownerUserId,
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
  },
});

const emitStatusSnapshot = (): void => {
  const snapshot = getUsageCancelStatusSnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
};

const persistQueueSnapshot = (): Promise<void> => {
  if (!persistenceStore) {
    return Promise.resolve();
  }
  const items = pendingQueue.map(toPersistedItem);
  return (items.length === 0 ? persistenceStore.clear() : persistenceStore.set(items))
    .then(() => {
      lastPersistenceError = null;
    })
    .catch(error => {
      lastPersistenceError =
        error instanceof Error ? error : new Error(String(error));
      preloadLogger.error('[ai] usage cancel outbox persist failed', {
        pendingCount: getUsageCancelQueueSize(),
        reconcilePendingCount: getUsageCancelReconcilePendingCount(),
        errorMessage: lastPersistenceError.message,
      });
    });
};

const schedulePersistQueueSnapshot = (): void => {
  persistInFlight = persistInFlight
    .catch(() => undefined)
    .then(() => persistQueueSnapshot());
};

export const initializeUsageCancelOutbox = async (
  store: AiUsageCancelStore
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
    preloadLogger.info('[ai] usage cancel outbox restored', {
      restoredCount: persisted.length,
      pendingCount: getUsageCancelQueueSize(),
      reconcilePendingCount: getUsageCancelReconcilePendingCount(),
    });
    emitStatusSnapshot();
  })().finally(() => {
    hydrateInFlight = null;
  });
  return hydrateInFlight;
};

export const ensureUsageCancelOutboxReady = async (): Promise<void> => {
  if (hydrateInFlight) {
    await hydrateInFlight;
  }
  await persistInFlight;
  if (lastPersistenceError) {
    throw lastPersistenceError;
  }
};

export const createQueuedUsageCancel = (
  payload: UsageCancelInput
): UsageCancelQueueItem => ({
  ownerUserId: resolveUsageCancelOwnerUserId(payload.authStore),
  payload,
  attempts: 0,
  status: 'pending',
  firstQueuedAt: Date.now(),
});

export const requeueUsageCancel = (item: UsageCancelQueueItem): void => {
  pendingQueue.push(item);
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  emitStatusSnapshot();
};

export const drainUsageCancelQueue = (input?: {
  authStore?: AuthSessionStore;
}): UsageCancelQueueItem[] => {
  if (pendingQueue.length === 0) {
    return [];
  }
  const ownerUserId = resolveUsageCancelOwnerUserId(input?.authStore);
  const now = Date.now();
  const queuedItems: UsageCancelQueueItem[] = [];
  for (let index = pendingQueue.length - 1; index >= 0; index -= 1) {
    const item = pendingQueue[index];
    if (item.status !== 'pending') {
      continue;
    }
    if (typeof item.nextAttemptAt === 'number' && item.nextAttemptAt > now) {
      continue;
    }
    if (input && !matchesUsageCancelOwner(item, ownerUserId)) {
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

export const finalizeUsageCancelDrain = async (): Promise<void> => {
  if (!drainPersistencePending) {
    await persistInFlight;
    return;
  }
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  await persistInFlight;
};

export const markUsageCancelReconcilePending = (
  item: UsageCancelQueueItem,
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

export const waitForUsageCancelPersistence = async (): Promise<void> => {
  await persistInFlight;
};

const getFilteredUsageCancelItems = (input?: {
  authStore?: AuthSessionStore;
}): UsageCancelQueueItem[] => {
  if (!input) {
    return pendingQueue;
  }
  const ownerUserId = resolveUsageCancelOwnerUserId(input.authStore);
  return pendingQueue.filter(item => matchesUsageCancelOwner(item, ownerUserId));
};

export const getUsageCancelQueueSize = (input?: {
  authStore?: AuthSessionStore;
}): number =>
  getFilteredUsageCancelItems(input).filter(item => item.status === 'pending')
    .length;

export const getUsageCancelReconcilePendingCount = (input?: {
  authStore?: AuthSessionStore;
}): number =>
  getFilteredUsageCancelItems(input).filter(
    item => item.status === 'reconcile_pending'
  ).length;

export const getUsageCancelRetryableCount = (input?: {
  authStore?: AuthSessionStore;
}): number => getUsageCancelQueueSize(input);

export const getUsageCancelStatusSnapshot = (input?: {
  authStore?: AuthSessionStore;
}): UsageCancelStatusSnapshot => {
  const now = Date.now();
  let dueCount = 0;
  let nextAttemptAt: number | undefined;
  for (const item of getFilteredUsageCancelItems(input)) {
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
    pendingCount: getUsageCancelQueueSize(input),
    reconcilePendingCount: getUsageCancelReconcilePendingCount(input),
    dueCount,
    ...(typeof nextAttemptAt === 'number' ? { nextAttemptAt } : {}),
  };
};

export const subscribeUsageCancelStatus = (
  listener: UsageCancelStatusListener
): (() => void) => {
  listeners.add(listener);
  listener(getUsageCancelStatusSnapshot());
  return () => {
    listeners.delete(listener);
  };
};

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

export const createRetriedUsageCancel = (
  item: UsageCancelQueueItem,
  payload: UsageCancelInput,
  error?: AppError
): UsageCancelQueueItem => ({
  ...item,
  ownerUserId:
    resolveUsageCancelOwnerUserId(payload.authStore) ?? item.ownerUserId,
  payload,
  attempts: item.attempts + 1,
  lastAttemptAt: Date.now(),
  nextAttemptAt: computeNextAttemptAt(item.attempts + 1, error),
  lastErrorCode: error?.code,
  lastErrorReason: error?.reason,
});
