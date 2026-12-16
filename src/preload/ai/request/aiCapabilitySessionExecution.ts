import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
  MeteredProviderResult,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type {
  MeteredProviderSession,
  MeteredSessionEvent,
} from 'preload/controlPlane/metered/meteredSessionLifecycle';
import { runMeteredSession } from 'preload/controlPlane/metered/meteredSessionLifecycle';
import {
  type AiCapabilityUsage,
  type AiCapabilityUsageEvent,
  type AiCapabilityUsageObserver,
  type AiCapabilityUsageResolution,
  type AiCapabilityUsageUnit,
  createZeroAiCapabilityUsage,
  resolveAiCapabilityUsage,
} from 'shared/ai/capabilityUsage';
import type {
  AiCapabilityExecutionContext,
  AiCapabilityExecutionInput,
  AiCapabilityLifecycleEvent,
  AiCapabilityProviderContext,
  AiCapabilityTransportResult,
} from './aiCapabilityExecution';

/** 中文：公共 AI 长会话对业务暴露的增量和终态事件。 */
export type AiCapabilitySessionEvent<
  TValue,
  TMetadata extends object = Record<never, never>,
> = MeteredSessionEvent<TValue, TMetadata> & {
  /** 中文：本次事件所属的能力域。 */
  domain: AiCapabilityExecutionContext['domain'];
  /** 中文：能力域内的稳定操作名称。 */
  operation: string;
  /** 中文：本次实际执行的 Provider。 */
  providerId: string;
  /** 中文：本次实际执行的模型。 */
  model?: string;
  /** 中文：本次请求的来源。 */
  source: AiCapabilityExecutionContext['source'];
  /** 中文：本次请求的稳定关联键。 */
  requestKey: string;
  /** 中文：同一业务作用域的并发隔离键。 */
  scopeKey?: string;
  /** 中文：可选的业务聚合分组键；只用于观察和查询过滤。 */
  groupId?: string;
  /** 中文：可选的业务任务类型元数据；不参与会话执行。 */
  taskType?: string;
  /** 中文：控制面或 Provider 生成的链路追踪标识。 */
  traceId?: string;
};

/** 中文：Provider 长会话适配器收到的公共授权和取消上下文。 */
export type AiCapabilitySessionProviderContext = AiCapabilityProviderContext & {
  /** 中文：公共会话一定拥有可传给底层请求的取消信号。 */
  signal: AbortSignal;
};

/** 中文：公共 AI 会话的输入；不包含任何具体 Provider 分支。 */
export type AiCapabilitySessionInput<
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
> = {
  /** 中文：本次请求的能力身份和设置层冻结结果。 */
  executionContext: AiCapabilityExecutionContext;
  /** 中文：本次请求的计费描述；非 Server 会话可以省略。 */
  descriptor?: MeteredOperationDescriptor;
  /** 中文：Server 会话使用的控制面；非 Server 会话可省略。 */
  controlPlane?: MeteredControlPlane;
  /** 中文：调用方主动取消本次会话的信号。 */
  signal?: AbortSignal;
  /** 中文：公共会话最大执行时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：本能力缺少 Provider 实报时使用的明确用量单位。 */
  usageUnit?: AiCapabilityUsageUnit;
  /** 中文：调用方能可靠估算的用量；公共层会标记为 estimated。 */
  estimatedUsage?: AiCapabilityUsage;
  /** 中文：按冻结能力上下文打开一个具体 Service 会话。 */
  openProviderSession: (
    context: AiCapabilitySessionProviderContext
  ) => Promise<MeteredProviderSession<TInput, TValue, TMetadata>>;
  /** 中文：向业务交付带有公共能力身份的 Provider 增量事件。 */
  onEvent?: (event: AiCapabilitySessionEvent<TValue, TMetadata>) => void;
  /** 中文：最终 Provider 结果进入 report/settle 前交给能力计费适配器。 */
  onProviderResult?: (
    /** 中文：Provider 会话正常停止返回的最终领域结果和用量。 */
    result: MeteredProviderResult<TValue>
  ) => void | Promise<void>;
  /** 中文：Provider 打开或运行失败进入公共计费收口前的只读观察回调。 */
  onProviderFailure?: AiCapabilityExecutionInput<TValue>['onProviderFailure'];
  /** 中文：公共 report/settle 完成后转换 Provider 错误，不负责计费收口。 */
  mapProviderError?: AiCapabilityExecutionInput<TValue>['mapProviderError'];
  /** 中文：统一接收公共生命周期事件，用于 Debug 和 telemetry。 */
  onLifecycleEvent?: (event: AiCapabilityLifecycleEvent) => void;
  /** 中文：统一接收 active/terminal 用量事件，观察器异常不能影响会话。 */
  onUsageEvent?: AiCapabilityUsageObserver;
};

