import type { AiQuestionInput } from 'lib/ai/types';
// interviewAiCoordinator manages AI request and reset flows.
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import { buildInterviewAnswerRequestMeta } from '../../../flows/ai/aiRequestMeta';
import { cancelUnifiedAiRequest } from '../../../flows/ai/cancelUnifiedAiRequest';

import type { AiAnswerState } from '../../../../domain/ai/contracts';
import type { InterviewAnswerApplicationService } from '../../../ai/InterviewAnswerApplicationService';
import { toAiAnswerStateView } from '../../../flows/ai/aiTaskAnswerView';
import type { AiTaskRequestController } from '../../../flows/ai/aiTaskRequestController';
import type { InterviewProductStatus } from '../../../types/InterviewApplicationTypes';
import type { AiRetryContext } from '../../../types/InterviewApplicationTypes';
import type { InterviewStrategyManager } from '../../strategy/interviewStrategyManager';
import type { InterviewAiRequestState } from './interviewAiRequestState';
import type { InterviewAiSnapshotService } from './interviewAiSnapshotService';

/** 中文：单次 Live QA 请求的生命周期、取消和异步清理上下文。 */
type ActiveAiRequest = {
  /** 中文：本次请求的调用顺序。 */
  invocation: number;
  /** 中文：本次请求唯一使用的生命周期控制器。 */
  controller: AiTaskRequestController;
  /** 中文：请求开始时固定的会话 ID。 */
  sessionId?: string;
  /** 中文：请求开始时固定的卡片 ID。 */
  cardId?: string;
  /** 中文：动态控制器的低频订阅解除函数。 */
  unsubscribe?: () => void;
};

export type AiCoordinatorDeps = {
  aiFacade: AiServiceFacade;
  requestController: AiTaskRequestController;
  /** 中文：为每一次 Live QA 请求创建独立的生命周期控制器。 */
  createRequestController?: () => AiTaskRequestController;
  /** 中文：读取会话门面当前投影的最新请求控制器。 */
  getLatestRequestController?: () => AiTaskRequestController;
  /** 中文：一次 Live QA 请求结束后释放其控制器的聚合追踪。 */
  releaseRequestController?: (controller: AiTaskRequestController) => void;
  strategyManager: InterviewStrategyManager;
  logger: Logger;
  notify: () => void;
  setProductStatusOverride: (status?: InterviewProductStatus) => void;
  resetAutoTriggeredFinal: () => void;
  memoryProvider: MemoryProvider;
  contextAssembler: ContextAssembler;
  interviewCardRepository: InterviewCardRepository;
  snapshotService: InterviewAiSnapshotService;
  requestState: InterviewAiRequestState;
  getInterviewContext?: () => { enabled: boolean; promptContext?: string };
  /** Use case for generating answers */
  interviewAnswerApplicationService: InterviewAnswerApplicationService;
  /** For testing: subscribe synchronously instead of using setTimeout */
  syncSubscribe?: boolean;
};

/**
 * Coordinates AI request lifecycle and resets.
 * Uses the generic request controller for low-frequency lifecycle management.
 */
export class InterviewAiCoordinator {
  private readonly aiFacade: AiServiceFacade;
  private readonly requestController: AiTaskRequestController;
  /** 中文：请求级控制器工厂；缺省回退到旧的单控制器兼容路径。 */
  private readonly createRequestController: () => AiTaskRequestController;
  /** 中文：动态读取最新请求控制器，避免旧基线覆盖会话当前状态。 */
  private readonly getLatestRequestController: () => AiTaskRequestController;
  /** 中文：请求完成后释放控制器的回调；仅影响聚合生命周期追踪。 */
  private readonly releaseRequestController: (
    controller: AiTaskRequestController
  ) => void;
  private readonly strategyManager: InterviewStrategyManager;
  private readonly logger: Logger;
  private readonly notify: () => void;
  private readonly setProductStatusOverride: (
    status?: InterviewProductStatus
  ) => void;
  private readonly resetAutoTriggeredFinal: () => void;
  private contextAssembler: ContextAssembler;
  private memoryProvider: MemoryProvider;
  private readonly interviewCardRepository: InterviewCardRepository;
  private readonly snapshotService: InterviewAiSnapshotService;
  private readonly requestState: InterviewAiRequestState;
  private readonly getInterviewContext?: () => {
    enabled: boolean;
    promptContext?: string;
  };
  private readonly interviewAnswerApplicationService: InterviewAnswerApplicationService;
  /** 中文：一次 Live QA 请求的独立控制器与固定取消上下文。 */
  private readonly activeRequests = new Map<number, ActiveAiRequest>();
  /** 中文：当前 handleAiRequest 调用代数，避免旧调用清理新调用的会话绑定。 */
  private activeRequestInvocation = 0;

