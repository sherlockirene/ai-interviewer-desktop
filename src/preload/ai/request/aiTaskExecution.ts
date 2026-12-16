import {
  readAiProviderUsageFromFailure,
  resolveAiRequestOutcome,
} from 'lib/ai/aiTaskFailure';
// 统一编排一次 AI 文本任务的选择、计费、Provider transport 和失败收口。
import type { AiProviderTransportResult, AiTextTaskInput } from 'lib/ai/types';
import { resolveAuthApiBaseUrl } from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';

import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import { preloadLogger } from '../../logger';
import type { UsageLedger } from '../usage/UsageLedger';
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
import {
  type MutableAiRequestState,
  createAiRequestManager,
} from './aiRequestManager';
import { runAiTaskExecutionCleanup } from './aiTaskExecutionCleanup';
import { executeAiTaskExecutionCore } from './aiTaskExecutionCore';
import { handleAiTaskExecutionFailure } from './aiTaskExecutionFailureHandling';
import { createAiTaskTelemetry } from './aiTaskExecutionTelemetry';
import { unwrapAiTaskStageError } from './aiTaskFailure';
import type { AiTaskExecutionOptions } from './aiTaskProviderCall';
import {
  buildAiTaskRequestContext,
  normalizeAiTaskInput,
  resolveRequestExecutionMeta,
} from './aiTaskRequestContext';
import type { AiTaskSelection } from './aiTaskSelection';
import type { AiTokenTelemetryUpdate } from './aiTokenTelemetryStore';

/** 将公共错误映射为 token telemetry 的唯一失败终态。 */
const resolveTelemetryFailureLifecycle = (input: {
  /** 统一执行核心抛出的原始或阶段包装错误。 */
  error: unknown;
  /** 请求管理器记录的取消来源。 */
  cancelReason?: 'user_interrupt' | 'timeout' | 'superseded';
}): 'failed' | 'cancelled' | 'timeout' | 'superseded' => {
  const cause = unwrapAiTaskStageError(input.error).cause;
  const outcome = resolveAiRequestOutcome(cause, input.cancelReason);
  if (outcome === 'timeout') return 'timeout';
  if (outcome === 'cancelled') return 'cancelled';
  if (outcome === 'superseded') return 'superseded';
  if (
    cause instanceof Error &&
    cause.name === 'AbortError' &&
    input.cancelReason !== 'timeout' &&
    input.cancelReason !== 'superseded'
  ) {
    return 'cancelled';
  }
  return 'failed';
};

/**
 * Preload 统一任务执行器的依赖；Provider 选择和计费状态都从这里进入。
 */
