import { readAiProviderUsageFromFailure } from 'lib/ai/aiTaskFailure';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import type { AiTaskDebugLifecycle } from 'lib/debug/aiTaskDebug';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type {
  AiAnswer,
  AiError,
  AiPerformanceMetrics,
  PartialAnswer,
  PartialAnswerPersistenceOptions,
  UnifiedAiRequestInput,
} from '../../domain/ai/contracts';
import { buildQaTelemetryGroupId } from '../../domain/ai/qaTelemetryGroup';
import type { ConfigPort } from '../../domain/ports/config';
import type { LoggerPort } from '../../domain/ports/logger';
import { isCancelledError } from '../flows/ai/aiRequestErrors';
import type {
  AiTaskBusinessAdapter,
  AiTaskBusinessDebugOptions,
} from '../flows/ai/aiTaskBusinessAdapter';
import type { AiTaskBusinessDelivery } from '../flows/ai/aiTaskBusinessDelivery';
import { isAiTaskDiscardedError } from '../flows/ai/aiTaskOutcome';
import type { AiTaskRequestController } from '../flows/ai/aiTaskRequestController';
import type { AiTaskUserFacingTerminalEvent } from '../flows/ai/aiTaskUserFacingState';
import {
  type InterviewAnswerTaskInput,
  buildInterviewAnswerTaskInput,
} from '../flows/ai/buildInterviewAnswerTaskInput';
import { aiRequestConcurrencyGate } from './AiRequestConcurrencyGate';
import type { CardStrategyFactory } from './CardStrategyFactory';

/** QA Debug 中保留的领域补充信息；公共字段由 AiTaskDebugRecord 负责。 */
type QaDebugBusinessDetails = {
  /** 当前卡片的领域标识。 */
  cardId: string;
  /** 当前 QA 请求在卡片状态机中的代数。 */
  generation: number;
  /** 用户看到的原始问题文本。 */
  question: string;
  /** 卡片状态机记录的请求性能信息。 */
  performance?: AiPerformanceMetrics;
  /** QA 结果当前可渲染字段的领域快照。 */
  render: {
    hasSummary: boolean;
    hasKeyPoints: boolean;
    hasExplanation: boolean;
    summaryPreview: string;
    keyPointsPreview: string[];
    explanationPreview: string;
    explanationHasCodeBlocks: boolean;
  };
};

/** QA 业务向公共 Debug 提供的终态快照；不承担写入和生命周期提交。 */
type QaDebugState = {
  /** 交给用户展示的最终答案；失败终态可以为空。 */
  answer?: AiAnswer;
  /** 只用于 QA 领域 Debug 扩展的答案快照。 */
  businessAnswer?: AiAnswer;
  /** 本次结果是否已经交给 QA 卡片界面。 */
  displayed?: boolean;
  /** QA 业务处理或公共请求遇到的原始错误。 */
  error?: unknown;
  /** QA 需要覆盖公共推导时使用的终态生命周期。 */
  lifecycle?: AiTaskDebugLifecycle;
  /** 卡片状态机最终记录的性能信息。 */
  performance?: AiPerformanceMetrics;
};

