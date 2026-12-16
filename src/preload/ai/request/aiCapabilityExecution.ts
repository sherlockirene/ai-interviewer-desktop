import type { AiRequestTimingPolicy } from 'lib/ai/types';
import type {
  MeteredAuthorizeContext,
  MeteredControlPlane,
  MeteredOperationDescriptor,
  MeteredOperationDomain,
  MeteredProviderResult,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import { runMeteredOperation } from 'preload/controlPlane/metered/meteredOperationLifecycle';
import type { AiCapabilitySource } from 'shared/ai/capabilityRoute';
import {
  type AiCapabilityUsage,
  type AiCapabilityUsageEvent,
  type AiCapabilityUsageObserver,
  type AiCapabilityUsageResolution,
  type AiCapabilityUsageSource,
  type AiCapabilityUsageUnit,
  createZeroAiCapabilityUsage,
  resolveAiCapabilityUsage,
} from 'shared/ai/capabilityUsage';
import { preloadLogger } from '../../logger';
import { createAiCapabilityCancellation } from './aiCapabilityCancellation';

// 中文：兼容旧模块的类型导出；来源定义唯一归属共享能力路由契约。
export type { AiCapabilitySource };

/** 一次 AI 能力请求的公共身份，不包含具体 Provider 协议。 */
export type AiCapabilityExecutionContext = {
  /** 中文：本次请求所属的能力域。 */
  domain: MeteredOperationDomain;
  /** 中文：能力域内的稳定操作名称。 */
  operation: string;
  /** 中文：本次实际选择的 Provider 标识。 */
  providerId: string;
  /** 中文：本次实际选择的模型标识。 */
  model?: string;
  /** 中文：请求来源；server 代表平台计费，byok 代表用户直连。 */
  source: AiCapabilitySource;
  /** 中文：本次请求的稳定关联键，用于日志、Debug 和用量追踪。 */
  requestKey: string;
  /** 中文：同一业务作用域内用于并发隔离的键。 */
  scopeKey?: string;
  /** 中文：可选的业务聚合分组键；公共执行层只透传，不解释其语义。 */
  groupId?: string;
  /** 中文：可选的业务任务类型元数据；不参与 Provider 选择或结果解析。 */
  taskType?: string;
  /** 中文：控制面或 Provider 生成的链路追踪标识。 */
  traceId?: string;
  /** 中文：同一作用域出现新请求时的取消策略。 */
  cancelPolicy?: 'supersede' | 'parallel';
};

/** Provider 归一化后交给业务层的公共传输结果。 */
export type AiCapabilityTransportResult<TValue> =
  MeteredProviderResult<TValue> & {
    /** 中文：实际执行请求的 Provider 标识。 */
    providerId: string;
    /** 中文：实际执行请求的模型标识。 */
    model?: string;
    /** 中文：本次请求的来源。 */
    source: AiCapabilitySource;
    /** 中文：本次请求的稳定关联键。 */
    requestKey: string;
    /** 中文：本次请求所属的并发隔离作用域。 */
    scopeKey?: string;
    /** 中文：控制面或 Provider 生成的链路追踪标识。 */
    traceId?: string;
    /** 中文：公共层判断用量来源；缺失时明确标记为零值。 */
    usageSource?: AiCapabilityUsageSource;
    /** 中文：公共层归一化后的用量摘要；原始 usage 字段仍保持兼容。 */
    capabilityUsage?: AiCapabilityUsage;
  };

export type AiCapabilityLifecycleState =
  | 'started'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'timeout';

/** 公共能力生命周期事件，用于统一 telemetry 和 Debug 关联。 */
export type AiCapabilityLifecycleEvent = {
  /** 中文：本次请求当前的公共生命周期状态。 */
  state: AiCapabilityLifecycleState;
  /** 中文：本次请求所属的能力域。 */
  domain: MeteredOperationDomain;
  /** 中文：能力域内的稳定操作名称。 */
  operation: string;
  /** 中文：本次实际执行的 Provider。 */
  providerId: string;
  /** 中文：本次实际执行的模型。 */
  model?: string;
  /** 中文：本次请求的来源。 */
  source: AiCapabilitySource;
  /** 中文：本次请求的稳定关联键。 */
  requestKey: string;
  /** 中文：本次请求所属的并发隔离作用域。 */
  scopeKey?: string;
  /** 中文：可选的业务聚合分组键；不参与能力执行和 Provider 选择。 */
  groupId?: string;
  /** 中文：可选的业务任务类型元数据；不参与能力执行和 Provider 选择。 */
  taskType?: string;
  /** 中文：控制面或 Provider 生成的链路追踪标识。 */
  traceId?: string;
  /** 中文：Provider 原生或客户端生成的请求标识。 */
  providerRequestId?: string;
  /** 中文：Provider 传输完成原因。 */
  finishReason?: string;
  /** 中文：Provider 返回的公共用量摘要，不包含领域结果 value。 */
  usage?: MeteredProviderResult<unknown>['usage'];
  /** 中文：公共层判断的用量来源。 */
  usageSource?: AiCapabilityTransportResult<unknown>['usageSource'];
  /** 中文：公共层归一化后的用量摘要，不携带领域结果 value。 */
  capabilityUsage?: AiCapabilityUsage;
  /** 中文：可安全归类的应用错误码，不携带原始错误对象。 */
  errorCode?: string;
};

export type AiCapabilityProviderContext = {
  /** 中文：本次请求所属的能力域。 */
  domain: MeteredOperationDomain;
  /** 中文：能力域内的稳定操作名称。 */
  operation: string;
  /** 中文：本次实际选择的 Provider 标识。 */
  providerId: string;
  /** 中文：本次实际选择的模型标识。 */
  model?: string;
  /** 中文：请求来源；server 代表平台计费，byok 代表用户直连。 */
  source: AiCapabilitySource;
  /** 中文：本次请求的稳定关联键。 */
  requestKey: string;
  /** 中文：同一业务作用域内用于并发隔离的键。 */
  scopeKey?: string;
  /** 中文：控制面或 Provider 生成的链路追踪标识。 */
  traceId?: string;
  /** 中文：Server 预留成功后分配的用量意图标识。 */
  usageIntentId?: string;
  /** 中文：控制面授权后交给 Provider Adapter 的授权信息。 */
  authorize?: MeteredAuthorizeContext;
  /** 中文：公共取消或超时信号，Provider transport 必须传递给底层请求。 */
  signal?: AbortSignal;
  /** 中文：Provider 产生有效原始活动时调用，用于重置公共流式空闲计时。 */
  notifyActivity?: () => void;
};

export type AiCapabilityExecutionInput<TValue> = {
  /** 中文：能力域无关的请求身份和来源上下文。 */
  executionContext: AiCapabilityExecutionContext;
  /** 中文：能力域、Provider 和计费信息组成的公共执行描述。 */
  descriptor?: MeteredOperationDescriptor;
  /** 中文：Server 模式使用的控制面；BYOK/本地模式不提供。 */
  controlPlane?: MeteredControlPlane;
  /** 中文：调用方主动取消本次能力请求的信号。 */
  signal?: AbortSignal;
  /** 中文：公共能力请求的最大执行时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：请求开始时冻结的公共阶段计时策略；存在时由它取代旧单一计时器。 */
  timingPolicy?: AiRequestTimingPolicy;
  /** 中文：本能力缺少 Provider 实报时使用的明确用量单位。 */
  usageUnit?: AiCapabilityUsageUnit;
  /** 中文：调用方能可靠估算的用量；公共层会标记为 estimated。 */
  estimatedUsage?: AiCapabilityUsage;
  /** 中文：可选的公共生命周期观察器，不能影响请求本身。 */
  onLifecycleEvent?: (event: AiCapabilityLifecycleEvent) => void;
  /** 中文：统一接收 active/terminal 用量事件，观察器异常不能影响请求。 */
  onUsageEvent?: AiCapabilityUsageObserver;
  /** 中文：Provider 结果在返回或进入 report/settle 前完成的异步观察器。 */
  onProviderResult?: (
    /** 中文：Provider 已归一化的最终结果和实际用量。 */
    result: MeteredProviderResult<TValue>
  ) => void | Promise<void>;
  /** 中文：在进入 Provider 或 Server 计费生命周期前完成能力与请求前置校验。 */
  preflight?: () => void | Promise<void>;
  /** 中文：调用已选 Provider Adapter 的唯一函数。 */
  executeProvider: (
    context: AiCapabilityProviderContext
  ) => Promise<MeteredProviderResult<TValue>>;
  /** 中文：Provider 失败进入公共计费收口前的只读观察回调。 */
  onProviderFailure?: (context: {
    /** 中文：Provider Adapter 抛出的原始错误。 */
    error: unknown;
    /** 中文：Server 预留返回的请求身份。 */
    reserve: { usageIntentId: string; traceId: string };
    /** 中文：Server 授权返回的 Provider 凭证和绑定。 */
    authorize: MeteredAuthorizeContext;
  }) => void | Promise<void>;
  /** 中文：公共计费收口后由能力域转换 Provider 错误；不负责 report/settle。 */
  mapProviderError?: (context: {
    /** 中文：Provider Adapter 抛出的原始错误。 */
    error: unknown;
    /** 中文：Server 预留返回的请求身份。 */
    reserve: { usageIntentId: string; traceId: string };
    /** 中文：Server 授权返回的 Provider 凭证和绑定。 */
    authorize: MeteredAuthorizeContext;
  }) => unknown | Promise<unknown>;
};

const readErrorCode = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
};

