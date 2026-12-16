// LLM 任务的计费上下文和服务端绑定适配；计费协议由公共适配器统一执行。
import type { AiTokenTelemetry } from 'lib/ai/types';
import type {
  ControlPlaneUsageMeasure,
  UsageSource,
} from 'preload/ai/controlPlane/controlPlanePayloadBuilder';
import { AUTH_TIMEOUT_MS } from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createMeteredControlPlaneAdapter } from 'preload/controlPlane/metered/meteredControlPlaneAdapter';
import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AppError } from 'shared/appError';

import { preloadLogger } from '../../logger';
import { createEgressRequestDigest } from '../egress/aiEgressDigest';
import type { FinalUsageSource, UsageLedger } from '../usage/UsageLedger';
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
import { createClientTraceId, normalizeReserveError } from './aiRequestHelpers';
import {
  type AiRequestRecord,
  type MutableAiRequestState,
  createAiRequestManager,
} from './aiRequestManager';
import type {
  AiTaskExecutionRoute,
  AiTaskProviderBinding,
} from './aiTaskExecutionRoute';
import { createAiTaskStageError } from './aiTaskFailure';
import { createAiTaskMeteredDescriptor } from './aiTaskMeteredDescriptor';
import type { AiTaskMeteredState } from './aiTaskMeteredTypes';
import { logPipelinePhase } from './aiTaskSelection';
import {
  isRelativeServerBindingTarget,
  resolveServerBindingEndpoint,
} from './aiTaskServerBinding';

type CreateAiTaskMeteredControlPlaneInput = {
  /** 中文：设置边界已经冻结的 Provider、模型和计费来源。 */
  selection: AiTaskExecutionRoute;
  /** 中文：与纯数据 Route 分离的 Provider 运行时绑定。 */
  providerBinding: AiTaskProviderBinding;
  /** 中文：本次 LLM 任务的用户问题，用于生成授权摘要。 */
  question: string;
  /** 中文：当前请求的 token 估算和遥测数据。 */
  tokenTelemetry: AiTokenTelemetry;
  /** 中文：Server 控制面的基础地址。 */
  reserveApiBaseUrl: string;
  /** 中文：当前登录会话；Server 计费请求使用它鉴权。 */
  authStore?: AuthSessionStore;
  /** 中文：本次请求的预留金额。 */
  reserveAmount?: number;
  /** 中文：预留记录有效期，单位为秒。 */
  reserveExpiresInSeconds?: number;
  /** 中文：进程内共享的请求取消状态。 */
  requestState: MutableAiRequestState;
  /** 中文：本次执行专属请求记录，用于上下文绑定和安全清理。 */
  requestRecord: AiRequestRecord;
  /** 中文：本次请求的用量账本。 */
  ledger: UsageLedger;
  /** 中文：本次请求稳定的遥测键。 */
  telemetryRequestKey: string;
  /** 中文：可替换的控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：预留失败时记录规范化错误的回调。 */
  onReserveError: (error: ReturnType<typeof normalizeReserveError>) => void;
};

const resolveUsageSource = (
  /** 中文：账本冻结时记录的最终用量来源。 */
  source: FinalUsageSource | undefined
): UsageSource => {
  if (source === 'provider') {
    return 'client_observed_provider_response';
  }
  if (source === 'telemetry_fallback') {
    return 'client_telemetry';
  }
  return 'zero';
};

const resolveLedgerUsage = (
  /** 中文：本次请求的用量账本；未冻结时不能伪造最终用量。 */
  ledger: UsageLedger
): ControlPlaneUsageMeasure | undefined => {
  if (!ledger.isFrozen()) {
    return undefined;
  }
  return ledger.getSettlePayload();
};

