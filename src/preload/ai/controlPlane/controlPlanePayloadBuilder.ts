// Shared payload builders for reserve/report/settle control-plane requests.

export type ControlPlaneUsageMeasure = {
  unit?: string;
  quantity?: number;
  inputQuantity?: number;
  outputQuantity?: number;
  // NEW: Modal-specific token fields for multimodal billing
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
};

export type ProviderRequestIdSource =
  | 'provider_native'
  | 'client_generated'
  | 'missing';

export type UsageSource =
  | 'client_observed_provider_response'
  | 'provider_response'
  | 'client_telemetry'
  | 'estimated'
  | 'zero';

const buildControlPlaneUsagePayload = (
  usage: ControlPlaneUsageMeasure | undefined
): ControlPlaneUsageMeasure | undefined => {
  if (!usage) {
    return undefined;
  }
  return {
    unit: usage.unit,
    quantity: usage.quantity,
    inputQuantity: usage.inputQuantity,
    outputQuantity: usage.outputQuantity,
    textInputTokens: usage.textInputTokens,
    imageInputTokens: usage.imageInputTokens,
    audioInputTokens: usage.audioInputTokens,
    videoInputTokens: usage.videoInputTokens,
    cachedInputTokens: usage.cachedInputTokens,
  };
};

export type ControlPlaneOutcome = {
  finishReason: 'success' | 'failed' | 'timeout' | 'cancelled';
  failurePhase?: 'selection' | 'control_plane' | 'provider_call';
  cancelReason?: string;
  clientTraceId: string;
  evidenceLevel: 'strong' | 'weak' | 'none';
  providerRequestIdSource?: ProviderRequestIdSource;
  usageSource?: UsageSource;
};

export const buildReservePayload = (input: {
  providerType: string;
  providerId: string;
  operation: string;
  model?: string;
  reservedAmount?: number;
  usage?: ControlPlaneUsageMeasure;
  estimatedInputTokens?: number;
  estimatedImageInputTokens?: number;
  estimatedOutputTokens?: number;
  expiresInSeconds?: number;
}) => ({
  providerType: input.providerType,
  providerId: input.providerId,
  operation: input.operation,
  model: input.model,
  reservedAmount: input.reservedAmount,
  usageUnit: input.usage?.unit,
  usageQuantity: input.usage?.quantity,
  estimatedInputTokens: input.estimatedInputTokens,
  estimatedImageInputTokens: input.estimatedImageInputTokens,
  estimatedOutputTokens: input.estimatedOutputTokens,
  expiresInSeconds: input.expiresInSeconds,
});

export const buildEgressReportPayload = (input: {
  usageIntentId: string;
  egressTicket: string;
  providerType: string;
  providerId: string;
  operation: string;
  requestDigest: string;
  providerRequestId?: string;
  usage?: ControlPlaneUsageMeasure;
} & ControlPlaneOutcome) => ({
  usageIntentId: input.usageIntentId,
  egressTicket: input.egressTicket,
  providerType: input.providerType,
  providerId: input.providerId,
  operation: input.operation,
  requestDigest: input.requestDigest,
  providerRequestId: input.providerRequestId,
  providerRequestIdSource: input.providerRequestIdSource,
  finishReason: input.finishReason,
  failurePhase: input.failurePhase,
  cancelReason: input.cancelReason,
  clientTraceId: input.clientTraceId,
  evidenceLevel: input.evidenceLevel,
  usageSource: input.usageSource,
  usage: buildControlPlaneUsagePayload(input.usage),
});

export const buildUsageSettlePayload = (input: {
  usageIntentId: string;
  provider: string;
  mode: string;
  providerRequestId?: string;
  usage?: ControlPlaneUsageMeasure;
} & ControlPlaneOutcome) => {
  const result: Record<string, unknown> = {
    usageIntentId: input.usageIntentId,
    providerRequestId: input.providerRequestId,
    providerRequestIdSource: input.providerRequestIdSource,
    provider: input.provider,
    mode: input.mode,
    finishReason: input.finishReason,
    failurePhase: input.failurePhase,
    cancelReason: input.cancelReason,
    clientTraceId: input.clientTraceId,
    evidenceLevel: input.evidenceLevel,
    usageSource: input.usageSource,
  };
  return result;
};
