// Shared IPC contract for persisted AI usage cancel outbox items.
export const AI_CANCEL_OUTBOX_IPC_CHANNELS = {
  get: 'ai-cancel-outbox:get',
  set: 'ai-cancel-outbox:set',
  clear: 'ai-cancel-outbox:clear',
} as const;

export type PersistedAiCancelOutboxItem = {
  version: 1;
  attempts: number;
  status: 'pending' | 'reconcile_pending';
  firstQueuedAt: number;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  lastErrorCode?: string;
  lastErrorReason?: string;
  deadLetterReason?: string;
  ownerUserId: string | null;
  baseUrl: string;
  timeoutMs: number;
  usageIntentId: string;
  persistedAt: number;
};