  constructor(deps: AiCoordinatorDeps) {
    this.aiFacade = deps.aiFacade;
    this.requestController = deps.requestController;
    this.createRequestController =
      deps.createRequestController ?? (() => this.requestController);
    this.getLatestRequestController =
      deps.getLatestRequestController ?? (() => this.requestController);
    this.releaseRequestController =
      deps.releaseRequestController ?? (() => undefined);
    this.strategyManager = deps.strategyManager;
    this.logger = deps.logger;
    this.notify = deps.notify;
    this.setProductStatusOverride = deps.setProductStatusOverride;
    this.resetAutoTriggeredFinal = deps.resetAutoTriggeredFinal;
    this.memoryProvider = deps.memoryProvider;
    this.contextAssembler = deps.contextAssembler;
    this.interviewCardRepository = deps.interviewCardRepository;
    this.snapshotService = deps.snapshotService;
    this.requestState = deps.requestState;
    this.getInterviewContext = deps.getInterviewContext;
    this.interviewAnswerApplicationService =
      deps.interviewAnswerApplicationService;

    // 中文：只订阅通用控制器低频生命周期，不订阅 Presentation Store 的增量正文。
    if (deps.syncSubscribe) {
      // Synchronous subscription for testing
      this.requestController.subscribe(state => {
        this.handleStateChange(
          toAiAnswerStateView(
            state,
            this.requestController.getPresentationSnapshot()
          )
        );
      });
    } else {
      // Defer to next tick to ensure coordinator is fully initialized
      setTimeout(() => {
        this.requestController.subscribe(state => {
          this.handleStateChange(
            toAiAnswerStateView(
              state,
              this.requestController.getPresentationSnapshot()
            )
          );
        });
      }, 0);
    }
  }

  /**
   * Handle state changes from the orchestrator.
   * Maps state transitions to coordinator behaviors.
   */
  private handleStateChange(state: AiAnswerState): void {
    switch (state.status) {
      case 'requesting':
        // AI request is being prepared - snapshot the question
        this.snapshotService.recordQuestionSnapshot(
          state.question,
          state.cardId,
          state.inputImages
        );
        break;

      case 'streaming':
        // 中文：流式增量由 QA 叶子订阅自身任务状态，不再广播完整主屏状态。
        break;

      case 'completed':
        // AI generation completed successfully - record final answer snapshot
        this.snapshotService.recordCompletedAnswerSnapshot(state);
        this.notify();
        break;

      case 'stopped':
        // Streaming stopped with partial answer
        if (state.answer) {
          this.snapshotService.recordCompletedAnswerSnapshot(state);
        }
        this.notify();
        break;

      case 'failed':
        // AI generation failed - log error and notify
        this.logger.error('[InterviewAiCoordinator] AI generation failed', {
          error: state.error,
          generation: state.generation,
        });
        this.notify();
        break;

      case 'idle':
        // Reset to idle state - notify UI
        this.notify();
        break;
    }
  }

  public async handleAiRequest(
    question: string,
    cardId?: string,
    aiInput?: AiQuestionInput,
    retryContext?: AiRetryContext
  ): Promise<void> {
    const requestInvocation = ++this.activeRequestInvocation;
    const requestController = this.createRequestController();
    const activeRequest: ActiveAiRequest = {
      invocation: requestInvocation,
      controller: requestController,
      ...(retryContext?.sessionId
        ? { sessionId: retryContext.sessionId }
        : {}),
      ...(cardId ? { cardId } : {}),
    };
    this.activeRequests.set(requestInvocation, activeRequest);
    // 中文：工厂控制器由协调器独立订阅；兼容回退控制器已经在构造阶段订阅。
    if (requestController !== this.requestController) {
      activeRequest.unsubscribe = requestController.subscribe(state => {
        this.handleStateChange(
          toAiAnswerStateView(
            state,
            requestController.getPresentationSnapshot()
          )
        );
      });
    }
    const source = retryContext?.source ?? 'interview';
    this.logger.info(
      `[ai-coordinator] handleAiRequest called: question="${question.substring(0, 50)}", cardId=${cardId}`,
      {
        retrySource: retryContext?.source,
        retrySessionBound: Boolean(retryContext?.sessionId),
      }
    );
    try {
      await this.interviewAnswerApplicationService.execute({
        source,
        question,
        cardId,
        aiInput,
        sessionId: retryContext?.sessionId,
        requestController,
      });
    } finally {
      activeRequest.unsubscribe?.();
      this.activeRequests.delete(requestInvocation);
      this.releaseRequestController(requestController);
    }
  }