/** 生成 QA 专属 Debug 扩展，不重复记录 Provider、token 或公共生命周期。 */
const buildQaDebugBusinessDetails = (input: {
  /** 当前卡片领域标识。 */
  cardId: string;
  /** 当前卡片状态机代数。 */
  generation: number;
  /** 用户原始问题。 */
  question: string;
  answer: AiAnswer;
  performance?: AiPerformanceMetrics;
}): QaDebugBusinessDetails => ({
  cardId: input.cardId,
  generation: input.generation,
  question: input.question,
  performance: input.performance,
  render: {
    hasSummary: (input.answer.summary?.trim()?.length ?? 0) > 0,
    hasKeyPoints: (input.answer.keyPoints?.length ?? 0) > 0,
    hasExplanation: (input.answer.explanation?.trim()?.length ?? 0) > 0,
    summaryPreview: input.answer.summary?.slice(0, 200) ?? '',
    keyPointsPreview: (input.answer.keyPoints ?? []).slice(0, 10),
    explanationPreview: input.answer.explanation?.slice(0, 500) ?? '',
    explanationHasCodeBlocks: /```/.test(input.answer.explanation ?? ''),
  },
});

/** 中文：判断一次 QA 代数是否仍可启动正常 transport。 */
const isAiGenerationActive = (
  /** 中文：当前 QA 使用的通用请求控制器。 */
  requestController: AiTaskRequestController,
  /** 中文：本次请求的代数。 */
  generation: number
): boolean => requestController.isGenerationActive(generation);

/** 中文：把公共流交付统计转换为 QA 既有的终态性能字段。 */
const buildQaStreamPerformance = (input: {
  /** 中文：本次请求从开始到终态的总耗时，单位为毫秒。 */
  totalDurationMs: number;
  /** 中文：仅在没有公共统计时使用的低频兼容信息；不保存流式正文。 */
  stream?: {
    firstDeltaAt?: number;
    lastDeltaAt?: number;
    deltaCount: number;
    phase: 'streaming' | 'fallback_batch';
  };
  /** 中文：公共调度器按请求生成的原始/页面交付统计。 */
  deliveryStats?: AiStreamDeliveryStats;
}): AiPerformanceMetrics => {
  const stream = input.stream ?? {
    firstDeltaAt: undefined,
    lastDeltaAt: input.deliveryStats?.lastDeltaAt,
    deltaCount: input.deliveryStats?.rawDeltaCount ?? 0,
    phase: 'streaming' as const,
  };
  const firstTokenLatencyMs =
    input.deliveryStats?.firstDeliveryLatencyMs ?? stream.firstDeltaAt;
  const lastDeltaAt = input.deliveryStats?.lastDeltaAt ?? stream.lastDeltaAt;
  return {
    totalDurationMs: input.totalDurationMs,
    ...(firstTokenLatencyMs !== undefined ? { firstTokenLatencyMs } : {}),
    ...(lastDeltaAt !== undefined ? { lastDeltaAt } : {}),
    streamDeltaCount:
      input.deliveryStats?.deliveredSnapshotCount ?? stream.deltaCount,
    streamFallbackOccurred:
      input.deliveryStats?.fallbackOccurred ??
      stream.phase === 'fallback_batch',
  };
};

/** 中文：把 TaskSpec 恢复的 QA 结果投影为取消/失败持久化需要的部分答案。 */
const toPartialAnswer = (answer: AiAnswer): PartialAnswer => ({
  summary: answer.summary,
  keyPoints: [...answer.keyPoints],
  explanation: answer.explanation,
  reasoning: answer.reasoning ?? '',
  fieldStatus: {
    summary: answer.summary.trim() ? 'done' : 'pending',
    keyPoints: answer.keyPoints.some(point => point.trim())
      ? 'done'
      : 'pending',
    explanation: answer.explanation.trim() ? 'done' : 'pending',
    reasoning: answer.reasoning?.trim() ? 'done' : 'pending',
  },
});

/** 面试问答应用服务的输入；只描述问答业务，不承载 Provider 传输细节。 */
export interface InterviewAnswerInput {
  /** 请求来源：实时面试或复盘面试。 */
  source: 'interview' | 'replay';
  /** 用户当前提出的问题文本。 */
  question: string;
  /** 需要更新的面试卡片 ID。 */
  cardId?: string;
  /** 可选的多模态问答输入。 */
  aiInput?: import('lib/ai/types').AiQuestionInput;
  /** 可供模型引用的文本或图片证据。 */
  evidence?: Array<{ type: 'text' | 'image'; value: string }>;
  /** 复盘会话 ID。 */
  sessionId?: string;
  /** 上层业务请求 ID。 */
  requestId?: string;
  /** 上层主动取消请求的信号。 */
  abortSignal?: AbortSignal;
  /** 中文：自动语音问题在并发满载时排队，不能丢弃已定稿问题。 */
  queueIfAtCapacity?: boolean;
  /** 当前请求对应的通用生命周期控制器；结果正文由 Presentation Store 提供。 */
  requestController: AiTaskRequestController;
}

/** 面试问答业务应用服务；负责问答状态、展示和持久化，不选择 Provider。 */
export class InterviewAnswerApplicationService {
  private requestIdCounter = 0;
  /** 中文：复用统一执行端口的公共业务适配器；不承担 QA 状态机。 */
  private readonly aiTaskBusinessAdapter: AiTaskBusinessAdapter;

  public static resetInFlightForTest(): void {
    aiRequestConcurrencyGate.resetForTest();
  }

  constructor(
    /** 中文：统一业务适配器；封装输入准备、Provider 执行和结果交付。 */
    aiTaskBusinessAdapter: AiTaskBusinessAdapter,
    private logger: LoggerPort,
    private config: ConfigPort,
    private cardStrategyFactory: CardStrategyFactory,
    /** 中文：运行时上下文更新入口；业务服务不持有通用编排器。 */
    private readonly updateMemoryDepsHandler: (
      memoryProvider: MemoryProvider,
      contextAssembler: ContextAssembler
    ) => void = () => undefined
  ) {
    this.aiTaskBusinessAdapter = aiTaskBusinessAdapter;
  }

  public updateMemoryDeps(
    memoryProvider: MemoryProvider,
    contextAssembler: ContextAssembler
  ): void {
    this.updateMemoryDepsHandler(memoryProvider, contextAssembler);
  }

  private toAiError(error: unknown): AiError {
    // Handle timeout errors
    if (this.isAiTimeoutError(error)) {
      return {
        type: 'timeout',
        phase: error.timeoutPhase,
      };
    }

    // Handle cancelled errors
    if (isCancelledError(error)) {
      return { type: 'cancelled' };
    }

    // Handle AppError with code
    if (typeof error === 'object' && error !== null) {
      const code = (error as { code?: string }).code;
      const message = (error as { message?: string }).message;

      if (typeof code === 'string') {
        switch (code) {
          case 'provider_not_configured':
          case 'provider_source_not_selected':
            return {
              type: 'provider',
              code,
              message: message || 'Provider not configured',
            };
          case 'permission_denied':
            return {
              type: 'provider',
              message: message || 'Permission denied',
            };
          case 'invalid_ai_result':
            return {
              type: 'validation',
              message: message || 'Invalid AI result',
            };
          case 'timeout':
            return { type: 'timeout' };
          case 'fatal':
            return {
              type: 'provider',
              code: 'fatal',
              message: message || 'Fatal error',
            };
          case 'retryable':
            return { type: 'network', message };
          default:
            return { type: 'provider', message: message || code };
        }
      }
    }

    return { type: 'network', message: String(error) };
  }

  private isAiTimeoutError(error: unknown): error is {
    timeoutPhase: 'first_token' | 'total' | 'idle' | 'hard_deadline';
  } {
    return (
      typeof error === 'object' && error !== null && 'timeoutPhase' in error
    );
  }

  private resolveConcurrencyScope(input: InterviewAnswerInput): string {
    return input.source;
  }

  private resolveMaxConcurrentRequests(): number {
    const raw = this.config.getMaxConcurrentRequests();
    if (!Number.isFinite(raw) || raw <= 0) {
      return Number.MAX_SAFE_INTEGER;
    }
    return Math.floor(raw);
  }

  private resolveInputImages(
    aiInput?: import('lib/ai/types').AiQuestionInput
  ): string[] | undefined {
    if (!aiInput?.inputEvidence?.length) {
      return undefined;
    }
    const refs = aiInput.inputEvidence
      .filter(
        (
          evidence
        ): evidence is import('lib/ai/types').AiQuestionImageEvidence =>
          evidence.kind === 'image' &&
          typeof evidence.imageRef === 'string' &&
          evidence.imageRef.trim().length > 0
      )
      .map(evidence => evidence.imageRef.trim());
    if (refs.length === 0) {
      return undefined;
    }
    return [...new Set(refs)];
  }

  async execute(input: InterviewAnswerInput): Promise<void> {
    // requestController MUST be provided via input (no fallback to constructor)
    const requestController = input.requestController;
    if (!requestController) {
      this.logger.warn('execute.failed', {
        reason: 'no_request_controller_provided_in_input',
      });
      throw new Error('requestController is required in execute input');
    }

    // Track request start time for total duration calculation
    const requestStartTime = Date.now();

    // Generate requestId
    this.requestIdCounter += 1;
    const requestIdNumber = this.requestIdCounter;
    const requestId = String(requestIdNumber);
    const concurrencyScope = this.resolveConcurrencyScope(input);
    const maxConcurrent = this.resolveMaxConcurrentRequests();
    const activeBeforeAcquire =
      aiRequestConcurrencyGate.getActiveCount(concurrencyScope);
    const concurrencyLease = input.queueIfAtCapacity
      ? input.abortSignal
        ? await aiRequestConcurrencyGate.acquire(
            concurrencyScope,
            maxConcurrent,
            input.abortSignal
          )
        : await aiRequestConcurrencyGate.acquire(
            concurrencyScope,
            maxConcurrent
          )
      : aiRequestConcurrencyGate.tryAcquire(concurrencyScope, maxConcurrent);
    if (!concurrencyLease) {
      if (input.abortSignal?.aborted) return;
      this.logger.warn('request.rejected', {
        reason: 'max_concurrency_exceeded',
        source: input.source,
        scope: concurrencyScope,
        maxConcurrent,
        active: activeBeforeAcquire,
      });
      return;
    }
    if (concurrencyLease.queued) {
      this.logger.info('request.queued', {
        source: input.source,
        scope: concurrencyScope,
        maxConcurrent,
      });
    }

    try {
      if (input.abortSignal?.aborted) return;
      // 1. Get CardStrategy based on source
      const cardStrategy = this.cardStrategyFactory.create(input.source);

      // 2. Resolve card
      const unifiedInput: UnifiedAiRequestInput = {
        question: input.question,
        cardId: input.cardId,
        evidence: input.evidence?.map(e => {
          if (e.type === 'image') {
            return {
              kind: 'image' as const,
              mime: 'image/png',
              source: 'upload' as const,
              ref: e.value,
            };
          }
          return {
            kind: 'file_text' as const,
            mime: 'text/plain',
            text: e.value,
          };
        }),
        source: input.source,
        sessionId: input.sessionId,
        requestId: requestId,
      };

      const cardId = await cardStrategy.resolveCardId(unifiedInput);
      if (input.abortSignal?.aborted) return;
      const qaTelemetryGroupId = buildQaTelemetryGroupId({
        cardId,
        sessionId: input.sessionId,
        requestId,
      });
      // 3. Start request
      const inputImages = this.resolveInputImages(input.aiInput);
      const startResult = requestController.start({
        scope: {
          ...(input.sessionId ? { sessionId: input.sessionId } : {}),
          taskType: 'interview-answer',
          target: 'card',
          ...(cardId ? { cardId } : {}),
          requestId,
        },
        question: input.question,
        ...(inputImages ? { inputImages } : {}),
      });
      // 中文：兼容可拒绝启动的注入控制器；启动失败必须在边界安全返回，不能解构空值。
      if (!startResult) {
        this.logger.warn('request.rejected', { reason: 'state_not_idle' });
        return;
      }
      const { generation } = startResult;
      /** 中文：业务只提供重试参数，消息中心由公共终态桥接器统一消费。 */
      const notificationContext = {
        retryContext: {
          kind: 'ai_request' as const,
          question: input.question,
          cardId,
          requestId,
          generation,
          source: input.source,
          ...(input.sessionId ? { sessionId: input.sessionId } : {}),
        },
      };

      /**
       * 中文：取消发生在 Provider transport 启动前时，没有流终态回调可以负责收口。
       * 仅允许当前代数且没有答案的 stopped 状态回到 idle，避免覆盖新请求或 partial。
       */
      const resetCancelledBeforeTransport = (): void => {
        if (!requestController.isCurrentGeneration(generation)) {
          return;
        }
        const state = requestController.getState();
        const snapshot = requestController.getPresentationSnapshot();
        if (
          state.status === 'stopped' &&
          !snapshot?.result &&
          !snapshot?.rawText.trim()
        ) {
          requestController.reset();
        }
      };

      // 4. Begin streaming
      if (!requestController.markStreaming(generation)) {
        this.logger.warn('request.rejected', {
          reason: 'failed_to_begin_streaming',
        });
        return;
      }

      if (!isAiGenerationActive(requestController, generation)) {
        resetCancelledBeforeTransport();
        return;
      }

      // Setup stream callbacks
      /** 公共层丢弃旧请求后，禁止继续进入成功结束日志。 */
      let discarded = false;
      /** 当前 QA 请求仍允许更新状态的本地代数检查。 */
      const canCommit = (): boolean =>
        !discarded && requestController.isCurrentGeneration(generation);
      /** 中文：取消后 stopped 仍可等待 partial，但禁止启动新的 Provider transport。 */
      const canStartTransport = (): boolean =>
        !discarded && isAiGenerationActive(requestController, generation);
      /** 通过业务交付对象携带提交身份，Provider 细节不进入卡片策略。 */
      const saveAnswer = (
        targetCardId: string,
        answer: AiAnswer,
        performance: AiPerformanceMetrics,
        /** 中文：当前 AI 结果交付携带的版本身份。 */
        commitContext?: AiTaskBusinessDelivery<AiAnswer>['commitContext']
      ): Promise<void> => {
        // 中文：sessionId 在请求开始时已固定；不从页面当前选择重新解析。
        if (input.sessionId) {
          return cardStrategy.saveAnswer(
            targetCardId,
            answer,
            performance,
            commitContext,
            input.sessionId
          );
        }
        return commitContext
          ? cardStrategy.saveAnswer(
              targetCardId,
              answer,
              performance,
              commitContext
            )
          : cardStrategy.saveAnswer(targetCardId, answer, performance);
      };
      /** 仅在存在公共提交身份时向部分结果持久化传递版本保护参数。 */
      const savePartial = (
        targetCardId: string,
        partial: PartialAnswer,
        performance: AiPerformanceMetrics,
        options: PartialAnswerPersistenceOptions,
        /** 中文：当前 AI partial 交付携带的版本身份。 */
        commitContext?: AiTaskBusinessDelivery<AiAnswer>['commitContext']
      ): Promise<void> => {
        // 中文：partial 与完整结果共享同一份请求目标，避免取消后写错会话。
        if (input.sessionId) {
          return cardStrategy.savePartial(
            targetCardId,
            partial,
            performance,
            options,
            commitContext,
            input.sessionId
          );
        }
        return commitContext
          ? cardStrategy.savePartial(
              targetCardId,
              partial,
              performance,
              options,
              commitContext
            )
          : cardStrategy.savePartial(
              targetCardId,
              partial,
              performance,
              options
            );
      };
      /** 中文：公共流调度器在终态回传的统计；不在 QA 层逐增量计数。 */
      let streamDeliveryStats: AiStreamDeliveryStats | undefined;
      const streamCallbacks = {
        onComplete: async (
          /** 中文：TaskSpec 已解释的完整或 partial QA 结果。 */
          answer: AiAnswer,
          gen: number,
          /** 中文：当前终态唯一业务交付对象；保存和 Debug 共用同一收口。 */
          delivery: AiTaskBusinessDelivery<AiAnswer>
        ) => {
          if (!requestController.isCurrentGeneration(gen)) {
            const state = requestController.getState();
            const currentGen =
              state.status === 'idle' ? 'N/A' : state.generation;
            this.logger.warn('callback.ignored', {
              reason: 'generation_mismatch',
              callback: 'onComplete',
              gen,
              currentGen,
            });
            captureQaDebugState({
              answer,
              displayed: false,
              lifecycle: 'discarded',
            });
            return;
          }
          if (!canCommit()) {
            captureQaDebugState({
              answer,
              displayed: false,
              lifecycle: 'discarded',
            });
            return;
          }
          // 中文：在公共交付完成前计算 QA 展示性能，避免业务层逐增量计时。
          const actualDuration = Date.now() - requestStartTime;
          const performance: AiPerformanceMetrics = buildQaStreamPerformance({
            totalDurationMs: actualDuration,
            deliveryStats: streamDeliveryStats,
          });
          const answerWithPerformance = {
            ...answer,
            ...(contextUsage ? { contextUsage } : {}),
            ...(inputImages ? { inputImages } : {}),
            ...(preparedTaskInput?.memorySearchStatus
              ? { memorySearchStatus: preparedTaskInput.memorySearchStatus }
              : {}),
            performance,
          };
          let persisted = false;
          const persistAnswer = async (): Promise<boolean> => {
            try {
              await saveAnswer(
                cardId,
                answerWithPerformance,
                performance,
                delivery.commitContext
              );
              persisted = true;
            } catch (error) {
              this.logger.error('cardStrategy.saveAnswer.failed', {
                cardId,
                error,
              });
            }
            return persisted;
          };
          captureQaDebugState({
            answer: answerWithPerformance,
            businessAnswer: answerWithPerformance,
            displayed: true,
            lifecycle:
              answerWithPerformance.quality?.state === 'partial'
                ? 'partial'
                : 'completed',
            performance,
          });
          const terminalEvent = await completeDelivery(delivery, {
            persist: persistAnswer,
            /** 中文：由公共 Delivery 把 QA 补齐的性能字段并入唯一终态快照。 */
            presentation: { result: answerWithPerformance },
          });
          return terminalEvent;
        },
      };

      let preparedTaskInput: InterviewAnswerTaskInput | undefined;
      let contextUsage: import('lib/ai/taskSpecs/interviewContextUsage').InterviewContextUsage | undefined;
      const taskSpec = createInterviewAnswerTaskSpec();
      /** 中文：当前 TaskRunner 终态交给 QA 后持有的唯一业务交付对象。 */
      let delivery: AiTaskBusinessDelivery<AiAnswer> | undefined;
      /** 中文：只有完整结果完成业务收口后才记录成功结束日志。 */
      let requestSucceeded = false;
      /** 中文：QA 只捕获领域 Debug 所需快照，公共写入由交付执行器绑定。 */
      let qaDebugState: QaDebugState = {};
      /** 中文：同一 QA 终态只接受第一次领域快照，保持原有分支优先级。 */
      let qaDebugStateCaptured = false;
      const captureQaDebugState = (state: QaDebugState): void => {
        if (qaDebugStateCaptured) return;
        qaDebugStateCaptured = true;
        qaDebugState = state;
      };
      /** 中文：公共 Delivery 完成后只在这里把唯一终态投影到 QA 页面控制器。 */
      const applyTerminalEvent = (
        /** 中文：公共 Delivery 已确认的唯一用户可见终态。 */
        event: AiTaskUserFacingTerminalEvent,
        /** 中文：页面错误展示所需的领域错误；公共事件没有时使用错误信封。 */
        error?: unknown
      ): boolean => {
        if (event.status === 'discarded') {
          discarded = true;
        }
        const applied = requestController.applyTerminalEvent(
          event,
          generation,
          error
        );
        if (!applied && !discarded) {
          this.logger.warn('request_controller.terminal_projection_ignored', {
            generation,
            status: event.status,
          });
        }
        return applied;
      };
      /** 中文：所有 QA 终态统一先由公共 Delivery 收口，再投影到页面状态机。 */
      const completeDelivery = async (
        /** 中文：当前任务唯一业务交付对象。 */
        currentDelivery: AiTaskBusinessDelivery<AiAnswer>,
        /** 中文：可选的领域持久化决定，由公共层执行一次。 */
        decision?: Parameters<AiTaskBusinessDelivery<AiAnswer>['complete']>[0],
        /** 中文：仅供页面错误展示的领域错误，不参与公共终态判断。 */
        error?: unknown
      ): Promise<AiTaskUserFacingTerminalEvent> => {
        const event = await currentDelivery.complete(decision);
        applyTerminalEvent(event, error);
        return event;
      };
      const qaDebug: AiTaskBusinessDebugOptions<AiAnswer> = {
        result: ({ outcome }) => {
          if (qaDebugState.answer) return qaDebugState.answer;
          return outcome.status === 'complete' || outcome.status === 'partial'
            ? outcome.result
            : undefined;
        },
        quality: ({ outcome }) =>
          qaDebugState.answer?.quality ??
          (outcome.status === 'complete' || outcome.status === 'partial'
            ? outcome.quality
            : undefined),
        qualityDiagnostics: ({ outcome }) =>
          qaDebugState.answer?.qualityDiagnostics ??
          (outcome.status === 'complete' || outcome.status === 'partial'
            ? outcome.diagnostics
            : undefined),
        error: () => qaDebugState.error,
        lifecycle: () => qaDebugState.lifecycle,
        displayed: outcome =>
          qaDebugState.displayed ??
          (outcome.status === 'complete' || outcome.status === 'partial'),
        business: ({ outcome }) => {
          const fallbackAnswer =
            outcome.status === 'complete' || outcome.status === 'partial'
              ? outcome.result
              : { summary: '', keyPoints: [], explanation: '' };
          return buildQaDebugBusinessDetails({
            cardId,
            generation,
            question: input.question,
            answer:
              qaDebugState.businessAnswer ??
              qaDebugState.answer ??
              fallbackAnswer,
            performance: qaDebugState.performance,
          });
        },
      };
      /** 中文：从公共 partial Outcome 投影 QA 展示和领域部分持久化。 */
      const completePartialDelivery = async (
        /** 中文：公共 TaskRunner 已确认的可恢复部分结果。 */
        currentDelivery: AiTaskBusinessDelivery<AiAnswer>,
        /** 中文：仅真实中断时携带原因；正常结束的内容缺失没有错误。 */
        error?: unknown
      ): Promise<AiTaskUserFacingTerminalEvent> => {
        if (currentDelivery.outcome.status !== 'partial') {
          throw new Error('qa_partial_delivery_requires_partial_outcome');
        }
        const actualDuration = Date.now() - requestStartTime;
        const performanceOverride = buildQaStreamPerformance({
          totalDurationMs: actualDuration,
          deliveryStats: streamDeliveryStats,
        });
        const state = requestController.getState();
        const targetCardId =
          state.status === 'idle' ? cardId : (state.cardId ?? cardId);
        const partialResult = currentDelivery.outcome.result;
        const answerForDebug: AiAnswer = {
          ...partialResult,
          ...(preparedTaskInput?.memorySearchStatus
            ? { memorySearchStatus: preparedTaskInput.memorySearchStatus }
            : {}),
          performance: performanceOverride,
        };
        const providerUsage = readAiProviderUsageFromFailure(error);
        if (providerUsage && !answerForDebug.usage) {
          answerForDebug.usage = providerUsage;
        }
        const partialPersistenceOptions: PartialAnswerPersistenceOptions = {
          ...(contextUsage ? { contextUsage } : {}),
          ...(answerForDebug.usage ? { usage: answerForDebug.usage } : {}),
          ...((answerForDebug.inputImages ?? inputImages)
            ? {
                inputImages: answerForDebug.inputImages ?? inputImages,
              }
            : {}),
          ...(answerForDebug.provider
            ? { provider: answerForDebug.provider }
            : {}),
          ...(answerForDebug.model ? { model: answerForDebug.model } : {}),
          ...(preparedTaskInput?.memorySearchStatus
            ? { memorySearchStatus: preparedTaskInput.memorySearchStatus }
            : {}),
        };
        captureQaDebugState({
          answer: answerForDebug,
          businessAnswer: answerForDebug,
          displayed: true,
          error,
          performance: performanceOverride,
        });

        const partialAnswer = toPartialAnswer(partialResult);
        const persistPartial =
          targetCardId && canCommit()
            ? async (): Promise<boolean> => {
                try {
                  await savePartial(
                    targetCardId,
                    partialAnswer,
                    performanceOverride,
                    partialPersistenceOptions,
                    currentDelivery.commitContext
                  );
                  return true;
                } catch (saveError) {
                  this.logger.error('cardStrategy.savePartial.failed', {
                    cardId: targetCardId,
                    error: saveError,
                  });
                  return false;
                }
              }
            : undefined;
        const terminalEvent = await completeDelivery(
          currentDelivery,
          {
            ...(persistPartial ? { persist: persistPartial } : {}),
            /** 中文：partial 结果及性能/usage 由公共 Delivery 一次性发布。 */
            presentation: { result: answerForDebug },
          },
          error
        );
        if (terminalEvent.status !== 'discarded') {
          this.logger.info('ai.request.partial', { cardId, generation });
        }
        return terminalEvent;
      };

      /** 中文：流式终态和启动异常共用公共 Delivery 的唯一错误收口。 */
      const handleExecutionError = async (error: unknown): Promise<void> => {
        if (isAiTaskDiscardedError(error)) {
          discarded = true;
          this.logger.info('ai.request.discarded', {
            reason: error.reason,
            scopeKey: error.scopeKey,
            requestId: error.requestId,
          });
          return;
        }
        if (preparedTaskInput) {
          const requestEndMeta = {
            ...preparedTaskInput.requestLogBase,
            durationMs: Date.now() - requestStartTime,
          };
          if (this.isAiTimeoutError(error)) {
            this.logger.warn('ai.request.timeout', {
              ...requestEndMeta,
              status: 'timeout',
            });
          } else if (isCancelledError(error)) {
            this.logger.info('ai.request.cancelled', {
              ...requestEndMeta,
              status: 'cancelled',
            });
          } else {
            this.logger.error('ai.request.error', {
              ...requestEndMeta,
              status: 'error',
            });
          }
        }
        const aiError = this.toAiError(error);

        if (delivery?.outcome.status === 'partial') {
          await completePartialDelivery(delivery, error);
          return;
        }

        const providerUsage = readAiProviderUsageFromFailure(error);
        const currentState = requestController.getState();
        const stateCardId =
          currentState.status === 'idle' ? undefined : currentState.cardId;
        const shouldPersistUsage =
          delivery !== undefined &&
          providerUsage !== undefined &&
          stateCardId !== undefined &&
          aiError.type !== 'cancelled' &&
          canCommit();
        let decision: Parameters<
          AiTaskBusinessDelivery<AiAnswer>['complete']
        >[0];
        if (shouldPersistUsage) {
          const emptyAnswer: AiAnswer = {
            summary: '',
            keyPoints: [],
            explanation: '',
            usage: providerUsage,
          };
          const usagePerformance: AiPerformanceMetrics = {
            totalDurationMs: Date.now() - requestStartTime,
            streamDeltaCount: 0,
            streamFallbackOccurred: false,
          };
          captureQaDebugState({
            businessAnswer: emptyAnswer,
            displayed: false,
            error,
            performance: usagePerformance,
          });
          decision = {
            persist: async (): Promise<boolean> => {
              try {
                await saveAnswer(
                  stateCardId,
                  emptyAnswer,
                  usagePerformance,
                  delivery?.commitContext
                );
                return true;
              } catch (saveError) {
                this.logger.error('cardStrategy.saveAnswer.failed', {
                  cardId: stateCardId,
                  error: saveError,
                });
                return false;
              }
            },
            persistFailedOutcomeMetadata: true,
          };
        } else {
          captureQaDebugState({
            displayed: false,
            error,
            lifecycle: aiError.type === 'cancelled' ? 'cancelled' : undefined,
          });
        }

        if (delivery) {
          const failureOverride =
            delivery.outcome.status === 'complete' &&
            aiError.type !== 'cancelled'
              ? { error, origin: 'delivery' as const }
              : undefined;
          const terminalEvent = await completeDelivery(
            delivery,
            failureOverride ? { ...decision, failureOverride } : decision,
            aiError
          );
          if (terminalEvent.status === 'cancelled') {
            this.logger.info('ai.request.cancelled', { cardId, generation });
          }
          return;
        }

        // 中文：尚未形成 Delivery 时也走公共失败入口，再把同一事件投影到页面。
        const terminalEvent = this.aiTaskBusinessAdapter.reportFailure({
          taskType: 'interview-answer',
          requestId: requestIdNumber,
          ...(input.sessionId ? { sessionId: input.sessionId } : {}),
          target: 'card',
          cardId,
          error,
          fallbackOrigin: 'provider',
          requestContext: {
            taskType: 'interview-answer',
            ...(preparedTaskInput?.structuredInput.requestMeta ?? {}),
          },
          notificationContext,
        });
        if (terminalEvent) {
          applyTerminalEvent(terminalEvent, aiError);
        }
      };
      try {
        // 先在统一 TaskRunner 内完成 QA 的上下文组装，再明确进入流式交付入口。
        preparedTaskInput = await this.aiTaskBusinessAdapter.prepareTaskInput({
          prepareInput: async taskDeps => {
            const prepared = await buildInterviewAnswerTaskInput(
              taskDeps,
              input.question,
              input.aiInput
            );
            taskDeps.logger.info('ai.request.start', {
              ...prepared.requestLogBase,
              status: 'start',
            });
            return prepared;
          },
          requestId: requestIdNumber,
          cardId,
          groupId: qaTelemetryGroupId,
          sessionId: input.sessionId,
        });
        if (!canStartTransport()) {
          resetCancelledBeforeTransport();
          return;
        }
        const streamSession = this.aiTaskBusinessAdapter.executeStreamTask({
          input: preparedTaskInput.structuredInput,
          spec: taskSpec,
          requestId: requestIdNumber,
          cardId,
          groupId: qaTelemetryGroupId,
          sessionId: input.sessionId,
          presentationTarget: 'card',
          notificationContext,
          onPreparedInput: requestInput => {
            contextUsage = requestInput.contextUsage;
            if (!preparedTaskInput) {
              return;
            }
            const promptDigestMeta = preparedTaskInput.buildPromptDigestMeta({
              promptLength: preparedTaskInput.prompt.length,
              longTermBlockCount: preparedTaskInput.longTermBlockCount,
            });
            this.logger.debug('ai.prompt.digest.start', promptDigestMeta);
            this.logger.debug('ai.prompt', {
              prompt: preparedTaskInput.prompt,
              taskType: requestInput.requestMeta?.taskType,
            });
          },
          onStreamDeliveryStats: stats => {
            streamDeliveryStats = stats;
          },
          debug: qaDebug,
          handler: {
            handle: async currentDelivery => {
              delivery = currentDelivery;
              try {
                if (currentDelivery.outcome.status === 'failed') {
                  await handleExecutionError(currentDelivery.outcome.error);
                  return;
                }
                if (currentDelivery.outcome.status === 'partial') {
                  if (currentDelivery.outcome.cause !== undefined) {
                    await handleExecutionError(currentDelivery.outcome.cause);
                  } else {
                    // 中文：内容完整度不是请求错误，复用唯一部分结果交付。
                    await completePartialDelivery(currentDelivery);
                  }
                  return;
                }
                const completionEvent = await streamCallbacks.onComplete(
                  currentDelivery.outcome.result,
                  generation,
                  currentDelivery
                );
                if (
                  !discarded &&
                  (completionEvent?.status === 'completed' ||
                    completionEvent?.status === 'partial')
                ) {
                  requestSucceeded = true;
                }
              } catch (error) {
                await handleExecutionError(error);
              }
            },
          },
          onDiscarded: outcome => {
            discarded = true;
            this.logger.info('ai.request.discarded', {
              reason: outcome.reason,
              scopeKey: outcome.scopeKey,
              requestId: outcome.requestId,
            });
          },
        });
        await streamSession.completion;
        if (!discarded && requestSucceeded && preparedTaskInput) {
          this.logger.info('ai.request.end', {
            ...preparedTaskInput.requestLogBase,
            durationMs: Date.now() - requestStartTime,
            status: 'success',
          });
        }
      } catch (error) {
        await handleExecutionError(error);
      }
    } finally {
      concurrencyLease.release();
    }
  }
}