/** 中文：公共 AI 会话句柄，业务只接触该端口，不接触 Provider 协议。 */
export type AiCapabilitySession<
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
> = {
  /** 中文：会话完成控制面授权并可以发送输入的就绪 Promise。 */
  ready: Promise<void>;
  /** 中文：发送一个输入片段给当前冻结的 Provider Service。 */
  send: (input: TInput) => Promise<void>;
  /** 中文：正常停止并返回带公共身份的最终传输结果。 */
  stop: () => Promise<AiCapabilityTransportResult<TValue>>;
  /** 中文：真正取消底层会话；已授权时等待正式计费收口。 */
  cancel: () => Promise<void>;
  /** 中文：订阅公共 AI 会话事件，并在业务销毁时返回取消订阅函数。 */
  onEvent: (
    listener: (event: AiCapabilitySessionEvent<TValue, TMetadata>) => void
  ) => () => void;
};

const readErrorCode = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
};

/** 中文：把 Provider 结果补齐为能力公共传输结果。 */
const normalizeResult = <TValue>(
  /** 中文：执行上下文中的冻结能力身份。 */
  executionContext: AiCapabilityExecutionContext,
  /** 中文：Provider 或控制面生成的链路标识。 */
  traceId: string | undefined,
  /** 中文：Provider 返回的领域结果和用量。 */
  result: MeteredProviderResult<TValue>,
  /** 中文：能力层可提供的客户端估算值。 */
  estimatedUsage?: AiCapabilityUsage,
  /** 中文：无实报和估算时必须显式指定的零值单位。 */
  usageUnit?: AiCapabilityUsageUnit
): AiCapabilityTransportResult<TValue> => {
  const resolvedUsage = resolveAiCapabilityUsage({
    providerUsage: result.usage,
    estimatedUsage,
    usageUnit,
  });
  return {
    ...result,
    providerId: executionContext.providerId,
    model: executionContext.model,
    source: executionContext.source,
    requestKey: executionContext.requestKey,
    scopeKey: executionContext.scopeKey,
    traceId,
    usageSource: resolvedUsage.usageSource,
    capabilityUsage: resolvedUsage.usage,
  };
};

/** 中文：安全发送生命周期事件，观察器故障不能影响会话。 */
const emitLifecycle = (
  /** 中文：可选的公共生命周期观察器。 */
  listener: AiCapabilitySessionInput<unknown, unknown>['onLifecycleEvent'],
  /** 中文：当前公共生命周期事件。 */
  event: AiCapabilityLifecycleEvent
): void => {
  try {
    listener?.(event);
  } catch {
    // 中文：Debug/telemetry 观察器不能改变 Provider 会话终态。
  }
};

/** 中文：安全发送公共用量事件，观察器故障不能影响会话终态。 */
const emitUsage = (
  /** 中文：可选的公共用量观察器。 */
  listener: AiCapabilityUsageObserver | undefined,
  /** 中文：当前公共用量事件。 */
  event: AiCapabilityUsageEvent
): void => {
  try {
    listener?.(event);
  } catch {
    // 中文：Debug/telemetry 观察器异常不能改变 Provider 会话终态。
  }
};

