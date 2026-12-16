// Preload AI 运行时门面：对外只暴露统一任务执行和统一任务流。
import type {
  AiCancelOptions,
  AiCancelReason,
  AiProviderTransportResult,
  AiRequestTimingPolicy,
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTaskType,
  AiTextTaskInput,
  AiTokenTelemetryFilter,
  AiTokenTelemetrySnapshot,
} from 'lib/ai/types';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import { preloadLogger } from '../logger';
import type {
  GenerateEmbeddingBatchResult,
  GenerateEmbeddingInput,
  GenerateEmbeddingResult,
  GenerateEmbeddingsInput,
} from './request/aiGenerateEmbedding';
import { normalizeAiStreamError } from './request/aiRequestHelpers';
import {
  createAiRequestManager,
  resolveAiTaskScopeKey,
} from './request/aiRequestManager';
import type { MutableAiRequestState } from './request/aiTaskExecution';
import type { AiTaskExecutionOptionsWithRoute } from './request/aiTaskExecution';
import type { AiTaskSelection } from './request/aiTaskSelection';
import type { AiTokenTelemetryUpdate } from './request/aiTokenTelemetryStore';
import { createAiTaskStreamSession } from './stream/aiStreamSession';

/** 中文：Preload 文本任务对外接收的单请求 Token 观察配置。 */
type AiTaskRequestOptions = {
  /** 中文：只观察当前请求的公共 Token 更新，不参与请求和计算。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：只观察当前请求的能力无关用量事件，不参与请求和计算。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
  /** 中文：请求开始时冻结的公共生命周期计时策略。 */
  timingPolicy?: AiRequestTimingPolicy;
};

/** Preload 内部唯一的文本任务执行函数。 */
type GenerateAiTaskInternal = (
  /** 当前任务已经组装完成的统一输入。 */
  input: AiTextTaskInput,
  /** 流式展示所需的统一文本和生命周期回调。 */
  options: AiTaskExecutionOptionsWithRoute
) => Promise<AiProviderTransportResult>;

const resolveTaskType = (
  /** 中文：从业务输入读取任务类型，仅用于设置层解析模型覆盖。 */
  input: AiTextTaskInput
): AiTaskType | undefined =>
  typeof input === 'string' ? undefined : input.requestMeta?.taskType;

/**
 * 创建 Preload AI 运行时门面的依赖。
 * 文本任务和 Embedding 都通过各自领域入口进入同一套能力执行核心；
 * 领域入口只保留输入与结果契约，不复制 Provider 生命周期。
 */
type CreateAiRuntimeApiOptions = {
  /** 统一文本任务执行函数，内部包含 provider、计费和失败收口。 */
  generateAiTaskInternal: GenerateAiTaskInternal;
  /** Embedding 领域兼容入口；内部复用公共能力执行核心。 */
  generateEmbeddingInternal: (
    /** 中文：单条 Embedding 请求参数。 */
    input: GenerateEmbeddingInput,
    /** 中文：根 API 为 requestKey 创建的请求级取消信号。 */
    signal?: AbortSignal
  ) => Promise<GenerateEmbeddingResult>;
  /** Embedding 批量兼容入口；内部复用单条请求的公共执行核心。 */
  generateEmbeddingsInternal: (
    /** 中文：一次批量 Embedding 请求参数。 */
    input: GenerateEmbeddingsInput,
    /** 中文：根 API 为 requestKey 创建的请求级取消信号。 */
    signal?: AbortSignal
  ) => Promise<GenerateEmbeddingBatchResult>;
  /** 进程内文本请求状态，用于取消和 supersede。 */
  requestState: MutableAiRequestState;
  /** 当前 usage settlement outbox 状态。 */
  getUsageSettlementState: () => {
    pendingCount: number;
    reconcilePendingCount: number;
    dueCount: number;
    nextAttemptAt?: number;
  };
  /** 当前 usage cancel outbox 状态。 */
  getUsageCancelState: () => {
    pendingCount: number;
    reconcilePendingCount: number;
    dueCount: number;
    nextAttemptAt?: number;
  };
  /** 当前 egress report outbox 状态。 */
  getEgressReportState: () => {
    pendingCount: number;
    reconcilePendingCount: number;
    dueCount: number;
    nextAttemptAt?: number;
  };
  /** 监听 settlement 状态变化。 */
  onUsageSettlementStateChange: (
    listener: (snapshot: {
      pendingCount: number;
      reconcilePendingCount: number;
      dueCount: number;
      nextAttemptAt?: number;
    }) => void
  ) => () => void;
  /** 监听 cancel 状态变化。 */
  onUsageCancelStateChange: (
    listener: (snapshot: {
      pendingCount: number;
      reconcilePendingCount: number;
      dueCount: number;
      nextAttemptAt?: number;
    }) => void
  ) => () => void;
  /** 监听 egress report 状态变化。 */
  onEgressReportStateChange: (
    listener: (snapshot: {
      pendingCount: number;
      reconcilePendingCount: number;
      dueCount: number;
      nextAttemptAt?: number;
    }) => void
  ) => () => void;
  /** 读取 token 遥测快照。 */
  getTokenTelemetryState: (
    /** 可选的业务分组过滤器。 */
    filter?: AiTokenTelemetryFilter
  ) => AiTokenTelemetrySnapshot;
  /** 监听 token 遥测快照变化。 */
  onTokenTelemetryStateChange: (
    /** 接收快照的监听器。 */
    listener: (snapshot: AiTokenTelemetrySnapshot) => void,
    /** 可选的业务分组过滤器。 */
    filter?: AiTokenTelemetryFilter
  ) => () => void;
  /** 中文：设置/会话层解析本次请求的最终执行路由。 */
  resolveTaskSelection: (input: {
    /** 中文：资源策略对应的同一请求级设置选择。 */
    selectionSnapshot?: import('lib/ai/types').AiRequestSelectionSnapshot;
    /** 中文：当前任务类型，仅影响设置层模型覆盖解析。 */
    taskType?: AiTaskType;
  }) => Promise<AiTaskSelection>;
};

