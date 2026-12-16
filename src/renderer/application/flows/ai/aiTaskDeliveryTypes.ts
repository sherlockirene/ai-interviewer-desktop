import type { AiTaskStreamSession } from 'lib/ai/types';
import type {
  UnifiedAiTaskRequestInput,
  UnifiedAiTaskStreamRequestInput,
} from './aiRequestExecution';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTelemetry,
} from './aiTaskBusinessDelivery';
import type { AiTaskDebugDescriptor } from './aiTaskDebugDelivery';
import type {
  AiTaskDiscardedOutcome,
  AiTaskExecutionOutcome,
} from './aiTaskOutcome';
import type { AiTaskStreamExecutionSession } from './aiTaskStreamExecution';

/**
 * 中文：业务交付执行器依赖的最小 TaskRunner 端口。
 * 等待和流式是同一执行链的两种输出模式，具体业务不直接依赖编排器实现。
 */
export type AiTaskDeliveryExecutionPort = {
  /** 中文：执行一个等待型任务并返回统一任务终态。 */
  executeWaitTask: <TTaskInput, TResult>(
    /** 中文：等待型任务的输入、TaskSpec 和公共请求作用域。 */
    input: UnifiedAiTaskRequestInput<TTaskInput, TResult>
  ) => Promise<AiTaskExecutionOutcome<TResult>>;
  /** 中文：启动一个流式任务并返回该请求独立的传输控制会话。 */
  executeStreamTask?: <TTaskInput, TResult>(
    /** 中文：流式任务的输入、TaskSpec 和增量事件回调。 */
    input: UnifiedAiTaskStreamRequestInput<TTaskInput, TResult>
  ) => AiTaskStreamExecutionSession<TResult>;
};

/** 中文：业务层消费一次统一任务终态的 Handler 契约。 */
export type AiTaskBusinessResultHandler<TResult, THandled = void> = {
  /** 中文：消费一次任务终态并通过 delivery.complete 或 delivery.discard 收口。 */
  handle: (
    /** 中文：当前任务唯一的业务交付对象。 */
    delivery: AiTaskBusinessDelivery<TResult>
  ) => THandled | Promise<THandled>;
};

/** 中文：等待型业务交付请求；公共上下文不再通过旧旁路传递。 */
export type AiTaskBusinessDeliveryRequest<TTaskInput, TResult, THandled> = {
  /** 中文：统一 TaskRunner 的任务输入、TaskSpec 和观察回调。 */
  request: UnifiedAiTaskRequestInput<TTaskInput, TResult>;
  /** 中文：接收统一业务交付对象的唯一 Handler。 */
  handler: AiTaskBusinessResultHandler<TResult, THandled>;
  /** 中文：公共层丢弃旧请求时的业务日志或状态收口。 */
  onDiscarded?: (
    /** 中文：已经被公共生命周期确认丢弃的终态。 */
    outcome: AiTaskDiscardedOutcome
  ) => THandled | Promise<THandled>;
  /** 中文：公共 Debug 终态描述，不包含任务字段解析或业务持久化。 */
  debug?: AiTaskDebugDescriptor<TResult>;
  /** 中文：在终态进入 Handler 前读取本次请求的公共 Token 快照。 */
  resolveTelemetry?: () => AiTaskBusinessTelemetry | undefined;
};

/** 中文：等待型任务直接返回业务交付对象的请求参数。 */
export type AiTaskTaskDeliveryRequest<TTaskInput, TResult> = {
  /** 中文：统一 TaskRunner 的任务输入、TaskSpec 和公共观察回调。 */
  request: UnifiedAiTaskRequestInput<TTaskInput, TResult>;
  /** 中文：公共 Debug 终态描述，由交付层绑定唯一 after-commit 写入。 */
  debug?: AiTaskDebugDescriptor<TResult>;
  /** 中文：在返回业务交付对象前读取本次请求的公共 Token 快照。 */
  resolveTelemetry?: () => AiTaskBusinessTelemetry | undefined;
};

/** 中文：流式业务交付请求；增量展示和终态交付仍共享同一 TaskRunner。 */
export type AiTaskBusinessStreamDeliveryRequest<TTaskInput, TResult, THandled> =
  {
    /** 中文：统一 TaskRunner 的流式任务输入和任务事件回调。 */
    request: UnifiedAiTaskStreamRequestInput<TTaskInput, TResult>;
    /** 中文：接收统一业务交付对象的唯一终态 Handler。 */
    handler: AiTaskBusinessResultHandler<TResult, THandled>;
    /** 中文：公共层丢弃旧请求时的业务日志或状态收口。 */
    onDiscarded?: (
      /** 中文：已经被公共生命周期确认丢弃的终态。 */
      outcome: AiTaskDiscardedOutcome
    ) => THandled | Promise<THandled>;
    /** 中文：公共 Debug 终态描述，流式 Handler 无需自行拼装公共字段。 */
    debug?: AiTaskDebugDescriptor<TResult>;
    /** 中文：在终态进入 Handler 前读取本次请求的公共 Token 快照。 */
    resolveTelemetry?: () => AiTaskBusinessTelemetry | undefined;
  };

/** 中文：流式请求控制与业务终态完成状态的统一返回值。 */
export type AiTaskStreamDeliverySession<THandled = void> =
  AiTaskStreamSession & {
    /** 中文：底层请求的取消和退订控制；保留原有调用方式。 */
    readonly session: AiTaskStreamSession;
    /** 中文：终态 Handler、业务提交和 discarded 收口完成后的 Promise。 */
    readonly completion: Promise<THandled | undefined>;
  };
