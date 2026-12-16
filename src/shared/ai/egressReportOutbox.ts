// Shared IPC contract for persisted AI egress report outbox items.
export const AI_EGRESS_REPORT_OUTBOX_IPC_CHANNELS = {
  get: 'ai-egress-report-outbox:get',
  set: 'ai-egress-report-outbox:set',
  clear: 'ai-egress-report-outbox:clear',
} as const;

export type PersistedAiEgressReportUsage = {
  unit?: 'token' | 'second' | 'image' | 'char' | 'call' | 'points';
  quantity?: number;
  inputQuantity?: number;
  outputQuantity?: number;
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
};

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

export type PersistedAiEgressReportOutboxItemV1 = {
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
  egressTicket: string;
  providerType: string;
  providerId: string;
  operation: string;
  requestDigest: string;
  providerRequestId?: string;
  finishReason: 'success' | 'failed' | 'timeout' | 'cancelled';
  cancelReason?: string;
  clientTraceId: string;
  evidenceLevel: 'strong' | 'weak' | 'none';
  providerRequestIdSource?: PersistedProviderRequestIdSource;
  usageSource?: PersistedUsageSource;
  persistedAt: number;
};

export type PersistedAiEgressReportOutboxItemV2 =
  Omit<PersistedAiEgressReportOutboxItemV1, 'version'> & {
    version: 2;
    usage?: PersistedAiEgressReportUsage;
  };

export type PersistedAiEgressReportOutboxItem =
  | PersistedAiEgressReportOutboxItemV1
  | PersistedAiEgressReportOutboxItemV2;