/** 中文：把能力上下文和用量摘要组装成统一的观察事件。 */
const createCapabilityUsageEvent = (input: {
  /** 中文：能力公共执行上下文。 */
  executionContext: AiCapabilityExecutionContext;
  /** 中文：当前公共事件阶段。 */
  phase: AiCapabilityUsageEvent['phase'];
  /** 中文：当前公共生命周期状态。 */
  state: AiCapabilityUsageEvent['state'];
  /** 中文：当前事件的归一化用量。 */
  resolvedUsage: AiCapabilityUsageResolution;
  /** 中文：控制面或 Provider 追踪标识。 */
  traceId?: string;
}): AiCapabilityUsageEvent => ({
  domain: input.executionContext.domain,
  operation: input.executionContext.operation,
  providerId: input.executionContext.providerId,
  model: input.executionContext.model,
  source: input.executionContext.source,
  requestKey: input.executionContext.requestKey,
  scopeKey: input.executionContext.scopeKey,
  groupId: input.executionContext.groupId,
  taskType: input.executionContext.taskType,
  traceId: input.traceId,
  phase: input.phase,
  state: input.state,
  usage: input.resolvedUsage.usage,
  usageSource: input.resolvedUsage.usageSource,
});

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError';

/**
 * 统一执行任意 AI 能力的公共生命周期。
 *
 * 能力域只负责准备 descriptor 和 Provider Adapter；BYOK 直接调用 Adapter，
 * Server 则统一经过 reserve、authorize、provider、report、settle。
 */