/** 中文：为不需要计费的 BYOK/local 会话补齐非 Server 描述。 */
const createDirectDescriptor = (
  /** 中文：本次会话的公共能力身份。 */
  executionContext: AiCapabilityExecutionContext
): MeteredOperationDescriptor => ({
  domain: executionContext.domain,
  providerType: executionContext.domain.toUpperCase(),
  providerId: executionContext.providerId,
  operation: executionContext.operation,
  model: executionContext.model,
  mode:
    executionContext.source === 'local'
      ? 'local'
      : executionContext.source === 'server'
        ? 'server'
        : 'direct',
  isServerManaged: false,
  reserve: {
    /** 中文：非 Server 会话不会发送该预留字段，仅用于满足公共描述契约。 */
    idempotencyKeyPrefix: `${executionContext.domain}-direct`,
  },
  authorize: {
    /** 中文：非 Server 会话不会调用授权，仅保留请求关联摘要。 */
    requestDigest: executionContext.requestKey,
  },
});

const assertSessionMeteringContract = (
  /** 中文：本次会话冻结的能力身份和来源。 */
  executionContext: AiCapabilityExecutionContext,
  /** 中文：可选的 Server 计费描述。 */
  descriptor: MeteredOperationDescriptor | undefined,
  /** 中文：可选的 Server 控制面。 */
  controlPlane: MeteredControlPlane | undefined
): void => {
  const isServerDescriptor = descriptor?.isServerManaged === true;
  if (executionContext.source === 'server') {
    if (!isServerDescriptor || !controlPlane) {
      throw new Error(
        'Server capability session requires metering descriptor and control plane'
      );
    }
    return;
  }
  if (isServerDescriptor) {
    throw new Error(
      'Capability session source and metering descriptor mismatch'
    );
  }
};

/**
 * AI 能力的公共长会话入口。
 *
 * 该入口只编排能力身份、会话事件和公共计费生命周期；Provider 的协议
 * 由调用方注入 Adapter，业务层不需要为每个厂商重新实现取消或结算。
 */
