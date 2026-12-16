import type {
  ControlPlaneUsageMeasure,
  ProviderRequestIdSource,
  UsageSource,
} from 'preload/ai/controlPlane/controlPlanePayloadBuilder';
import { authorizeEgressCall } from 'preload/ai/egress/aiEgressAuthorize';
import {
  type EgressReportInput,
  type EgressReportResult,
  reportEgressOutcome,
} from 'preload/ai/egress/aiEgressReport';
import {
  createQueuedEgressReport,
  enqueueEgressReport,
  markEgressReportReconcilePending,
  waitForEgressReportPersistence,
} from 'preload/ai/egress/aiEgressReportOutbox';
import { cancelUsageIntent } from 'preload/ai/usage/aiUsageCancel';
import { reserveUsageIntent } from 'preload/ai/usage/aiUsageReserve';
import { reportUsageSettle } from 'preload/ai/usage/aiUsageSettle';
// Shared adapter from metered descriptors to backend control-plane helpers.
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { AppError } from 'shared/appError';
import type { ControlPlaneRequestExecutor } from '../client/controlPlaneTypes';
import type {
  MeteredCloseoutResult,
  MeteredControlPlane,
  MeteredFinishReason,
  MeteredOperationDescriptor,
} from './meteredOperationDescriptor';

type CreateRequestDigestInput = {
  descriptor: MeteredOperationDescriptor;
  usageIntentId: string;
};

type CreateMeteredControlPlaneAdapterInput = {
  baseUrl: string;
  timeoutMs: number;
  authStore?: AuthSessionStore;
  controlPlaneClient?: ControlPlaneRequestExecutor;
  clientTraceId: string;
  createRequestDigest: (input: CreateRequestDigestInput) => string;
  getUsage?: () => ControlPlaneUsageMeasure | undefined;
  /** 中文：读取 Provider 请求标识和最终用量的来源，不参与业务结果解析。 */
  getOutcomeMetadata?: () => {
    /** 中文：可在结果交付失败前已经取得的 Provider 原生回执 ID。 */
    providerRequestId?: string;
    /** 中文：Provider 请求标识来自 Provider 原生值还是客户端生成值。 */
    providerRequestIdSource?: ProviderRequestIdSource;
    /** 中文：最终用量来自 Provider 实报、客户端遥测还是零值。 */
    usageSource?: UsageSource;
  };
  cancelPolicy?: 'backend-cancel' | 'settle-fallback-only';
};

const toFinishReason = (
  finishReason: MeteredFinishReason
): 'success' | 'failed' | 'timeout' | 'cancelled' => {
  if (finishReason === 'succeeded') {
    return 'success';
  }
  return finishReason;
};

const toEvidenceLevel = (
  finishReason: MeteredFinishReason
): 'strong' | 'weak' => (finishReason === 'succeeded' ? 'strong' : 'weak');

const toRetryableEgressError = (error: unknown): AppError => ({
  code: 'retryable',
  reason: 'egress_report_failed',
  message: error instanceof Error ? error.message : String(error),
});