export const executeAiCapabilityOperation = async <TValue>(
  input: AiCapabilityExecutionInput<TValue>
): Promise<AiCapabilityTransportResult<TValue>> => {
  const cancellation = createAiCapabilityCancellation(input);
  let providerTraceId = input.executionContext.traceId;
  const emitLifecycleEvent = (
    /** 中文：当前请求的公共生命周期事件。 */
    event: AiCapabilityLifecycleEvent
  ): void => {
    try {
      input.onLifecycleEvent?.(event);
    } catch {
      // 中文：Debug/telemetry 观察器故障不能影响真实 AI 请求。
    }
    preloadLogger.debug('[ai] capability lifecycle', event);
  };
  const emitUsageEvent = (event: AiCapabilityUsageEvent): void => {
    try {
      input.onUsageEvent?.(event);
    } catch {
      // 中文：用量观察器异常不能影响 Provider 请求、计费或业务结果。
    }
  };
  const resolveUsage = (
    /** 中文：Provider 返回的原始用量；错误终态可以为空。 */
    providerUsage: MeteredProviderResult<unknown>['usage']
  ): AiCapabilityUsageResolution =>
    resolveAiCapabilityUsage({
      providerUsage,
      estimatedUsage: input.estimatedUsage,
      usageUnit: input.usageUnit,
    });
  const executeProvider = (context: {
    usageIntentId?: string;
    traceId?: string;
    authorize?: MeteredAuthorizeContext;
  }) => {
    providerTraceId = context.traceId ?? providerTraceId;
    if (cancellation.signal?.aborted) {
      return Promise.reject(cancellation.createAbortError());
    }
    return cancellation.race(
      input.executeProvider({
        ...input.executionContext,
        ...context,
        ...(cancellation.signal ? { signal: cancellation.signal } : {}),
        /** 中文：Provider 原始文本活动由能力执行器回报给公共 idle 计时。 */
        notifyActivity: cancellation.notifyActivity,
      })
    );
  };

  const normalizeResult = (
    result: MeteredProviderResult<TValue>
  ): AiCapabilityTransportResult<TValue> => {
    const resolvedUsage = resolveUsage(result.usage);
    return {
      ...result,
      providerId: input.executionContext.providerId,
      model: input.executionContext.model,
      source: input.executionContext.source,
      requestKey: input.executionContext.requestKey,
      scopeKey: input.executionContext.scopeKey,
      traceId: providerTraceId,
      usageSource: resolvedUsage.usageSource,
      capabilityUsage: resolvedUsage.usage,
    };
  };

  const emitResultLifecycle = (
    /** 中文：已经归一化但不应把领域 value 写入日志的传输结果。 */
    result: AiCapabilityTransportResult<TValue>
  ): void => {
    const state: AiCapabilityLifecycleState =
      result.finishReason === 'timeout'
        ? 'timeout'
        : result.finishReason === 'cancelled'
          ? 'cancelled'
          : result.finishReason === 'failed'
            ? 'failed'
            : 'succeeded';
    emitLifecycleEvent({
      state,
      domain: input.executionContext.domain,
      operation: input.executionContext.operation,
      providerId: result.providerId,
      model: result.model,
      source: result.source,
      requestKey: result.requestKey,
      scopeKey: result.scopeKey,
      groupId: input.executionContext.groupId,
      taskType: input.executionContext.taskType,
      traceId: result.traceId,
      providerRequestId: result.providerRequestId,
      finishReason: result.finishReason,
      usageSource: result.usageSource,
      usage: result.usage,
      capabilityUsage: result.capabilityUsage,
      errorCode: result.errorCode,
    });
  };

  emitLifecycleEvent({
    state: 'started',
    domain: input.executionContext.domain,
    operation: input.executionContext.operation,
    providerId: input.executionContext.providerId,
    model: input.executionContext.model,
    source: input.executionContext.source,
    requestKey: input.executionContext.requestKey,
    scopeKey: input.executionContext.scopeKey,
    groupId: input.executionContext.groupId,
    taskType: input.executionContext.taskType,
    traceId: input.executionContext.traceId,
  });
  emitUsageEvent(
    createCapabilityUsageEvent({
      executionContext: input.executionContext,
      phase: 'active',
      state: 'started',
      resolvedUsage: resolveUsage(undefined),
      traceId: input.executionContext.traceId,
    })
  );

  try {
    const descriptorRequiresMetering =
      input.descriptor?.isServerManaged === true;
    if (input.executionContext.source === 'server') {
      if (!descriptorRequiresMetering || !input.controlPlane) {
        throw new Error(
          'Server capability execution requires metering descriptor and control plane'
        );
      }
    } else if (descriptorRequiresMetering) {
      throw new Error('Capability source and metering descriptor mismatch');
    }

    // 中文：必需能力不满足时必须停在计费入口之前，不能创建 reserve/authorize。
    await input.preflight?.();

    const result = normalizeResult(
      await runMeteredOperation({
        descriptor: input.descriptor,
        controlPlane: input.controlPlane,
        signal: cancellation.signal,
        isTimedOut: cancellation.timedOut,
        // 中文：有阶段策略时定时器只由公共 cancellation 管理，避免 Metered 再起第二套计时器。
        timeoutMs: input.timingPolicy ? undefined : input.timeoutMs,
        timeoutPhase: cancellation.timeoutPhase,
        executeProvider,
        onProviderResult: input.onProviderResult,
        onProviderFailure: input.onProviderFailure,
        mapProviderError: input.mapProviderError,
      })
    );
    emitResultLifecycle(result);
    emitUsageEvent(
      createCapabilityUsageEvent({
        executionContext: input.executionContext,
        phase: 'terminal',
        state:
          result.finishReason === 'timeout'
            ? 'timeout'
            : result.finishReason === 'cancelled'
              ? 'cancelled'
              : result.finishReason === 'failed'
                ? 'failed'
                : 'succeeded',
        resolvedUsage: {
          usage:
            result.capabilityUsage ??
            createZeroAiCapabilityUsage(input.usageUnit ?? 'request'),
          usageSource: result.usageSource ?? 'zero',
        },
        traceId: result.traceId,
      })
    );
    return result;
  } catch (error) {
    const state: AiCapabilityLifecycleState = cancellation.timedOut()
      ? 'timeout'
      : isAbortError(error)
        ? 'cancelled'
        : 'failed';
    const resolvedUsage = resolveUsage(undefined);
    emitLifecycleEvent({
      state,
      domain: input.executionContext.domain,
      operation: input.executionContext.operation,
      providerId: input.executionContext.providerId,
      model: input.executionContext.model,
      source: input.executionContext.source,
      requestKey: input.executionContext.requestKey,
      scopeKey: input.executionContext.scopeKey,
      groupId: input.executionContext.groupId,
      taskType: input.executionContext.taskType,
      traceId: providerTraceId,
      usageSource: resolvedUsage.usageSource,
      capabilityUsage: resolvedUsage.usage,
      errorCode: readErrorCode(error),
    });
    emitUsageEvent(
      createCapabilityUsageEvent({
        executionContext: input.executionContext,
        phase: 'terminal',
        state,
        resolvedUsage,
        traceId: providerTraceId,
      })
    );
    throw error;
  } finally {
    cancellation.dispose();
  }
};
