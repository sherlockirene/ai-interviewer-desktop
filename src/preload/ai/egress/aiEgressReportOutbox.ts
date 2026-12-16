// In-memory outbox for deferred egress outcome reports.
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type {
  PersistedAiEgressReportOutboxItem,
  PersistedAiEgressReportUsage,
} from 'shared/ai/egressReportOutbox';
import type { AppError } from 'shared/appError';
import { preloadLogger } from '../../logger';
import type { EgressReportInput } from './aiEgressReport';
import type { AiEgressReportStore } from './aiEgressReportStore';

export type EgressReportQueueItem = {
  ownerUserId: string | null;
  payload: EgressReportInput;
  attempts: number;
  status: 'pending' | 'reconcile_pending';
  firstQueuedAt: number;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  lastErrorCode?: string;
  lastErrorReason?: string;
  deadLetterReason?: string;
};

type EgressReportStatusSnapshot = {
  pendingCount: number;
  reconcilePendingCount: number;
  dueCount: number;
  nextAttemptAt?: number;
};

type EgressReportStatusListener = (
  snapshot: EgressReportStatusSnapshot
) => void;

const pendingQueue: EgressReportQueueItem[] = [];
const listeners = new Set<EgressReportStatusListener>();
let persistenceStore: AiEgressReportStore | null = null;
let hydrateInFlight: Promise<void> | null = null;
let persistInFlight: Promise<void> = Promise.resolve();
let drainPersistencePending = false;
let lastPersistenceError: Error | null = null;

const resolveOwnerUserId = (authStore?: AuthSessionStore): string | null => {
  const userId = authStore?.getSnapshot().userId;
  return typeof userId === 'string' && userId.trim() ? userId : null;
};

const matchesOwner = (
  item: EgressReportQueueItem,
  ownerUserId: string | null
): boolean => item.ownerUserId === ownerUserId;

const emitStatusSnapshot = (): void => {
  const snapshot = getEgressReportStatusSnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
};

/** 中文：创建一条尚未进入队列的 Egress 报告记录，供重试和人工对账共用。 */
export const createQueuedEgressReport = (
  /** 中文：包含票据、请求摘要和 Provider 终态的完整报告参数。 */
  payload: EgressReportInput
): EgressReportQueueItem => ({
  ownerUserId: resolveOwnerUserId(payload.authStore),
  payload,
  attempts: 0,
  status: 'pending',
  firstQueuedAt: Date.now(),
});

export const enqueueEgressReport = (
  /** 中文：需要持久化并由后台重试的 Egress 报告参数。 */
  payload: EgressReportInput
): void => {
  pendingQueue.push(createQueuedEgressReport(payload));
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  emitStatusSnapshot();
};

export const drainEgressReportQueue = (input?: {
  authStore?: AuthSessionStore;
}): EgressReportQueueItem[] => {
  const ownerUserId = resolveOwnerUserId(input?.authStore);
  const now = Date.now();
  const queuedItems: EgressReportQueueItem[] = [];
  for (let index = pendingQueue.length - 1; index >= 0; index -= 1) {
    const item = pendingQueue[index];
    if (item.status !== 'pending') {
      continue;
    }
    if (typeof item.nextAttemptAt === 'number' && item.nextAttemptAt > now) {
      continue;
    }
    if (input && !matchesOwner(item, ownerUserId)) {
      continue;
    }
    queuedItems.unshift(item);
    pendingQueue.splice(index, 1);
  }
  if (queuedItems.length > 0) {
    drainPersistencePending = true;
    emitStatusSnapshot();
  }
  return queuedItems;
};

const HYDRATE_TIMEOUT_MS = 10_000;

export const ensureEgressReportOutboxReady = async (): Promise<void> => {
  const wait = hydrateInFlight
    ? hydrateInFlight.then(() => persistInFlight)
    : persistInFlight;
  const result = await Promise.race([
    wait.then(() => 'ok' as const),
    new Promise<'timeout'>(resolve =>
      setTimeout(() => resolve('timeout'), HYDRATE_TIMEOUT_MS)
    ),
  ]);
  if (result === 'timeout') {
    preloadLogger.warn(
      '[ai] egress report outbox hydration/persistence 超时，跳过本轮 flush'
    );
    throw new Error('egress report outbox readiness timeout');
  }
  if (lastPersistenceError) {
    throw lastPersistenceError;
  }
};

export const finalizeEgressReportDrain = async (): Promise<void> => {
  if (!drainPersistencePending) {
    await persistInFlight;
    return;
  }
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  await persistInFlight;
};

export const requeueEgressReport = (item: EgressReportQueueItem): void => {
  pendingQueue.push(item);
  drainPersistencePending = false;
  schedulePersistQueueSnapshot();
  emitStatusSnapshot();
};