export const createAiRuntimeApi = ({
  generateAiTaskInternal,
  generateEmbeddingInternal,
  generateEmbeddingsInternal,
  requestState,
  getUsageSettlementState,
  getUsageCancelState,
  getEgressReportState,
  onUsageSettlementStateChange,
  onUsageCancelStateChange,
  onEgressReportStateChange,
  getTokenTelemetryState,
  onTokenTelemetryStateChange,
  resolveTaskSelection,
}: CreateAiRuntimeApiOptions) => {
  /** 中文：按 requestKey 管理活动 Embedding 的独立取消控制器。 */
  const embeddingRequests = new Map<string, AbortController>();

  const executeEmbeddingRequest = <
    TInput extends { requestKey?: string },
    TResult,
  >(
    /** 中文：带可选 requestKey 的单条或批量 Embedding 参数。 */
    input: TInput,
    /** 中文：对应请求的单条或批量公共执行器。 */
    execute: (request: TInput, signal?: AbortSignal) => Promise<TResult>
  ): Promise<TResult> => {
    const requestKey = input.requestKey?.trim();
    if (!requestKey) {
      // 中文：兼容旧调用形状，不向无 key 请求传入第二个参数。
      return execute(input);
    }

    // 中文：复用同一键时，新请求会终止旧请求并接管键的所有权。
    embeddingRequests.get(requestKey)?.abort();
    const controller = new AbortController();
    embeddingRequests.set(requestKey, controller);
    return (async () => {
      try {
        return await execute(input, controller.signal);
      } finally {
        if (embeddingRequests.get(requestKey) === controller) {
          embeddingRequests.delete(requestKey);
        }
      }
    })();
  };

  const cancelAiTask = (
    /** 取消来源，用于控制面审计和本地请求状态。 */
    reason?: AiCancelReason,
    /** 可选的精确取消作用域；缺省时取消最近一次请求。 */
    options?: AiCancelOptions
  ) => {
    const requestManager = createAiRequestManager(requestState);
    const scopedKey = options?.scopeKey?.trim();
    if (scopedKey) {
      const scopeKey = resolveAiTaskScopeKey(scopedKey);
      requestManager.cancelRequest({ scopeKey, reason });
      preloadLogger.info('[ai] generate task cancelled', { scopeKey });
      return;
    }
    requestManager.cancelRequest({
      scopeKey: requestManager.getLatestScopeKey(),
      reason,
    });
    preloadLogger.info('[ai] generate task cancelled');
  };

  return {
    /** 等待一个统一文本任务的最终 transport 结果。 */
    executeAiTask: async (
      /** 当前任务已经组装完成的统一输入。 */
      input: AiTextTaskInput,
      /** 中文：当前请求的可选 Token 观察配置。 */
      options?: AiTaskRequestOptions
    ): Promise<AiProviderTransportResult> =>
      generateAiTaskInternal(input, {
        mode: 'wait',
        selection: resolveTaskSelection({
          taskType: resolveTaskType(input),
          ...(typeof input !== 'string' && input.selectionSnapshot
            ? { selectionSnapshot: input.selectionSnapshot }
            : {}),
        }),
        ...(options?.onTokenTelemetryChange
          ? { onTokenTelemetryChange: options.onTokenTelemetryChange }
          : {}),
        ...(options?.onCapabilityUsageEvent
          ? { onCapabilityUsageEvent: options.onCapabilityUsageEvent }
          : {}),
        ...(options?.timingPolicy
          ? { timingPolicy: options.timingPolicy }
          : {}),
      }),

    /** 执行 Embedding；保留领域结果契约，不复制公共请求生命周期。 */
    generateEmbedding: async (
      /** 中文：单条 Embedding 请求参数。 */
      input: GenerateEmbeddingInput
    ): Promise<GenerateEmbeddingResult> =>
      executeEmbeddingRequest(input, generateEmbeddingInternal),

    /** 执行一次批量 Embedding；与单条入口共享同一能力生命周期。 */
    generateEmbeddings: async (
      /** 中文：一次批量 Embedding 请求参数。 */
      input: GenerateEmbeddingsInput
    ): Promise<GenerateEmbeddingBatchResult> =>
      executeEmbeddingRequest(input, generateEmbeddingsInternal),

    /** 取消指定 requestKey 对应的活动 Embedding 请求。 */
    cancelEmbedding: async (
      /** 中文：单条或批量请求提交时提供的稳定取消键。 */
      requestKey: string
    ): Promise<boolean> => {
      const controller = embeddingRequests.get(requestKey.trim());
      if (!controller) return false;
      controller.abort();
      return true;
    },

    /** 以流式模式执行一个向业务层投递原始增量的统一文本任务。 */
    streamAiTask: (
      /** 当前任务已经组装完成的统一输入。 */
      input: AiTextTaskInput,
      /** 接收原始文本增量、fallback、完成和错误事件。 */
      onEvent: (event: AiTaskStreamEvent) => void,
      /** 中文：当前请求的可选 Token 观察配置。 */
      options?: AiTaskRequestOptions
    ): AiTaskStreamSession =>
      createAiTaskStreamSession({
        input,
        onEvent,
        onTokenTelemetryChange: options?.onTokenTelemetryChange,
        generate: (nextInput, onStreamEvent, onTokenChange) =>
          generateAiTaskInternal(nextInput, {
            mode: 'stream',
            selection: resolveTaskSelection({
              taskType: resolveTaskType(nextInput),
              ...(typeof nextInput !== 'string' && nextInput.selectionSnapshot
                ? { selectionSnapshot: nextInput.selectionSnapshot }
                : {}),
            }),
            onStreamEvent,
            ...(onTokenChange ? { onTokenTelemetryChange: onTokenChange } : {}),
            ...(options?.onCapabilityUsageEvent
              ? { onCapabilityUsageEvent: options.onCapabilityUsageEvent }
              : {}),
            ...(options?.timingPolicy
              ? { timingPolicy: options.timingPolicy }
              : {}),
          }),
        cancel: cancelAiTask,
        normalizeError: normalizeAiStreamError,
      }),

    cancelAiTask,
    getUsageSettlementState: async () => getUsageSettlementState(),
    onUsageSettlementStateChange,
    getUsageCancelState: async () => getUsageCancelState(),
    onUsageCancelStateChange,
    getEgressReportState: async () => getEgressReportState(),
    onEgressReportStateChange,
    getTokenTelemetryState: async (
      /** 可选的业务分组过滤器。 */
      filter?: AiTokenTelemetryFilter
    ) => getTokenTelemetryState(filter),
    onTokenTelemetryStateChange: (
      /** 接收快照的监听器。 */
      listener: (snapshot: AiTokenTelemetrySnapshot) => void,
      /** 可选的业务分组过滤器。 */
      filter?: AiTokenTelemetryFilter
    ) => onTokenTelemetryStateChange(listener, filter),
  };
};
