// Shared IPC contract for persisted AI settlement outbox items.
export const AI_SETTLEMENT_OUTBOX_IPC_CHANNELS = {
  get: 'ai-settlement-outbox:get',
  set: 'ai-settlement-outbox:set',
  clear: 'ai-settlement-outbox:clear',
} as const;

export type PersistedProviderRequestIdSource =
  | 'provider_native'
  | 'client_generated'
  | 'missing';

export type PersistedUsageSource =
  | 'client_observed_provider_response'
  | 'provider_response'
  | 'client_telemetry'
  | 'estimated'
  | 'zero';

export type PersistedAiSettlementOutboxItemV1 = {
  version: 1;
  attempts: number;
  status: 'pending' | 'reconcile_pending';
  firstQueuedAt: number;
  lastAttemptAt?: number;
  nextAttemptAt?: number;
  lastErrorCode?: string;
  lastErrorReason?: string;
  deadLetterReason?: string;
  baseUrl: string;
  timeoutMs: number;
  usageIntentId: string;
  provider: string;
  mode: string;
  providerRequestId?: string;
  usage?: {
    unit?: string;
    quantity?: number;
  };
  finishReason: 'success' | 'failed' | 'timeout' | 'cancelled';
  cancelReason?: string;
  clientTraceId: string;
  evidenceLevel: 'strong' | 'weak' | 'none';
  providerRequestIdSource?: PersistedProviderRequestIdSource;
  usageSource?: PersistedUsageSource;
  persistedAt: number;
};

export type PersistedAiSettlementOutboxItemV2 = {
  version: 2;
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
  provider: string;
  mode: string;
  providerRequestId?: string;
  usage?: {
    unit?: string;
    quantity?: number;
  };
  finishReason: 'success' | 'failed' | 'timeout' | 'cancelled';
  cancelReason?: string;
  clientTraceId: string;
  evidenceLevel: 'strong' | 'weak' | 'none';
  providerRequestIdSource?: PersistedProviderRequestIdSource;
  usageSource?: PersistedUsageSource;
  persistedAt: number;
};

export type PersistedAiSettlementOutboxItem =
  | PersistedAiSettlementOutboxItemV1
  | PersistedAiSettlementOutboxItemV2;