export const createAiTaskMeteredControlPlane = (
  /** 中文：创建一次 LLM Server 计费上下文和任务专属 Provider 绑定。 */
  input: CreateAiTaskMeteredControlPlaneInput
): {
  /** 中文：公共计费描述；由公共生命周期消费。 */
  descriptor: MeteredOperationDescriptor;
  /** 中文：只包含任务上下文增强的公共计费控制面。 */
  controlPlane: MeteredControlPlane;
  /** 中文：供 LLM Provider 调用读取的本次运行状态。 */
  getState: () => AiTaskMeteredState;
} => {
  const requestManager = createAiRequestManager(input.requestState);
  const clientTraceId = createClientTraceId();
  const state: AiTaskMeteredState = {
    reserveContext: null,
    activeRequestContext: null,
    runtimeProviderConfig: input.selection.runtimeProviderConfig,
    requestUrl: input.selection.requestUrl,
    requestModel: input.selection.requestModel,
  };
  const descriptor = createAiTaskMeteredDescriptor({
    selection: input.selection,
    requestModel: state.requestModel,
    tokenTelemetry: input.tokenTelemetry,
    reserveAmount: input.reserveAmount,
    reserveExpiresInSeconds: input.reserveExpiresInSeconds,
  });

  const createRequestDigest = (usageIntentId: string): string =>
    createEgressRequestDigest({
      usageIntentId,
      providerType: descriptor.providerType,
      providerId: descriptor.providerId,
      operation: descriptor.operation,
      model: state.requestModel,
      apiUrl: state.requestUrl,
      question: input.question,
    });

  const sharedControlPlane = createMeteredControlPlaneAdapter({
    baseUrl: input.reserveApiBaseUrl,
    timeoutMs: AUTH_TIMEOUT_MS.profile,
    authStore: input.authStore,
    controlPlaneClient: input.controlPlaneClient,
    clientTraceId,
    createRequestDigest: ({ usageIntentId }) =>
      createRequestDigest(usageIntentId),
    getUsage: () => resolveLedgerUsage(input.ledger),
    getOutcomeMetadata: () => ({
      providerRequestIdSource:
        state.activeRequestContext?.providerRequestIdSource,
      usageSource: resolveUsageSource(input.ledger.getFinalUsageSource()),
    }),
    cancelPolicy: 'backend-cancel',
  });

  const controlPlane: MeteredControlPlane = {
    ...sharedControlPlane,
    reserve: async (reserveDescriptor, options) => {
      try {
        const reserveContext = await sharedControlPlane.reserve(
          reserveDescriptor,
          options
        );
        state.reserveContext = reserveContext;
        getUsageLedgerStore().updateUsageIntentId(
          input.telemetryRequestKey,
          reserveContext.usageIntentId
        );
        state.activeRequestContext = {
          usageIntentId: reserveContext.usageIntentId,
          traceId: reserveContext.traceId,
          provider: input.selection.runtimeProvider,
          providerType: 'LLM',
          providerId: input.selection.runtimeProvider,
          operation: reserveDescriptor.operation,
          mode: reserveDescriptor.mode,
          clientTraceId,
          requestDigest: createRequestDigest(reserveContext.usageIntentId),
        };
        requestManager.setRequestContext({
          requestRecord: input.requestRecord,
          requestContext: state.activeRequestContext,
        });
        preloadLogger.info('[ai] usage reserve acquired', {
          providerId: input.selection.providerId,
          runtimeProvider: input.selection.runtimeProvider,
          usageIntentId: reserveContext.usageIntentId,
          traceId: reserveContext.traceId,
          reservedAmount: reserveDescriptor.reserve.reservedAmount,
          estimatedInputTokens: reserveDescriptor.reserve.estimatedInputTokens,
          estimatedOutputTokens:
            reserveDescriptor.reserve.estimatedOutputTokens,
        });
        logPipelinePhase('reserve_acquired', {
          providerId: input.selection.providerId,
          runtimeProvider: input.selection.runtimeProvider,
          usageIntentId: reserveContext.usageIntentId,
        });
        return reserveContext;
      } catch (error) {
        const reserveError = normalizeReserveError(error);
        input.onReserveError(reserveError);
        throw createAiTaskStageError('control_plane', reserveError);
      }
    },
    authorize: async ({
      descriptor: authorizeDescriptor,
      usageIntentId,
      signal,
    }) => {
      const activeRequestContext = state.activeRequestContext;
      if (!activeRequestContext) {
        throw createAiTaskStageError('control_plane', {
          code: 'provider_not_configured',
          reason: 'server_control_plane_context_missing',
        });
      }
      try {
        const authorizeContext = await sharedControlPlane.authorize({
          descriptor: authorizeDescriptor,
          usageIntentId,
          ...(signal ? { signal } : {}),
        });
        const binding = authorizeContext.binding;
        if (!binding) {
          throw {
            code: 'provider_not_configured',
            reason: 'egress_binding_missing',
          } as AppError;
        }
        activeRequestContext.egressTicket = authorizeContext.egressTicket;
        activeRequestContext.egressNonce = authorizeContext.nonce;
        activeRequestContext.egressExpiresAt = authorizeContext.expiresAt;
        activeRequestContext.egressProviderHeaders =
          authorizeContext.providerAuth.headers;
        activeRequestContext.egressProviderQuery =
          authorizeContext.providerAuth.query;
        const resolvedBindingEndpoint = resolveServerBindingEndpoint({
          reserveApiBaseUrl: input.reserveApiBaseUrl,
          bindingPath: binding.path,
          bindingEndpoint: binding.endpoint,
          allowDerivedFromPath:
            input.selection.source === 'server' &&
            input.providerBinding.supportsServerBindingEndpoint &&
            isRelativeServerBindingTarget(state.requestUrl),
        });
        activeRequestContext.egressBindingEndpoint =
          resolvedBindingEndpoint ?? undefined;
        activeRequestContext.providerRequestId = `client-egress-${clientTraceId}`;
        activeRequestContext.providerRequestIdSource = 'client_generated';
        if (
          input.selection.source === 'server' &&
          input.providerBinding.supportsServerBindingEndpoint &&
          resolvedBindingEndpoint
        ) {
          state.runtimeProviderConfig = input.providerBinding
            .applyServerBindingEndpoint
            ? input.providerBinding.applyServerBindingEndpoint(
                state.runtimeProviderConfig,
                resolvedBindingEndpoint
              )
            : state.runtimeProviderConfig;
          const nextTarget = input.providerBinding.resolveRequestTarget(
            state.runtimeProviderConfig
          );
          state.requestUrl = nextTarget.requestUrl;
          state.requestModel = nextTarget.requestModel;
        }
        if (
          input.selection.source === 'server' &&
          input.providerBinding.supportsServerBindingEndpoint &&
          !resolvedBindingEndpoint &&
          isRelativeServerBindingTarget(state.requestUrl)
        ) {
          preloadLogger.warn('[ai] missing server binding endpoint', {
            providerId: input.selection.providerId,
            runtimeProvider: input.selection.runtimeProvider,
            requestUrl: state.requestUrl,
            bindingPath: binding.path,
          });
          throw {
            code: 'provider_not_configured',
            reason: 'egress_binding_missing',
          } as AppError;
        }
        preloadLogger.info('[ai] egress authorize acquired', {
          usageIntentId: activeRequestContext.usageIntentId,
          traceId: activeRequestContext.traceId,
          providerType: activeRequestContext.providerType,
          providerId: activeRequestContext.providerId,
          operation: activeRequestContext.operation,
          requestDigest: activeRequestContext.requestDigest,
          egressNonce: activeRequestContext.egressNonce,
          egressExpiresAt: activeRequestContext.egressExpiresAt,
          egressBindingProvider: binding.provider,
          egressBindingMethod: binding.method,
          egressBindingPath: binding.path,
          egressBindingEndpoint: resolvedBindingEndpoint,
          egressBindingHash: binding.hash,
        });
        logPipelinePhase('authorize_acquired', {
          providerId: input.selection.providerId,
          runtimeProvider: input.selection.runtimeProvider,
          usageIntentId: activeRequestContext.usageIntentId,
        });
        return authorizeContext;
      } catch (error) {
        throw createAiTaskStageError('control_plane', error);
      }
    },
  };

  return {
    descriptor,
    controlPlane,
    getState: () => state,
  };
};