export const createMeteredControlPlaneAdapter = (
  input: CreateMeteredControlPlaneAdapterInput
): MeteredControlPlane => {
  let requestDigest = 'pending';

  const common = {
    baseUrl: input.baseUrl,
    timeoutMs: input.timeoutMs,
    authStore: input.authStore,
    controlPlaneClient: input.controlPlaneClient,
  };

  const persistFailedEgressReport = async (
    /** 中文：已经规范化但尚未成功提交控制面的 Egress 报告结果。 */
    reportInput: EgressReportInput,
    /** 中文：控制面一次报告调用的结果。 */
    reportResult: EgressReportResult
  ): Promise<MeteredCloseoutResult> => {
    if (reportResult.ok) {
      return { ok: true, deferred: false };
    }
    const queuedItem = createQueuedEgressReport(reportInput);
    if (reportResult.error?.code === 'retryable') {
      enqueueEgressReport(reportInput);
      await waitForEgressReportPersistence();
      return { ...reportResult, deferred: true };
    }
    markEgressReportReconcilePending(
      queuedItem,
      reportResult.error?.reason ?? 'non_retryable_error'
    );
    await waitForEgressReportPersistence();
    return { ...reportResult, deferred: false };
  };

  return {
    reserve: (descriptor, options) =>
      reserveUsageIntent({
        ...common,
        ...(options?.signal ? { signal: options.signal } : {}),
        providerType: descriptor.providerType,
        providerId: descriptor.providerId,
        operation: descriptor.operation,
        model: descriptor.model,
        usageUnit: descriptor.reserve.usageUnit,
        usageQuantity: descriptor.reserve.usageQuantity,
        reservedAmount: descriptor.reserve.reservedAmount,
        estimatedInputTokens: descriptor.reserve.estimatedInputTokens,
        estimatedImageInputTokens: descriptor.reserve.estimatedImageInputTokens,
        estimatedOutputTokens: descriptor.reserve.estimatedOutputTokens,
        expiresInSeconds: descriptor.reserve.expiresInSeconds,
        idempotencyKeyPrefix: descriptor.reserve.idempotencyKeyPrefix,
      }),
    authorize: ({ descriptor, usageIntentId, signal }) => {
      requestDigest = input.createRequestDigest({ descriptor, usageIntentId });
      return authorizeEgressCall({
        ...common,
        ...(signal ? { signal } : {}),
        usageIntentId,
        providerType: descriptor.providerType,
        providerId: descriptor.providerId,
        operation: descriptor.operation,
        model: descriptor.model,
        requestDigest,
        requestedTtlSeconds: descriptor.authorize.requestedTtlSeconds,
      });
    },
    report: async ({
      descriptor,
      usageIntentId,
      authorize,
      providerRequestId,
      finishReason,
      failurePhase,
      cancelReason,
    }) => {
      const outcomeMetadata = input.getOutcomeMetadata?.();
      const reportInput: EgressReportInput = {
        ...common,
        usageIntentId,
        egressTicket: authorize.egressTicket,
        providerType: descriptor.providerType,
        providerId: descriptor.providerId,
        operation: descriptor.operation,
        requestDigest,
        providerRequestId:
          outcomeMetadata?.providerRequestId ?? providerRequestId,
        providerRequestIdSource: outcomeMetadata?.providerRequestIdSource,
        finishReason: toFinishReason(finishReason),
        failurePhase,
        cancelReason,
        clientTraceId: input.clientTraceId,
        evidenceLevel: toEvidenceLevel(finishReason),
        usageSource: outcomeMetadata?.usageSource,
        usage: input.getUsage?.(),
      };
      let result: EgressReportResult;
      try {
        result = await reportEgressOutcome(reportInput);
      } catch (error) {
        result = { ok: false, error: toRetryableEgressError(error) };
      }
      return persistFailedEgressReport(reportInput, result);
    },
    settle: ({
      descriptor,
      usageIntentId,
      providerRequestId,
      finishReason,
      failurePhase,
      cancelReason,
    }) => {
      const outcomeMetadata = input.getOutcomeMetadata?.();
      return reportUsageSettle({
        ...common,
        usageIntentId,
        provider: descriptor.providerId,
        mode: descriptor.mode,
        providerRequestId:
          outcomeMetadata?.providerRequestId ?? providerRequestId,
        providerRequestIdSource: outcomeMetadata?.providerRequestIdSource,
        usage: input.getUsage?.(),
        finishReason: toFinishReason(finishReason),
        failurePhase,
        cancelReason,
        clientTraceId: input.clientTraceId,
        evidenceLevel: toEvidenceLevel(finishReason),
        usageSource: outcomeMetadata?.usageSource,
      });
    },
    cancel: ({ usageIntentId }) => {
      if (input.cancelPolicy === 'settle-fallback-only') {
        return Promise.resolve({ ok: false });
      }
      return cancelUsageIntent({
        ...common,
        usageIntentId,
      });
    },
  };
};