type CreateGenerateAiTaskInternalOptions = {
  /** 当前登录会话，用于 server 计费和结算请求。 */
  authStore?: AuthSessionStore;
  /** 计费控制面的地址；未传时使用应用认证配置。 */
  reserveApiBaseUrl?: string;
  /** 本次请求的预留金额。 */
  reserveAmount?: number;
  /** 预留记录的有效期，单位为秒。 */
  reserveExpiresInSeconds?: number;
  /** 进程内请求取消与并发状态。 */
  requestState: MutableAiRequestState;
  /** 生成遥测账本稳定键的函数。 */
  nextTelemetryRequestKey?: () => string;
  /** token 遥测变化通知。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：跨能力用量事件观察器；不改变 LLM 业务结果。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
  /** 可替换的控制面客户端，测试和桌面运行时共用同一契约。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
};

/** 中文：统一执行器接收的选择结果；允许先注册取消状态，再异步等待 Route + Binding。 */
export type AiTaskExecutionOptionsWithRoute = AiTaskExecutionOptions & {
  /** 中文：设置层已经解析好的 Route + Binding，或正在解析中的同一份选择。 */
  selection: AiTaskSelection | Promise<AiTaskSelection>;
};

/**
 * 创建唯一的 Preload AI 任务执行入口。
 *
 * 这里保留原有的计费、取消、账本和失败收口行为，但只向上层返回
 * AiProviderTransportResult；业务字段由 Renderer 的 TaskSpec 解析。
 */
export const createGenerateAiTaskInternal = (
  /** 创建执行器所需的认证、控制面和遥测依赖。 */
  options: CreateGenerateAiTaskInternalOptions
) => {
  const reserveApiBaseUrl =
    options.reserveApiBaseUrl ?? resolveAuthApiBaseUrl();

  return async (
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 中文：原始文本流回调和设置层解析好的执行路由。 */
    executionOptions: AiTaskExecutionOptionsWithRoute
  ): Promise<AiProviderTransportResult> => {
    const normalizedInput = normalizeAiTaskInput(input);
    const requestMeta = resolveRequestExecutionMeta(normalizedInput);
    const requestManager = createAiRequestManager(options.requestState);
    const telemetryRequestKey =
      options.nextTelemetryRequestKey?.() ??
      requestMeta.scopeKey ??
      'request:default';
    /** 在首次异步等待前注册请求，确保立即取消也能中止本次执行。 */
    const requestRecord = requestManager.prepareRequest({
      scopeKey: requestMeta.scopeKey,
      cancelPolicy: requestMeta.cancelPolicy,
    });

    let selection: AiTaskSelection | null = null;
    let requestUrl = '';
    let requestModel = '';
    let reserveContext: { usageIntentId: string; traceId: string } | null =
      null;
    let requestContext: ReturnType<typeof buildAiTaskRequestContext> | null =
      null;
    let executionTelemetry: ReturnType<typeof createAiTaskTelemetry> | null =
      null;
    let ledger: UsageLedger | null = null;
    /** 中文：合并 API 全局 Store 与当前请求观察器，确保两者都收到同一更新。 */
    const onTokenTelemetryChange =
      options.onTokenTelemetryChange || executionOptions.onTokenTelemetryChange
        ? (update: AiTokenTelemetryUpdate): void => {
            options.onTokenTelemetryChange?.(update);
            executionOptions.onTokenTelemetryChange?.(update);
          }
        : undefined;
    /** 中文：合并 API 全局观察器与当前请求观察器，复用同一事件。 */
    const onCapabilityUsageEvent =
      options.onCapabilityUsageEvent || executionOptions.onCapabilityUsageEvent
        ? (event: Parameters<AiCapabilityUsageObserver>[0]) => {
            options.onCapabilityUsageEvent?.(event);
            executionOptions.onCapabilityUsageEvent?.(event);
          }
        : undefined;

    try {
      // 中文：历史报告由应用级 Outbox 后台恢复，不阻塞当前冻结路由的请求。
      // 中文：执行器只等待边界对象，不读取设置、账户状态或降级规则。
      selection = await executionOptions.selection;
      requestUrl = selection.route.requestUrl;
      requestModel = selection.route.requestModel;

      requestContext = buildAiTaskRequestContext({
        normalizedInput,
        selection: selection.route,
        telemetryRequestKey,
        onTokenTelemetryChange,
      });

      const ledgerStore = getUsageLedgerStore();
      ledger = ledgerStore.create(telemetryRequestKey);
      executionTelemetry = createAiTaskTelemetry({
        requestKey: telemetryRequestKey,
        scopeKey: requestMeta.scopeKey,
        groupId: requestMeta.groupId,
        taskType: requestMeta.taskType,
        model: selection.route.requestModel,
        providerId: selection.route.providerId,
        providerSource: selection.route.source,
        tokenTelemetry: requestContext.tokenTelemetry,
        onTokenTelemetryChange,
        onCapabilityUsageEvent,
        onStreamEvent: executionOptions.onStreamEvent,
        ledger,
      });

      const wrappedExecutionOptions: AiTaskExecutionOptions =
        executionOptions.mode === 'stream'
          ? {
              mode: 'stream',
              onStreamEvent: executionTelemetry.onStreamEvent,
              /** 中文：把请求开始时冻结的阶段计时策略继续交给公共 Operation。 */
              ...(executionOptions.timingPolicy
                ? { timingPolicy: executionOptions.timingPolicy }
                : {}),
            }
          : {
              mode: 'wait',
              /** 中文：等待型请求的总超时由公共 Operation 统一执行。 */
              ...(executionOptions.timingPolicy
                ? { timingPolicy: executionOptions.timingPolicy }
                : {}),
            };
      const resolvedSelection = selection;
      const coreResult = await executeAiTaskExecutionCore({
        telemetryRequestKey,
        normalizedInput,
        selection: resolvedSelection,
        envelope: requestContext.envelope,
        requestContext,
        executionTelemetry,
        reserveApiBaseUrl,
        requestMeta,
        requestRecord,
        options,
        executionOptions: wrappedExecutionOptions,
        onReserveError: reserveError => {
          preloadLogger.warn('[ai] usage reserve failed', {
            providerId: resolvedSelection.route.providerId,
            runtimeProvider: resolvedSelection.route.runtimeProvider,
            code: reserveError.code,
            reason: reserveError.reason,
            retryAfterSeconds: reserveError.retryAfterSeconds,
            retryAfterMode: reserveError.retryAfterMode,
            limitCategory: reserveError.limitCategory,
            limitPolicy: reserveError.limitPolicy,
          });
        },
      });

      reserveContext = coreResult.reserveContext;
      requestUrl = coreResult.requestUrl;
      requestModel = coreResult.requestModel;

      // executionCore 已经完成账本封存；这里向上层返回规范化后的最终用量。
      const finalUsage = ledger.getSettlePayload();
      const providerCall = coreResult.providerCall;
      return {
        requestContext: coreResult.requestContext,
        rawText: providerCall.rawText,
        reasoning: providerCall.reasoning,
        provider: providerCall.provider,
        model: providerCall.model,
        providerRequestId: providerCall.providerRequestId,
        completion: providerCall.completion,
        usage: finalUsage,
        // 记录统一执行核心最终选用的用量来源，供上层 Debug 区分 Provider 与遥测兜底。
        usageSource: ledger.getFinalUsageSource(),
        _streamDebug: providerCall._streamDebug,
      };
    } catch (error) {
      // 失败处理会继续完成账本冻结、server 结算和跨边界错误编码。
      const failureCause = unwrapAiTaskStageError(error).cause;
      executionTelemetry?.fail(
        resolveTelemetryFailureLifecycle({
          error,
          cancelReason: requestRecord?.cancelReason,
        }),
        readAiProviderUsageFromFailure(failureCause)
      );
      return handleAiTaskExecutionFailure({
        error,
        selection,
        telemetryRequestKey,
        requestRecord,
        requestMeta,
        requestUrl,
        requestModel,
        reserveContext,
        finalTelemetrySnapshot: executionTelemetry?.snapshot() ?? null,
      });
    } finally {
      runAiTaskExecutionCleanup({
        requestManager,
        requestRecord,
      });
    }
  };
};

export type { AiTaskExecutionOptions, MutableAiRequestState };
