// 面试者模式单卡与整轮复盘工作流的统一公开入口。

import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { SessionReviewProgressPhase } from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewCard,
  InterviewCardUpdate,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import { CardReviewUseCase } from '../../review/CardReviewUseCase';
import { ReplayReviewApplicationService } from '../../review/ReplayReviewApplicationService';
import { SessionReviewUseCase } from '../../review/SessionReviewUseCase';
import { markCandidateSessionReviewStale } from '../../review/reviewMetadata';
import type { ReplayAiRuntime } from '../ai/replayAiRuntime';
import type { ReplayBoundAudioTranscriptionCoordinator } from '../audio/ReplayBoundAudioTranscriptionCoordinator';
import type { ReplayStateStore } from '../read/interviewReplayState';
import { ReplayCardReviewWorkflow } from './ReplayCardReviewWorkflow';
import {
  ReplaySessionReviewWorkflow,
  type ReviewBatchRunnerPort,
} from './ReplaySessionReviewWorkflow';

export interface ReplayReviewCoordinatorConfig {
  /** 回放持久化与详情读取端口。 */
  facade: InterviewReplayFacade;
  /** 领域日志端口。 */
  logger: Logger;
  /** Replay 共享视图状态仓库。 */
  state: ReplayStateStore;
  /** 可选 AI 运行时；缺失时保持复盘不可用。 */
  ai?: ReplayAiRuntime;
  /** 绑定音频转写协调器。 */
  boundAudioTranscription: ReplayBoundAudioTranscriptionCoordinator;
  /** 通过既有入口持久化卡片，保留 stale 传播行为。 */
  updateCard: (
    sessionId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 后台整轮批处理直接持久化卡片，不逐张同步当前页状态。 */
  persistBatchCard: (
    /** 当前面试会话 ID。 */ sessionId: string,
    /** 目标卡片 ID。 */ cardId: string,
    /** 已完成业务派生的卡片补丁。 */ patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 通过既有入口持久化会话。 */
  updateSession: (
    sessionId: string,
    patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 测试或外部注入的整轮复盘执行器。 */
  reviewBatchRunner?: ReviewBatchRunnerPort;
}

/** 对外保持原有复盘 API，内部只负责组装和委托工作流。 */
export class ReplayReviewCoordinator {
  private readonly cardWorkflow: ReplayCardReviewWorkflow;
  private readonly sessionWorkflow: ReplaySessionReviewWorkflow;
  private readonly applicationService?: ReplayReviewApplicationService;

  constructor(private readonly config: ReplayReviewCoordinatorConfig) {
    let cardReviewUseCase: CardReviewUseCase | undefined;
    let batchCardReviewUseCase: CardReviewUseCase | undefined;
    let sessionReviewUseCase: SessionReviewUseCase | undefined;
    const applicationService = config.ai
      ? new ReplayReviewApplicationService({
          runtime: config.ai,
          logger: config.logger,
          getCards: sessionId =>
            config.state
              .getViewState()
              .cards.filter(
                card => !sessionId || card.interviewId === sessionId
              )
              .map(card => ({
                cardId: card.cardId,
                questionText: card.questionText,
                answerText: card.answerText,
                summary: card.summary,
                keyPoints: card.keyPoints,
                explanation: card.explanation,
                reasoning: card.reasoning,
                createdAt: card.createdAt,
                inputImages: card.inputImages,
                finalTokenUsage: card.finalTokenUsage,
                provider: card.provider,
                model: card.model,
                performance: card.performance,
              })),
        })
      : undefined;
    this.applicationService = applicationService;
    if (applicationService) {
      cardReviewUseCase = new CardReviewUseCase({
        executeReviewTask: (input, handler) =>
          applicationService.executeCardReview(input, handler),
        updateCard: config.updateCard,
        now: () => Date.now(),
      });
      batchCardReviewUseCase = new CardReviewUseCase({
        executeReviewTask: (input, handler) =>
          applicationService.executeCardReview(input, handler),
        updateCard: config.persistBatchCard,
        now: () => Date.now(),
      });
      sessionReviewUseCase = new SessionReviewUseCase({
        executeSessionReviewTask: (input, handler) =>
          applicationService.executeSessionReview(input, handler),
        updateSession: config.updateSession,
        now: () => Date.now(),
      });
    }
    this.cardWorkflow = new ReplayCardReviewWorkflow({
      facade: config.facade,
      logger: config.logger,
      state: config.state,
      ai: config.ai,
      useCase: cardReviewUseCase,
      batchUseCase: batchCardReviewUseCase,
      updateCard: (sessionId, cardId, patch) =>
        this.config.updateCard(sessionId, cardId, patch),
      markSessionReviewStale: sessionId =>
        this.markSessionReviewStale(sessionId),
    });
    this.sessionWorkflow = new ReplaySessionReviewWorkflow({
      facade: config.facade,
      logger: config.logger,
      state: config.state,
      ai: config.ai,
      boundAudioTranscription: config.boundAudioTranscription,
      cardReviewWorkflow: this.cardWorkflow,
      sessionReviewUseCase,
      updateSession: config.updateSession,
      reviewBatchRunner: config.reviewBatchRunner,
    });
  }

  /**
   * 更新后续候选人复盘请求的记忆依赖；不改变已启动请求的依赖快照。
   */
  public updateMemoryDeps(
    /** 中文：设置层重新解析出的记忆 Provider。 */
    memoryProvider: MemoryProvider,
    /** 中文：设置层重新解析出的上下文组装器。 */
    contextAssembler: ContextAssembler
  ): void {
    this.applicationService?.updateMemoryDeps(memoryProvider, contextAssembler);
  }

  /** 保留已有面试者整轮复盘并标记为过期。 */
  public async markSessionReviewStale(
    /** 当前面试会话 ID。 */ sessionId: string
  ): Promise<void> {
    const viewState = this.config.state.getViewState();
    const session =
      (viewState.selectedSession?.id === sessionId
        ? viewState.selectedSession
        : undefined) ?? viewState.sessions.find(item => item.id === sessionId);
    let targetSession = session;
    if (!targetSession) {
      try {
        // 中文：后台任务可能属于未选中的会话，必须按请求会话补读，不能读取当前页面目标。
        targetSession =
          (await this.config.facade.getSession(sessionId)) ?? undefined;
      } catch (error) {
        // 中文：失效补读失败不阻断已经完成的卡片业务写回。
        this.config.logger.warn('replay.review.session.stale.read.failed', {
          module: 'replay',
          operation: 'mark-session-review-stale',
          sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
        return;
      }
    }
    if (!targetSession?.metadata?.review) return;
    await this.config.updateSession(sessionId, {
      metadata: markCandidateSessionReviewStale(targetSession.metadata ?? {}),
    });
  }

  /** 返回整轮音频补齐流程是否已请求取消。 */
  public isCancellationRequested(
    /** 可选的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string
  ): boolean {
    return this.sessionWorkflow.isCancellationRequested(sessionId);
  }

  /** 在开始任一整轮任务前清除上次取消标记。 */
  public resetCancellation(
    /** 要重置的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string
  ): void {
    this.sessionWorkflow.resetCancellation(sessionId);
  }

  /** 生成或强制刷新指定卡片的复盘。 */
  public generateCardReview(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 是否忽略相同输入的已完成结果。 */
    options?: { force: boolean }
  ): Promise<void> {
    return this.cardWorkflow.generate(sessionId, cardId, options);
  }

  /** 中文：使用完整卡片快照在后台生成模拟面试复盘，不依赖当前页面。 */
  public generateMockCardReview(sessionId: string, card: InterviewCard): Promise<void> {
    return this.cardWorkflow.generate(sessionId, card.cardId, { cardSnapshot: card, stateSync: 'batch' });
  }

  /** 取消指定卡片的单卡复盘请求。 */
  public cancelCardReview(
    /** 目标卡片 ID。 */
    cardId: string,
    /** 中文：请求启动时捕获的会话 ID；缺省才读取当前页面会话。 */
    requestSessionId?: string | null
  ): void {
    const sessionId =
      requestSessionId ?? this.config.state.getViewState().selectedSessionId;
    if (!sessionId) return;
    this.cardWorkflow.cancel(sessionId, cardId);
  }

  /** 恢复单卡复盘失败尝试，回到旧结果或空态。 */
  public restoreCardReview(
    /** 中文：待恢复结果所属的会话 ID。 */
    sessionId: string,
    /** 中文：待恢复结果所属的卡片 ID。 */
    cardId: string
  ): Promise<void> {
    return this.cardWorkflow.restore(sessionId, cardId);
  }

  /** 补齐缺失单卡复盘后生成整轮复盘。 */
  public generateSessionReview(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 失败后需要恢复的阶段；首次执行时省略。 */
    startPhase?: SessionReviewProgressPhase
  ): Promise<void> {
    return this.sessionWorkflow.generate(sessionId, startPhase);
  }

  /** 只使用已完成单卡复盘直接生成整轮结果。 */
  public generateSessionReviewDirectly(
    /** 当前面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    return this.sessionWorkflow.generateDirectly(sessionId);
  }

  /** 恢复整轮复盘失败尝试，回到旧报告或空态。 */
  public restoreSessionReview(
    /** 中文：待恢复结果所属的会话 ID。 */
    sessionId: string
  ): Promise<void> {
    return this.sessionWorkflow.restore(sessionId);
  }

  /** 取消当前单卡补齐、音频补齐或整轮复盘请求。 */
  public cancel(
    /** 要取消的目标会话；缺省时取消当前页面会话。 */
    sessionId?: string
  ): void {
    this.sessionWorkflow.cancel(sessionId);
  }
}