  private resolveCurrentAiScopeKey(
    /** 用于取消的当前 AI 状态快照，必须与本次请求属于同一代。 */
    state: AiAnswerState = toAiAnswerStateView(
      this.requestController.getState(),
      this.requestController.getPresentationSnapshot()
    ),
    /** 中文：可选的请求记录；存在时优先使用请求开始时固定的会话上下文。 */
    request?: Pick<ActiveAiRequest, 'sessionId'>
  ): string | undefined {
    if (state.status === 'idle' || !state.cardId) {
      return undefined;
    }
    return buildInterviewAnswerRequestMeta({
      requestId: state.generation,
      cardId: state.cardId,
      sessionId: request?.sessionId,
    }).scopeKey;
  }

  /** 中文：从最新开始查找仍处于 requesting/streaming 的 Live QA 请求。 */
  private getLatestActiveRequest():
    ActiveAiRequest | undefined {
    const requests = [...this.activeRequests.values()].reverse();
    return requests.find(request => {
      const status = request.controller.getState().status;
      return status === 'requesting' || status === 'streaming';
    });
  }

  public handleAiCancel(): void {
    const activeRequest = this.getLatestActiveRequest();
    const requestController =
      activeRequest?.controller ?? this.requestController;
    const currentState = toAiAnswerStateView(
      requestController.getState(),
      requestController.getPresentationSnapshot()
    );
    if (
      currentState.status !== 'requesting' &&
      currentState.status !== 'streaming'
    ) {
      // 状态已经收口后忽略重复取消，避免重复触发 Provider 取消请求。
      this.logger.debug('[ai] cancel ignored', {
        reason: 'ai_not_generating',
        status: currentState.status,
      });
      return;
    }

    // 取消作用域必须在发出取消前固定，避免状态回调改变当前查找范围。
    const scopeKey = this.resolveCurrentAiScopeKey(
      currentState,
      activeRequest
    );

    this.requestState.issueRequestId();
    this.logger.info('[ai] cancel request', { reason: 'user' });

    // 先触发真实 transport 取消，再由公共状态机做最终收口。
    const cancelled = cancelUnifiedAiRequest({
      aiFacade: this.aiFacade,
      reason: 'user_interrupt',
      scopeKey,
    });
    if (!cancelled) {
      this.logger.warn('[ai] cancel request unsupported');
    }
    // 先进入 stopped 占位态；是否回到 idle 或填入 partial 由公共终态统一决定。
    // 这里不能因旧编排器尚未收到增量就立即 reset，否则会丢掉公共层稍后恢复的结果。
    const requestState = requestController.getState();
    if (requestState.status !== 'idle') {
      requestController.markStopped(requestState.generation);
    }
    this.setProductStatusOverride(undefined);
    this.resetAutoTriggeredFinal();
    this.notify();
  }

  public handleResetAi(): void {
    const activeRequest = this.getLatestActiveRequest();
    const requestController =
      activeRequest?.controller ?? this.getLatestRequestController();
    this.requestState.issueRequestId();
    cancelUnifiedAiRequest({
      aiFacade: this.aiFacade,
      reason: 'user_interrupt',
      scopeKey: this.resolveCurrentAiScopeKey(
        toAiAnswerStateView(
          requestController.getState(),
          requestController.getPresentationSnapshot()
        ),
        activeRequest
      ),
    });
    requestController.reset();
    this.setProductStatusOverride(undefined);
    this.resetAutoTriggeredFinal();
    this.notify();
  }

  public resetForAll(): void {
    this.requestState.cancelActiveRequest();
    const controllersToReset = new Set<AiTaskRequestController>([
      this.requestController,
      this.getLatestRequestController(),
    ]);
    for (const request of this.activeRequests.values()) {
      const state = request.controller.getState();
      if (state.status !== 'requesting' && state.status !== 'streaming') {
        controllersToReset.add(request.controller);
        continue;
      }
      cancelUnifiedAiRequest({
        aiFacade: this.aiFacade,
        reason: 'superseded',
        scopeKey: this.resolveCurrentAiScopeKey(
          toAiAnswerStateView(
            state,
            request.controller.getPresentationSnapshot()
          ),
          request
        ),
      });
      controllersToReset.add(request.controller);
    }
    for (const controller of controllersToReset) {
      controller.reset();
    }
    this.setProductStatusOverride(undefined);
    this.resetAutoTriggeredFinal();
  }

  public updateMemoryDeps(
    newMemoryProvider: MemoryProvider,
    newContextAssembler: ContextAssembler
  ): void {
    this.memoryProvider = newMemoryProvider;
    this.contextAssembler = newContextAssembler;
    this.interviewAnswerApplicationService.updateMemoryDeps(
      newMemoryProvider,
      newContextAssembler
    );
  }
}