export const markEgressReportReconcilePending = (
  item: EgressReportQueueItem,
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

export const createRetriedEgressReport = (
  item: EgressReportQueueItem,
  payload: EgressReportInput,
  error?: AppError
): EgressReportQueueItem => ({
  ...item,
  ownerUserId: resolveOwnerUserId(payload.authStore) ?? item.ownerUserId,
  payload,
  attempts: item.attempts + 1,
  lastAttemptAt: Date.now(),
  nextAttemptAt: computeNextAttemptAt(item.attempts + 1),
  lastErrorCode: error?.code,
  lastErrorReason: error?.reason,
});

const computeNextAttemptAt = (attempts: number): number => {
  const baseDelayMs = 1_000 * 2 ** Math.max(0, attempts - 1);
  const jitterMs = Math.floor(Math.random() * 250);
  return Date.now() + Math.min(baseDelayMs + jitterMs, 60_000);
};

const getFilteredEgressReportItems = (input?: {
  authStore?: AuthSessionStore;
}): EgressReportQueueItem[] => {
  if (!input) {
    return pendingQueue;
  }
  const ownerUserId = resolveOwnerUserId(input.authStore);
  return pendingQueue.filter(item => matchesOwner(item, ownerUserId));
};

export const getEgressReportQueueSize = (input?: {
  authStore?: AuthSessionStore;
}): number =>
  getFilteredEgressReportItems(input).filter(item => item.status === 'pending')
    .length;

export const getEgressReportReconcilePendingCount = (input?: {
  authStore?: AuthSessionStore;
}): number =>
  getFilteredEgressReportItems(input).filter(
    item => item.status === 'reconcile_pending'
  ).length;

export const getEgressReportStatusSnapshot = (input?: {
  authStore?: AuthSessionStore;
}): EgressReportStatusSnapshot => {
  const now = Date.now();
  let dueCount = 0;
  let nextAttemptAt: number | undefined;
  for (const item of getFilteredEgressReportItems(input)) {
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
    pendingCount: getEgressReportQueueSize(input),
    reconcilePendingCount: getEgressReportReconcilePendingCount(input),
    dueCount,
    ...(typeof nextAttemptAt === 'number' ? { nextAttemptAt } : {}),
  };
};

export const subscribeEgressReportStatus = (
  listener: EgressReportStatusListener
): (() => void) => {
  listeners.add(listener);
  listener(getEgressReportStatusSnapshot());
  return () => {
    listeners.delete(listener);
  };
};

const toPersistedItem = (
  item: EgressReportQueueItem
): PersistedAiEgressReportOutboxItem => ({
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
  egressTicket: item.payload.egressTicket,
  providerType: item.payload.providerType,
  providerId: item.payload.providerId,
  operation: item.payload.operation,
  requestDigest: item.payload.requestDigest,
  providerRequestId: item.payload.providerRequestId,
  finishReason: item.payload.finishReason,
  cancelReason: item.payload.cancelReason,
  clientTraceId: item.payload.clientTraceId,
  evidenceLevel: item.payload.evidenceLevel,
  providerRequestIdSource: item.payload.providerRequestIdSource,
  usageSource: item.payload.usageSource,
  usage: item.payload.usage ? toPersistedUsage(item.payload.usage) : undefined,
  persistedAt: Date.now(),
});

const toPersistedUsage = (usage: {
  unit?: string;
  quantity?: number;
  inputQuantity?: number;
  outputQuantity?: number;
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
}): PersistedAiEgressReportUsage => ({
  unit: usage.unit as PersistedAiEgressReportUsage['unit'],
  quantity: usage.quantity,
  inputQuantity: usage.inputQuantity,
  outputQuantity: usage.outputQuantity,
  textInputTokens: usage.textInputTokens,
  imageInputTokens: usage.imageInputTokens,
  audioInputTokens: usage.audioInputTokens,
  videoInputTokens: usage.videoInputTokens,
  cachedInputTokens: usage.cachedInputTokens,
});

const fromPersistedItem = (
  item: PersistedAiEgressReportOutboxItem
): EgressReportQueueItem => ({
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
    egressTicket: item.egressTicket,
    providerType: item.providerType,
    providerId: item.providerId,
    operation: item.operation,
    requestDigest: item.requestDigest,
    providerRequestId: item.providerRequestId,
    finishReason: item.finishReason,
    cancelReason: item.cancelReason,
    clientTraceId: item.clientTraceId,
    evidenceLevel: item.evidenceLevel,
    providerRequestIdSource: item.providerRequestIdSource,
    usageSource: item.usageSource,
    usage: item.version === 2 ? item.usage : undefined,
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
      preloadLogger.error('[ai] egress report outbox persist failed', {
        pendingCount: getEgressReportQueueSize(),
        reconcilePendingCount: getEgressReportReconcilePendingCount(),
        errorMessage: lastPersistenceError.message,
      });
    });
};

const schedulePersistQueueSnapshot = (): void => {
  persistInFlight = persistInFlight
    .catch(() => undefined)
    .then(() => persistQueueSnapshot());
};

export const initializeEgressReportOutbox = async (
  store: AiEgressReportStore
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
    pendingQueue.push(...persisted.map(fromPersistedItem));
    emitStatusSnapshot();
  })().finally(() => {
    hydrateInFlight = null;
  });
  return hydrateInFlight;
};

export const waitForEgressReportPersistence = async (): Promise<void> => {
  await persistInFlight;
};
