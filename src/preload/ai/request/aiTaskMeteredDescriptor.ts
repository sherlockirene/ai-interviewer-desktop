import type { AiTokenTelemetry } from 'lib/ai/types';
import type { MeteredOperationDescriptor } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AuthAiReserveEstimate } from 'shared/auth/types';

import type { AiTaskExecutionRoute } from './aiTaskExecutionRoute';
import { supportsServerDualChannelPricing } from './aiServerPricingCapabilities';

const DEFAULT_ESTIMATED_RESERVE_AMOUNT = 512;
const DEFAULT_RESERVE_TTL_SECONDS = 300;

export const resolveFallbackReserveAmount = (
  _providerId: string,
  model: string,
  serverEstimate?: AuthAiReserveEstimate
): number => {
  const normalizedModel = model.trim().toLowerCase();
  const serverModelAmount = normalizedModel
    ? serverEstimate?.modelAmounts?.[normalizedModel]
    : undefined;
  if (
    typeof serverModelAmount === 'number' &&
    Number.isFinite(serverModelAmount) &&
    serverModelAmount > 0
  ) {
    return serverModelAmount;
  }
  if (
    typeof serverEstimate?.defaultAmount === 'number' &&
    Number.isFinite(serverEstimate.defaultAmount) &&
    serverEstimate.defaultAmount > 0
  ) {
    return serverEstimate.defaultAmount;
  }
  if (!normalizedModel) {
    return DEFAULT_ESTIMATED_RESERVE_AMOUNT;
  }
  if (
    normalizedModel.includes('max') ||
    normalizedModel.includes('opus') ||
    normalizedModel.includes('large')
  ) {
    return 2048;
  }
  if (
    normalizedModel.includes('plus') ||
    normalizedModel.includes('sonnet') ||
    normalizedModel.includes('medium')
  ) {
    return 1024;
  }
  if (
    normalizedModel.includes('flash') ||
    normalizedModel.includes('turbo') ||
    normalizedModel.includes('mini')
  ) {
    return 512;
  }
  return DEFAULT_ESTIMATED_RESERVE_AMOUNT;
};

export const createAiTaskMeteredDescriptor = (input: {
  selection: AiTaskExecutionRoute;
  requestModel: string;
  tokenTelemetry: AiTokenTelemetry;
  reserveAmount?: number;
  reserveExpiresInSeconds?: number;
}): MeteredOperationDescriptor => {
  const useDualChannelReserve =
    input.selection.source === 'server' &&
    supportsServerDualChannelPricing({
      providerId: input.selection.providerId,
      dualChannelPricingProviders:
        input.selection.serverDualChannelPricingProviders,
    }) &&
    input.reserveAmount === undefined;
  const effectiveReserveAmount = useDualChannelReserve
    ? undefined
    : (input.reserveAmount ??
      resolveFallbackReserveAmount(
        input.selection.runtimeProvider,
        input.requestModel,
        input.selection.serverReserveEstimates?.[
          input.selection.providerId
        ]
      ));

  return {
    domain: 'ai',
    providerType: 'LLM',
    providerId: input.selection.runtimeProvider,
    operation: 'generate_answer',
    model: input.requestModel,
    mode: 'direct',
    isServerManaged: input.selection.source === 'server',
    reserve: {
      reservedAmount: useDualChannelReserve
        ? undefined
        : effectiveReserveAmount,
      estimatedInputTokens: useDualChannelReserve
        ? input.tokenTelemetry.estimatedInputTokens
        : undefined,
      estimatedOutputTokens: useDualChannelReserve
        ? input.tokenTelemetry.estimatedOutputTokens
        : undefined,
      expiresInSeconds:
        input.reserveExpiresInSeconds ?? DEFAULT_RESERVE_TTL_SECONDS,
      idempotencyKeyPrefix: 'ai-reserve',
    },
    authorize: {
      requestDigest: 'pending',
    },
  };
};