export const executeAiCapabilitySession = <
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
>(
  /** 中文：能力层准备好的冻结上下文和 Provider Service 适配器。 */
  input: AiCapabilitySessionInput<TInput, TValue, TMetadata>
): AiCapabilitySession<TInput, TValue, TMetadata> => {
  assertSessionMeteringContract(
    input.executionContext,
    input.descriptor,
    input.controlPlane
  );
  let traceId = input.executionContext.traceId;
  const resolveUsage = (
    /** 中文：Provider 返回的原始用量；会话打开或取消失败时可以为空。 */
    providerUsage: MeteredProviderResult<unknown>['usage']
  ): AiCapabilityUsageResolution =>
    resolveAiCapabilityUsage({
      providerUsage,
      estimatedUsage: input.estimatedUsage,
      usageUnit: input.usageUnit,
    });
  const emitEvent = (
    /** 中文：Provider 已归一化的领域事件和能力扩展元数据。 */
    event: MeteredSessionEvent<TValue, TMetadata>
  ): void => {
    const publicEvent: AiCapabilitySessionEvent<TValue, TMetadata> = {
      ...event,
      domain: input.executionContext.domain,
      operation: input.executionContext.operation,
      providerId: input.executionContext.providerId,
      model: input.executionContext.model,
      source: input.executionContext.source,
      requestKey: input.executionContext.requestKey,
      scopeKey: input.executionContext.scopeKey,
      groupId: input.executionContext.groupId,
      taskType: input.executionContext.taskType,
      traceId,
    };
    try {
      input.onEvent?.(publicEvent);
    } catch {
      // 中文：单个业务观察器异常不能阻断其他观察器和公共收口。
    }
  };
  const toPublicEvent = (
    /** 中文：Provider 已归一化的公共会话事件。 */
    event: MeteredSessionEvent<TValue, TMetadata>
  ): AiCapabilitySessionEvent<TValue, TMetadata> => ({
    ...event,
    domain: input.executionContext.domain,
    operation: input.executionContext.operation,
    providerId: input.executionContext.providerId,
    model: input.executionContext.model,
    source: input.executionContext.source,
    requestKey: input.executionContext.requestKey,
    scopeKey: input.executionContext.scopeKey,
    groupId: input.executionContext.groupId,
    taskType: input.executionContext.taskType,
    traceId,
  });

  emitLifecycle(input.onLifecycleEvent, {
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
    traceId,
  });
  emitUsage(input.onUsageEvent, {
    domain: input.executionContext.domain,
    operation: input.executionContext.operation,
    providerId: input.executionContext.providerId,
    model: input.executionContext.model,
    source: input.executionContext.source,
    requestKey: input.executionContext.requestKey,
    scopeKey: input.executionContext.scopeKey,
    groupId: input.executionContext.groupId,
    taskType: input.executionContext.taskType,
    traceId,
    phase: 'active',
    state: 'started',
    ...resolveUsage(undefined),
  });

  const meteredSession = runMeteredSession<TInput, TValue, TMetadata>({
    descriptor:
      input.descriptor ?? createDirectDescriptor(input.executionContext),
    controlPlane: input.controlPlane,
    signal: input.signal,
    timeoutMs: input.timeoutMs,
    openProviderSession: async context => {
      traceId = context.traceId ?? traceId;
      return input.openProviderSession({
        ...input.executionContext,
        ...context,
        signal: context.signal,
      });
    },
    onEvent: emitEvent,
    onProviderResult: input.onProviderResult,
    onProviderFailure: input.onProviderFailure,
    mapProviderError: input.mapProviderError,
    onTerminal: terminal => {
      const result = terminal.result
        ? normalizeResult(
            input.executionContext,
            traceId,
            terminal.result,
            input.estimatedUsage,
            input.usageUnit
          )
        : undefined;
      const resolvedUsage = result
        ? {
            usage:
              result.capabilityUsage ??
              createZeroAiCapabilityUsage(input.usageUnit ?? 'request'),
            usageSource: result.usageSource ?? 'zero',
          }
        : resolveUsage(undefined);
      emitLifecycle(input.onLifecycleEvent, {
        state: terminal.reason,
        domain: input.executionContext.domain,
        operation: input.executionContext.operation,
        providerId: input.executionContext.providerId,
        model: input.executionContext.model,
        source: input.executionContext.source,
        requestKey: input.executionContext.requestKey,
        scopeKey: input.executionContext.scopeKey,
        groupId: input.executionContext.groupId,
        taskType: input.executionContext.taskType,
        traceId,
        providerRequestId: result?.providerRequestId,
        finishReason: result?.finishReason,
        usageSource: resolvedUsage.usageSource,
        capabilityUsage: resolvedUsage.usage,
        usage: result?.usage,
        errorCode: result?.errorCode ?? readErrorCode(terminal.error),
      });
      emitUsage(input.onUsageEvent, {
        domain: input.executionContext.domain,
        operation: input.executionContext.operation,
        providerId: input.executionContext.providerId,
        model: input.executionContext.model,
        source: input.executionContext.source,
        requestKey: input.executionContext.requestKey,
        scopeKey: input.executionContext.scopeKey,
        groupId: input.executionContext.groupId,
        taskType: input.executionContext.taskType,
        traceId,
        phase: 'terminal',
        state: terminal.reason,
        ...resolvedUsage,
      });
    },
  });

  return {
    ready: meteredSession.ready,
    send: meteredSession.send,
    stop: async () =>
      normalizeResult(
        input.executionContext,
        traceId,
        await meteredSession.stop(),
        input.estimatedUsage,
        input.usageUnit
      ),
    cancel: meteredSession.cancel,
    onEvent: listener =>
      meteredSession.onEvent(event => listener(toPublicEvent(event))),
  };
};
