// 面试官模式单卡评分、下一题草稿与整轮评分的统一协调入口。

import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';
import { buildInterviewerReviewRequestMeta } from 'renderer/application/flows/ai/aiRequestMeta';
import { isUsableAiTaskBusinessPersistenceFailure } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { cancelUnifiedAiRequest } from 'renderer/application/flows/ai/cancelUnifiedAiRequest';
import type {
  InterviewReplayViewState,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardUpdate,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import type { InterviewMode } from '../../../interviewMode/interviewModeTypes';
import type { CandidateAssessmentGenerateResult } from '../../interviewerReview/CandidateAssessmentUseCase';
import { InterviewerAssessmentService } from '../../interviewerReview/InterviewerAssessmentService';
import { InterviewerFirstQuestionService } from '../../interviewerReview/InterviewerFirstQuestionService';
import { InterviewerReviewApplicationService } from '../../interviewerReview/InterviewerReviewApplicationService';
import { MockNextQuestionStrategyService } from '../../interviewerReview/MockNextQuestionStrategyService';
import type { CardReviewResult } from '../../review/types';
import {
  INTERVIEWER_SESSION_REVIEW_NOT_SAVED_MESSAGE,
  InterviewerSessionReviewService,
} from '../../interviewerReview/InterviewerSessionReviewService';
import type { InterviewerSessionReviewLocalResult } from '../../interviewerReview/InterviewerSessionReviewUseCase';
import { NextQuestionConfirmationService } from '../../interviewerReview/NextQuestionConfirmationService';
import {
  markInterviewerAssessmentStale,
  readInterviewerSessionReview,
  readNextQuestionDraft,
  writeInterviewerAssessmentError,
  writeInterviewerSessionReviewError,
  writeNextQuestionDraftConfirmed,
  writeNextQuestionDraftError,
} from '../../interviewerReview/interviewerReviewMetadata';
import { mapReviewGenerationError } from '../../review/reviewGenerationError';
import { ReplayRequestFreshnessPolicy } from '../ai/ReplayRequestFreshnessPolicy';
import type { ReplayRequestFreshnessHandle } from '../ai/ReplayRequestFreshnessPolicy';
import type { ReplayAiRuntime } from '../ai/replayAiRuntime';
import type { ReplayBoundAudioTranscriptionCoordinator } from '../audio/ReplayBoundAudioTranscriptionCoordinator';
import type { ReplayStateStore } from '../read/interviewReplayState';
import { mergeReplayCardTaskMetadata } from '../replayCardTaskMetadata';

export interface ReplayInterviewerReviewCoordinatorConfig {
  /** 中文：取消模拟题的单卡复盘任务。 */
  cancelMockReview?: (sessionId: string, cardId: string) => void;
  /** 生成并读取当前题的面试者复盘。 */
  reviewMockCard?: (sessionId: string, cardId: string) => Promise<CardReviewResult>;
  /** 领域日志端口。 */
  logger: Logger;
  /** Replay 共享视图状态仓库。 */
  state: ReplayStateStore;
  /** 可选 AI 运行时；缺失时保持评分不可用。 */
  ai?: ReplayAiRuntime;
  /** 绑定音频转写协调器。 */
  boundAudioTranscription: ReplayBoundAudioTranscriptionCoordinator;
  /** 读取不受分页影响的完整卡片集合。 */
  loadFullCards: (sessionId: string) => Promise<InterviewCard[]>;
  /** 持久化卡片补丁。 */
  persistCardUpdate: (
    sessionId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 持久化会话补丁。 */
  updateSession: (
    sessionId: string,
    patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 从下一题草稿创建卡片。 */
  createCardFromInput: (
    /** 新卡片完整持久化输入。 */
    input: InterviewCardCreateInput
  ) => Promise<InterviewCard | null>;
  /** 执行单卡评分的公开入口，便于保留既有门面替换能力。 */
  generateAssessment?: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
    // biome-ignore lint/suspicious/noConfusingVoidType: 中文：兼容整轮评分服务用无返回值表示跳过的既有契约。
  ) => Promise<CandidateAssessmentGenerateResult | void>;
}

/** 面试官卡片级 AI 生成结果的本地终态收口目标。 */
type InterviewerCardGenerationKind = 'assessment' | 'next-question';

/** 单个面试会话整轮评分的公共运行状态。 */
type InterviewerSessionRequestState = {
  /** 当前会话是否收到用户取消。 */
  cancelRequested: boolean;
  /** 中文：当前会话正在执行的请求身份；结束时按身份清理，不能误删新请求。 */
  activeRequest?: {
    /** 当前请求用于 Provider 取消的稳定作用域。 */
    scopeKey: string;
    /** 当前协调器内递增的调用序号。 */
    token: number;
  };
};

/**
 * File Size and Split Recommendation
 * 当前协调器同时管理单题评分、下一题和整轮请求生命周期。建议后续抽出
 * InterviewerReviewRequestCoordinator 专管 scope 与取消，本文件保留服务组合，
 * ReplayInterviewerReviewCoordinator 继续作为唯一公开入口。
 */

/** 协调面试官模式评分、下一题草稿及其取消状态。 */
export class ReplayInterviewerReviewCoordinator {
  /** 中文：按会话保存题目生成状态，切换页面不结束后台请求。 */
  private readonly firstQuestionStates = new Map<string, { status: 'idle' | 'generating' | 'error'; errorMessage?: string }>();
  private readonly logger: Logger;
  private readonly state: ReplayStateStore;
  private readonly ai?: ReplayAiRuntime;
  private readonly persistCardUpdate: ReplayInterviewerReviewCoordinatorConfig['persistCardUpdate'];
  private readonly loadCards: ReplayInterviewerReviewCoordinatorConfig['loadFullCards'];
  /** 绑定音频转写公共入口；整轮取消时向下传递会话作用域。 */
  private readonly boundAudioTranscription: ReplayInterviewerReviewCoordinatorConfig['boundAudioTranscription'];
  private readonly assessmentService: InterviewerAssessmentService;
  private readonly firstQuestionService: InterviewerFirstQuestionService;
  private readonly sessionReviewService: InterviewerSessionReviewService;
  private readonly confirmationService: NextQuestionConfirmationService;
  private readonly applicationService?: InterviewerReviewApplicationService;
  /** 只判断面试官业务结果新鲜度；transport 取消走统一取消入口。 */
  private readonly requestFreshness = new ReplayRequestFreshnessPolicy();
  private readonly confirmingDraftKeys = new Set<string>();
  /** 按会话缓存后台任务读取过的完整卡片，避免切换页面后串用当前会话卡片。 */
  private readonly fullCardsBySessionId = new Map<string, InterviewCard[]>();
  /** 按会话保存整轮取消与活动请求，禁止不同会话互相干扰。 */
  private readonly sessionRequestStates = new Map<
    string,
    InterviewerSessionRequestState
  >();
  /** 中文：为活动请求分配唯一序号，保护同 scope 重入时的 finally 清理。 */
  private requestScopeSequence = 0;

  constructor(config: ReplayInterviewerReviewCoordinatorConfig) {
    this.logger = config.logger;
    this.state = config.state;
    this.ai = config.ai;
    this.persistCardUpdate = config.persistCardUpdate;
    this.loadCards = config.loadFullCards;
    this.boundAudioTranscription = config.boundAudioTranscription;

    const applicationService = config.ai
      ? new InterviewerReviewApplicationService({
          runtime: config.ai,
          logger: config.logger,
          getCandidateHistory: async sessionId => {
            const cards = await this.loadFullCards(config.loadFullCards, sessionId);
            return cards.slice().sort((a, b) => a.createdAt - b.createdAt).map(card => ({ cardId: card.cardId, questionText: card.questionText, candidateAnswerText: typeof card.metadata?.candidateAnswerText === 'string' ? card.metadata.candidateAnswerText : undefined }));
          },
          getCards: sessionId => {
            const cachedCards = sessionId
              ? this.fullCardsBySessionId.get(sessionId)
              : undefined;
            const cards =
              cachedCards ??
              (sessionId && this.viewState.selectedSessionId !== sessionId
                ? []
                : this.viewState.cards);
            return cards.map(card => ({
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
            }));
          },
        })
      : undefined;
    this.applicationService = applicationService;

    this.assessmentService = new InterviewerAssessmentService({
      aiExecutor: applicationService,
      nextQuestionExecutor: applicationService,
      getFullCard: async (sessionId, cardId) => {
        const cards = await this.loadFullCards(config.loadFullCards, sessionId);
        return cards.find(
          card => card.interviewId === sessionId && card.cardId === cardId
        );
      },
      getSession: sessionId => this.getSessionSnapshot(sessionId),
      updateCard: config.persistCardUpdate,
      updateSession: config.updateSession,
      now: () => Date.now(),
    });
    this.firstQuestionService = new InterviewerFirstQuestionService({
      cancelMockRequest: (sessionId, cardId) => {
        config.cancelMockReview?.(sessionId, cardId);
        const scopeKey = buildInterviewerReviewRequestMeta({ taskType: 'interviewer-next-question-suggestion', sessionId, cardId }).scopeKey;
        if (scopeKey && this.ai?.aiFacade) cancelUnifiedAiRequest({ aiFacade: this.ai.aiFacade, reason: 'user_interrupt', scopeKey });
      },
      executor: applicationService,
      ...(applicationService && config.reviewMockCard ? {
        nextQuestionStrategy: new MockNextQuestionStrategyService({
          reviewCard: config.reviewMockCard,
          suggestQuestion: input => applicationService.suggestNextQuestion(input),
          isCurrent: async (sessionId, card) => {
            const current = (await config.loadFullCards(sessionId)).find(item => item.cardId === card.cardId);
            return Boolean(current && current.questionText === card.questionText && current.metadata?.candidateAnswerText === card.metadata?.candidateAnswerText);
          },
        }),
      } : {}),
      getSession: sessionId => this.getSessionSnapshot(sessionId),
      isCurrentSession: sessionId => this.viewState.selectedSessionId === sessionId,
      getKnownCardCount: sessionId => {
        if (sessionId) {
          return (
            this.fullCardsBySessionId.get(sessionId)?.length ??
            (this.viewState.selectedSessionId === sessionId
              ? this.viewState.cardsTotalCount || this.viewState.cards.length
              : 0)
          );
        }
        return this.viewState.cardsTotalCount || this.viewState.cards.length;
      },
      loadFullCards: sessionId =>
        this.loadFullCards(config.loadFullCards, sessionId),
      createCardFromInput: config.createCardFromInput,
      setStatus: (status, errorMessage, sessionId) => {
        this.firstQuestionStates.set(sessionId, { status, errorMessage });
        if (this.viewState.selectedSessionId !== sessionId) {
          return;
        }
        this.state.setViewState({
          firstQuestionStatus: status,
          firstQuestionErrorMessage: errorMessage,
        });
      },
      now: () => Date.now(),
    });
    this.sessionReviewService = new InterviewerSessionReviewService({
      aiExecutor: applicationService,
      getSession: sessionId => this.getSessionSnapshot(sessionId),
      getFullCards: sessionId =>
        this.loadFullCards(config.loadFullCards, sessionId),
      updateSession: config.updateSession,
      executeWithRequestScope: (sessionId, scopeKey, operation) =>
        this.executeWithRequestScope(sessionId, scopeKey, operation),
      isCancellationRequested: sessionId =>
        this.isCancellationRequested(sessionId),
      getKnownCardCount: sessionId => {
        if (sessionId) {
          return (
            this.fullCardsBySessionId.get(sessionId)?.length ??
            (this.viewState.selectedSessionId === sessionId
              ? this.viewState.cardsTotalCount || this.viewState.cards.length
              : 0)
          );
        }
        return this.viewState.cardsTotalCount || this.viewState.cards.length;
      },
      generateAssessment: async (sessionId, cardId) => {
        const scopeKey = this.resolveAssessmentScopeKey(sessionId, cardId);
        return this.executeWithRequestScope(sessionId, scopeKey, async () => {
          if (config.generateAssessment) {
            // 中文：保留旧门面的 Promise<void>，在统一服务边界转换为明确的 undefined。
            await config.generateAssessment(sessionId, cardId);
            return undefined;
          }
          return this.generateAssessment(sessionId, cardId);
        });
      },
      completeMissingText: (sessionId, card) =>
        config.boundAudioTranscription.completeMissingText({
          sessionId,
          card,
        }),
      onBatchStateChange: batchState => {
        if (this.viewState.selectedSessionId !== batchState.sessionId) {
          return;
        }
        this.state.setViewState({
          reviewStatus: batchState.status,
          reviewProgress: batchState.progress,
          ...(batchState.errorMessage
            ? { errorMessage: batchState.errorMessage }
            : {}),
        });
      },
      now: () => Date.now(),
    });
    this.confirmationService = new NextQuestionConfirmationService({
      getCardById: async (sessionId, cardId) =>
        (await this.loadFullCards(this.loadCards, sessionId)).find(
          card => card.interviewId === sessionId && card.cardId === cardId
        ),
      createCardFromInput: config.createCardFromInput,
      confirmSourceDraft: (sessionId, sourceCard, confirmedCard) =>
        config.persistCardUpdate(sessionId, sourceCard.cardId, {
          metadata: writeNextQuestionDraftConfirmed(sourceCard.metadata, {
            confirmedCardId: confirmedCard.cardId,
            now: Date.now(),
          }),
        }),
    });
  }

  /** 中文：重新选中会话时恢复仍在运行或失败的出题状态。 */
  public restoreFirstQuestionState(sessionId: string): void {
    if (this.viewState.selectedSessionId !== sessionId) return;
    const status = this.firstQuestionStates.get(sessionId);
    this.state.setViewState({ firstQuestionStatus: status?.status ?? 'idle', firstQuestionErrorMessage: status?.errorMessage });
  }

  /**
   * 更新后续面试官模式请求的记忆依赖；不改变已启动请求的依赖快照。
   */
  public updateMemoryDeps(
    /** 中文：设置层重新解析出的记忆 Provider。 */
    memoryProvider: MemoryProvider,
    /** 中文：设置层重新解析出的上下文组装器。 */
    contextAssembler: ContextAssembler
  ): void {
    this.applicationService?.updateMemoryDeps(memoryProvider, contextAssembler);
  }

  private get viewState(): InterviewReplayViewState {
    return this.state.getViewState();
  }

  /** 读取指定会话快照；当前页面选择只影响展示，不影响后台任务取数。 */
  private getSessionSnapshot(sessionId: string) {
    const viewState = this.viewState;
    return (
      viewState.sessions.find(session => session.id === sessionId) ??
      (viewState.selectedSession?.id === sessionId
        ? viewState.selectedSession
        : undefined)
    );
  }

  /** 读取并缓存指定会话完整卡片，保证后台任务不依赖当前页面卡片投影。 */
  private async loadFullCards(
    loadFullCards: (sessionId: string) => Promise<InterviewCard[]>,
    sessionId: string
  ): Promise<InterviewCard[]> {
    const cards = await loadFullCards(sessionId);
    this.fullCardsBySessionId.set(sessionId, cards);
    return cards;
  }

  private getRequestState(
    /** 需要读取或创建运行状态的目标会话。 */
    sessionId: string
  ): InterviewerSessionRequestState {
    const existing = this.sessionRequestStates.get(sessionId);
    if (existing) return existing;
    const created: InterviewerSessionRequestState = {
      cancelRequested: false,
    };
    this.sessionRequestStates.set(sessionId, created);
    return created;
  }

  /** 返回目标会话整轮评分流程是否已请求取消。 */
  public isCancellationRequested(
    /** 可选的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string
  ): boolean {
    const targetSessionId = sessionId ?? this.viewState.selectedSessionId;
    return targetSessionId
      ? this.getRequestState(targetSessionId).cancelRequested
      : false;
  }

  /** 在开始目标会话的整轮任务前清除上次取消标记。 */
  public resetCancellation(
    /** 要重置的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string
  ): void {
    const targetSessionId = sessionId ?? this.viewState.selectedSessionId;
    if (targetSessionId) {
      this.getRequestState(targetSessionId).cancelRequested = false;
    }
  }

  private resolveAssessmentScopeKey(
    /** 当前面试会话 ID。 */ sessionId: string,
    /** 目标卡片 ID。 */ cardId: string
  ): string {
    const scopeKey = buildInterviewerReviewRequestMeta({
      taskType: 'interviewer-candidate-assessment',
      sessionId,
      cardId,
    }).scopeKey;
    if (!scopeKey) throw new Error('interviewer_assessment_scope_required');
    return scopeKey;
  }

  private async executeWithRequestScope<T>(
    /** 当前 AI 请求所属的面试会话。 */
    sessionId: string,
    /** 当前 AI 请求的稳定取消作用域。 */
    scopeKey: string,
    /** 实际执行 AI 请求的异步操作。 */
    operation: () => Promise<T>
  ): Promise<T> {
    const requestState = this.getRequestState(sessionId);
    /** 中文：本次调用的请求身份；同 scope 新调用不能被旧 finally 清掉。 */
    const activeRequest = {
      scopeKey,
      token: ++this.requestScopeSequence,
    };
    requestState.activeRequest = activeRequest;
    try {
      return await operation();
    } finally {
      if (requestState.activeRequest?.token === activeRequest.token) {
        requestState.activeRequest = undefined;
      }
    }
  }

  private updateLocalCardGenerationState(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 需要关闭的面试官卡片生成类型。 */
    kind: InterviewerCardGenerationKind;
    /** AI、交付或持久化阶段的底层异常。 */
    error: unknown;
  }): void {
    const safeError = mapReviewGenerationError(
      input.error,
      input.kind === 'assessment'
        ? 'interviewer-assessment'
        : 'next-question-draft'
    );
    this.state.setViewState(previous => {
      if (previous.selectedSessionId !== input.sessionId) return {};
      const card = previous.cards.find(
        item =>
          item.interviewId === input.sessionId && item.cardId === input.cardId
      );
      if (!card) return {};
      let metadata = { ...(card.metadata ?? {}) };
      let changed = false;

      if (input.kind === 'assessment') {
        const assessment = metadata.interviewerAssessment;
        if (
          assessment &&
          typeof assessment === 'object' &&
          (assessment as { status?: unknown }).status === 'generating'
        ) {
          metadata = writeInterviewerAssessmentError(
            metadata,
            safeError,
            Date.now()
          );
          changed = true;
        }
      }

      const draft = readNextQuestionDraft(metadata);
      if (draft?.status === 'generating') {
        metadata = writeNextQuestionDraftError(metadata, {
          sourceCardId: draft.sourceCardId || input.cardId,
          error: safeError,
          now: Date.now(),
        });
        changed = true;
      }

      if (!changed) return {};
      return {
        cards: previous.cards.map(item =>
          item.interviewId === input.sessionId && item.cardId === input.cardId
            ? { ...item, metadata }
            : item
        ),
      };
    });
  }

  private closeLocalCardGenerationOnFailure(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 当前请求句柄；用于阻止旧请求关闭新请求的生成态。 */
    request: ReplayRequestFreshnessHandle;
    /** 需要关闭的面试官卡片生成类型。 */
    kind: InterviewerCardGenerationKind;
    /** AI、交付或持久化阶段的底层异常。 */
    error: unknown;
  }): void {
    if (
      !this.requestFreshness.isCurrent(input.request) ||
      this.requestFreshness.wasCancelled(input.request)
    ) {
      return;
    }
    this.updateLocalCardGenerationState({
      sessionId: input.sessionId,
      cardId: input.cardId,
      kind: input.kind,
      error: input.error,
    });
  }

  private closeStaleLocalCardGeneration(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 需要清理的面试官卡片生成类型。 */
    kind: InterviewerCardGenerationKind
  ): void {
    this.updateLocalCardGenerationState({
      sessionId,
      cardId,
      kind,
      error: new Error('generation_interrupted'),
    });
  }

  /** 输入变化导致当前评分主动 discarded 时，结束自己的本地 generating 投影。 */
  private closeLocalAssessmentAsStale(
    /** 评分请求固定的面试会话 ID。 */
    sessionId: string,
    /** 评分请求固定的卡片 ID。 */
    cardId: string
  ): void {
    this.state.setViewState(previous => {
      if (previous.selectedSessionId !== sessionId) return {};
      return {
        cards: previous.cards.map(item => {
          if (item.interviewId !== sessionId || item.cardId !== cardId) {
            return item;
          }
          const assessment = item.metadata?.interviewerAssessment;
          if (
            !assessment ||
            typeof assessment !== 'object' ||
            (assessment as { status?: unknown }).status !== 'generating'
          ) {
            return item;
          }
          return {
            ...item,
            metadata: markInterviewerAssessmentStale(item.metadata, Date.now()),
          };
        }),
      };
    });
  }

  private closeLocalSessionGenerationOnFailure(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** AI、交付或持久化阶段的底层异常。 */
    error: unknown
  ): boolean {
    const safeError = mapReviewGenerationError(
      error,
      'interviewer-session-review'
    );
    let updated = false;
    this.state.setViewState(previous => {
      const session =
        previous.sessions.find(item => item.id === sessionId) ??
        (previous.selectedSession?.id === sessionId
          ? previous.selectedSession
          : undefined);
      if (!session) return {};
      const review = readInterviewerSessionReview(session.metadata);
      if (!review || review.status !== 'generating') return {};
      const metadata = writeInterviewerSessionReviewError(session.metadata, {
        assessedCardIds: review.assessedCardIds ?? [],
        unassessedCardIds: review.unassessedCardIds ?? [],
        error: safeError,
        now: Date.now(),
      });
      const updatedSession = { ...session, metadata };
      updated = true;
      const isSelected = previous.selectedSessionId === sessionId;
      return {
        ...(isSelected
          ? {
              reviewStatus: 'error' as const,
              errorMessage: safeError.message,
              selectedSession: updatedSession,
            }
          : {}),
        sessions: previous.sessions.map(item =>
          item.id === sessionId ? updatedSession : item
        ),
      };
    });
    return updated;
  }

  /** 远端没有留下生成 metadata 时，仍确保当前页面离开 generating。 */
  private ensureSessionReviewErrorViewState(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 导致整轮任务终止的底层异常。 */
    error: unknown
  ): void {
    const safeError = mapReviewGenerationError(
      error,
      'interviewer-session-review'
    );
    this.setSessionReviewViewState(sessionId, {
      reviewStatus: 'error',
      errorMessage: safeError.message,
    });
  }

  private setSessionReviewViewState(
    /** 当前面试会话 ID；只允许更新仍展示该会话的页面状态。 */
    sessionId: string,
    /** 需要写入当前页面的整轮评价状态。 */
    patch: Partial<
      Pick<InterviewReplayViewState, 'reviewStatus' | 'errorMessage'>
    >
  ): void {
    this.state.setViewState(previous =>
      previous.selectedSessionId === sessionId ? patch : {}
    );
  }

  private restoreLocalSessionReview(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 生成开始前的整轮评分 metadata；缺失表示原本没有结果。 */
    previousReview: unknown
  ): void {
    this.state.setViewState(previous => {
      const session =
        previous.sessions.find(item => item.id === sessionId) ??
        (previous.selectedSession?.id === sessionId
          ? previous.selectedSession
          : undefined);
      if (!session) return {};
      const updatedSession = {
        ...session,
        metadata: {
          ...(session.metadata ?? {}),
          interviewerReview: previousReview,
        },
      };
      const isSelected = previous.selectedSessionId === sessionId;
      return {
        ...(isSelected ? { selectedSession: updatedSession } : {}),
        sessions: previous.sessions.map(item =>
          item.id === sessionId ? updatedSession : item
        ),
      };
    });
  }

  /** 中文：持久化失败时只更新内存展示，不伪装成一次成功落盘。 */
  private applyLocalSessionReviewResult(
    /** 当前面试官整轮结果所属的会话。 */
    sessionId: string,
    /** 已由 TaskSpec 解释、但尚未成功写入存储的结果。 */
    result: InterviewerSessionReviewLocalResult
  ): void {
    this.state.setViewState(previous => {
      const session =
        previous.sessions.find(item => item.id === sessionId) ??
        (previous.selectedSession?.id === sessionId
          ? previous.selectedSession
          : undefined);
      if (!session) return {};
      const updatedSession = {
        ...session,
        metadata: {
          ...(session.metadata ?? {}),
          interviewerReview: result,
        },
      };
      return {
        ...(previous.selectedSessionId === sessionId
          ? { selectedSession: updatedSession }
          : {}),
        sessions: previous.sessions.map(item =>
          item.id === sessionId ? updatedSession : item
        ),
      };
    });
  }

  private restoreLocalCardGeneration(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 已被用户取消的请求句柄。 */
    request: ReplayRequestFreshnessHandle;
    /** 取消前的单题评分 metadata。 */
    previousAssessment: unknown;
    /** 取消前的下一题草稿 metadata。 */
    previousNextQuestion: unknown;
    /** 是否恢复评分字段。 */
    restoreAssessment: boolean;
    /** 是否恢复下一题字段。 */
    restoreNextQuestion: boolean;
  }): void {
    if (!this.requestFreshness.wasCancelled(input.request)) {
      return;
    }
    this.state.setViewState(previous => {
      if (previous.selectedSessionId !== input.sessionId) return {};
      return {
        cards: previous.cards.map(item => {
          if (
            item.interviewId !== input.sessionId ||
            item.cardId !== input.cardId
          ) {
            return item;
          }
          const metadata = { ...(item.metadata ?? {}) };
          if (input.restoreAssessment) {
            metadata.interviewerAssessment = input.previousAssessment;
          }
          if (input.restoreNextQuestion) {
            metadata.nextQuestionDraft = input.previousNextQuestion;
          }
          return { ...item, metadata };
        }),
      };
    });
  }

  /** 中文：保存失败时只更新当前页面的卡片投影，不再次调用持久化端口。 */
  private applyLocalCardPatch(input: {
    /** 中文：结果所属的面试会话 ID。 */
    sessionId: string;
    /** 中文：结果所属的面试卡片 ID。 */
    cardId: string;
    /** 中文：当前请求句柄，防止旧结果污染新请求。 */
    request: ReplayRequestFreshnessHandle;
    /** 中文：已通过 TaskSpec 的本地卡片补丁。 */
    patch: InterviewCardUpdate;
  }): void {
    if (
      !this.requestFreshness.isCurrent(input.request) ||
      this.requestFreshness.wasCancelled(input.request)
    ) {
      return;
    }
    this.state.setViewState(previous => {
      if (
        previous.selectedSessionId !== input.sessionId ||
        !this.requestFreshness.isCurrent(input.request)
      ) {
        return {};
      }
      return {
        cards: previous.cards.map(item =>
          item.interviewId === input.sessionId && item.cardId === input.cardId
            ? {
                ...item,
                ...input.patch,
                metadata: mergeReplayCardTaskMetadata(
                  item.metadata,
                  input.patch.metadata
                ),
              }
            : item
        ),
      };
    });
  }

  /** 标记当前会话的整轮评分已过期。 */
  public async markSessionReviewStale(
    /** 当前面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    await this.assessmentService.markSessionReviewStale(sessionId);
  }

  /** 生成当前卡片的候选人评分和下一题草稿。 */
  public async generateAssessment(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ): Promise<CandidateAssessmentGenerateResult | undefined> {
    if (!this.assessmentService.isGenerationConfigured()) {
      this.logger.warn('replay.interviewer.assessment.skipped', {
        reason: 'assessment_use_case_not_configured',
        sessionId,
        cardId,
      });
      return undefined;
    }
    const card = (await this.loadFullCards(this.loadCards, sessionId)).find(
      item => item.interviewId === sessionId && item.cardId === cardId
    );
    const previousAssessment = card?.metadata?.interviewerAssessment;
    const previousNextQuestion = card?.metadata?.nextQuestionDraft;
    const scopeKey = this.resolveAssessmentScopeKey(sessionId, cardId);
    const request = this.requestFreshness.begin(scopeKey);
    try {
      const outcome = await this.assessmentService.generate({
        sessionId,
        cardId,
        isResultCurrent: () => this.requestFreshness.isCurrent(request),
      });
      if (outcome === 'discarded' && this.requestFreshness.isCurrent(request)) {
        // 中文：只收口当前评分自己的 discarded，不能清理同 scope 的新请求。
        this.closeLocalAssessmentAsStale(sessionId, cardId);
      }
      if (isUsableAiTaskBusinessPersistenceFailure(outcome)) {
        this.applyLocalCardPatch({
          sessionId,
          cardId,
          request,
          patch: outcome.result.patch,
        });
      }
      return outcome;
    } catch (error) {
      if (!isCancelledError(error)) {
        this.closeLocalCardGenerationOnFailure({
          sessionId,
          cardId,
          request,
          kind: 'assessment',
          error,
        });
      }
      throw error;
    } finally {
      if (this.requestFreshness.wasCancelled(request)) {
        const latest = this.fullCardsBySessionId
          .get(sessionId)
          ?.find(
            item => item.interviewId === sessionId && item.cardId === cardId
          );
        try {
          await this.persistCardUpdate(sessionId, cardId, {
            metadata: {
              ...(latest?.metadata ?? card?.metadata ?? {}),
              interviewerAssessment: previousAssessment,
              nextQuestionDraft: previousNextQuestion,
            },
          });
        } catch (error) {
          this.logger.warn(
            'replay.interviewer.assessment.cancel.restore.failed',
            {
              module: 'replay',
              operation: 'interviewer-assessment-cancel-restore',
              sessionId,
              cardId,
              error: error instanceof Error ? error.message : String(error),
            }
          );
          this.restoreLocalCardGeneration({
            sessionId,
            cardId,
            request,
            previousAssessment,
            previousNextQuestion,
            restoreAssessment: true,
            restoreNextQuestion: true,
          });
        }
      }
      this.requestFreshness.finish(request);
    }
  }

  /** 基于已保存的回答生成模拟面试下一题。 */
  public async generateMockNextQuestion(
    /** 模拟会话标识。 */ sessionId: string,
    /** 当前题卡标识。 */ cardId: string,
    /** 可选的回答保存步骤，纳入同一个可取消任务。 */ saveAnswer?: () => Promise<void>
  ): Promise<InterviewCard | null> {
    return this.firstQuestionService.generateNext({ sessionId, cardId, saveAnswer });
  }

  /** 中文：停止指定模拟题的当前复盘及下一题请求。 */
  public cancelMockNextQuestion(sessionId: string, cardId: string): void {
    this.firstQuestionService.cancelMockGeneration(sessionId, cardId);
  }

  /** 生成空会话的第一道面试题。 */
  public async generateFirstQuestion(
    /** 当前空会话 ID。 */ sessionId: string,
    /** 用户自由输入的可选出题方向。 */ userDirection?: string
  ): Promise<InterviewCard | null> {
    const outcome = await this.firstQuestionService.generate({
      sessionId,
      userDirection,
    });
    if (isUsableAiTaskBusinessPersistenceFailure(outcome)) {
      this.state.setViewState(previous => {
        if (
          previous.selectedSessionId !== sessionId ||
          previous.cards.some(
            card =>
              card.interviewId === sessionId &&
              card.cardId === outcome.result.cardId
          )
        ) {
          return {};
        }
        return {
          cards: [...previous.cards, outcome.result],
          cardsTotalCount: previous.cardsTotalCount + 1,
        };
      });
      return outcome.result;
    }
    return outcome;
  }

  /** 只重新生成下一题草稿，保留已成功的单题评分。 */
  public async regenerateNextQuestion(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 用户选择追问当前缺口或切换能力主题。 */
    nextQuestionIntent: NextQuestionGenerationIntent,
    /** 用户选择的面试难度。 */
    difficulty?: NextQuestionDifficulty
  ): Promise<CandidateAssessmentGenerateResult | undefined> {
    if (!this.assessmentService.isNextQuestionGenerationConfigured()) {
      this.logger.warn('replay.interviewer.next-question.skipped', {
        reason: 'assessment_use_case_not_configured',
        sessionId,
        cardId,
      });
      return undefined;
    }
    const card = (await this.loadFullCards(this.loadCards, sessionId)).find(
      item => item.interviewId === sessionId && item.cardId === cardId
    );
    const previousNextQuestion = card?.metadata?.nextQuestionDraft;
    const scopeKey = buildInterviewerReviewRequestMeta({
      taskType: 'interviewer-next-question-suggestion',
      sessionId,
      cardId,
    }).scopeKey;
    if (!scopeKey) throw new Error('interviewer_next_question_scope_required');
    const request = this.requestFreshness.begin(scopeKey);
    try {
      const outcome = await this.assessmentService.regenerateNextQuestion({
        sessionId,
        cardId,
        nextQuestionIntent,
        difficulty,
        isResultCurrent: () => this.requestFreshness.isCurrent(request),
      });
      if (isUsableAiTaskBusinessPersistenceFailure(outcome)) {
        this.applyLocalCardPatch({
          sessionId,
          cardId,
          request,
          patch: outcome.result.patch,
        });
      }
      return outcome;
    } catch (error) {
      if (!isCancelledError(error)) {
        this.closeLocalCardGenerationOnFailure({
          sessionId,
          cardId,
          request,
          kind: 'next-question',
          error,
        });
      }
      throw error;
    } finally {
      if (this.requestFreshness.wasCancelled(request)) {
        const latest = this.fullCardsBySessionId
          .get(sessionId)
          ?.find(
            item => item.interviewId === sessionId && item.cardId === cardId
          );
        try {
          await this.persistCardUpdate(sessionId, cardId, {
            metadata: {
              ...(latest?.metadata ?? card?.metadata ?? {}),
              nextQuestionDraft: previousNextQuestion,
            },
          });
        } catch (error) {
          this.logger.warn(
            'replay.interviewer.next-question.cancel.restore.failed',
            {
              module: 'replay',
              operation: 'interviewer-next-question-cancel-restore',
              sessionId,
              cardId,
              error: error instanceof Error ? error.message : String(error),
            }
          );
          this.restoreLocalCardGeneration({
            sessionId,
            cardId,
            request,
            previousAssessment: undefined,
            previousNextQuestion,
            restoreAssessment: false,
            restoreNextQuestion: true,
          });
        }
      }
      this.requestFreshness.finish(request);
    }
  }

  /** 取消指定卡片的评分请求。 */
  public cancelCardGeneration(
    /** 目标卡片 ID。 */
    cardId: string,
    /** 当前面试模式；仅面试官模式由本协调器处理。 */
    mode: InterviewMode,
    /** 中文：请求启动时捕获的会话 ID；缺省才读取当前页面会话。 */
    requestSessionId?: string | null
  ): void {
    if (mode !== 'interviewer') return;
    this.cancelByKind('interviewer-assessment', cardId, requestSessionId);
  }

  /** 取消指定卡片的下一题换题请求。 */
  public cancelNextQuestion(
    /** 目标卡片 ID。 */
    cardId: string,
    /** 中文：请求启动时捕获的会话 ID；缺省才读取当前页面会话。 */
    requestSessionId?: string | null
  ): void {
    this.cancelByKind('next-question', cardId, requestSessionId);
  }

  private cancelByKind(
    kind: 'interviewer-assessment' | 'next-question',
    cardId: string,
    /** 中文：请求启动时捕获的会话 ID；缺省才读取当前页面会话。 */
    requestSessionId?: string | null
  ): void {
    const sessionId = requestSessionId ?? this.viewState.selectedSessionId;
    if (!sessionId) return;
    const taskScopeKey =
      kind === 'interviewer-assessment'
        ? buildInterviewerReviewRequestMeta({
            taskType: 'interviewer-candidate-assessment',
            sessionId,
            cardId,
          }).scopeKey
        : buildInterviewerReviewRequestMeta({
            taskType: 'interviewer-next-question-suggestion',
            sessionId,
            cardId,
          }).scopeKey;
    if (!taskScopeKey) return;
    const scopeKey = this.requestFreshness.cancel(taskScopeKey);
    if (scopeKey && this.ai?.aiFacade) {
      cancelUnifiedAiRequest({
        aiFacade: this.ai.aiFacade,
        reason: 'user_interrupt',
        scopeKey,
      });
      return;
    }
    this.closeStaleLocalCardGeneration(
      sessionId,
      cardId,
      kind === 'interviewer-assessment' ? 'assessment' : 'next-question'
    );
  }

  /** 直接生成面试官模式整轮评分。 */
  public async generateSessionReview(
    /** 当前面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    if (!this.sessionReviewService.isGenerationConfigured()) {
      this.logger.warn('replay.interviewer.session-review.skipped', {
        reason: 'session_review_use_case_not_configured',
        sessionId,
      });
      return;
    }
    this.resetCancellation(sessionId);
    const requestState = this.getRequestState(sessionId);
    const previousReview = readInterviewerSessionReview(
      this.getSessionSnapshot(sessionId)?.metadata
    );
    const scopeKey = `interviewer-session-review:session:${sessionId}`;
    const request = this.requestFreshness.begin(scopeKey);
    this.setSessionReviewViewState(sessionId, { reviewStatus: 'generating' });
    try {
      const outcome = await this.sessionReviewService.generate({
        sessionId,
        isResultCurrent: () => this.requestFreshness.isCurrent(request),
      });
      if (
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request)
      ) {
        return;
      }
      if (outcome === 'discarded') {
        this.restoreLocalSessionReview(sessionId, previousReview);
        this.setSessionReviewViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      if (
        requestState.cancelRequested ||
        !this.requestFreshness.isCurrent(request)
      ) {
        this.restoreLocalSessionReview(sessionId, previousReview);
        this.setSessionReviewViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      if (
        isUsableAiTaskBusinessPersistenceFailure<InterviewerSessionReviewLocalResult>(
          outcome
        )
      ) {
        this.applyLocalSessionReviewResult(sessionId, outcome.result);
        this.setSessionReviewViewState(sessionId, {
          // 中文：结果有效但未落盘，结束生成态并保留本地可展示结果。
          reviewStatus: 'error',
          errorMessage: INTERVIEWER_SESSION_REVIEW_NOT_SAVED_MESSAGE,
        });
        return;
      }
      this.setSessionReviewViewState(sessionId, { reviewStatus: 'ready' });
    } catch (error) {
      if (
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request)
      ) {
        return;
      }
      if (
        requestState.cancelRequested ||
        this.requestFreshness.wasCancelled(request)
      ) {
        this.restoreLocalSessionReview(sessionId, previousReview);
        this.setSessionReviewViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      if (!this.closeLocalSessionGenerationOnFailure(sessionId, error)) {
        this.ensureSessionReviewErrorViewState(sessionId, error);
      }
      throw error;
    } finally {
      this.requestFreshness.finish(request);
    }
  }

  /** 补齐缺失单题评分后生成整轮评分。 */
  public async generateSessionReviewWithMissing(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 失败后需要恢复的阶段；首次执行时省略。 */
    startPhase?: SessionReviewProgressPhase
  ): Promise<void> {
    this.resetCancellation(sessionId);
    const requestState = this.getRequestState(sessionId);
    const previousReview = readInterviewerSessionReview(
      this.getSessionSnapshot(sessionId)?.metadata
    );
    const request = this.requestFreshness.begin(
      `interviewer-session-review:session:${sessionId}`
    );
    try {
      const outcome = await this.sessionReviewService.generateWithMissing({
        sessionId,
        startPhase,
        isResultCurrent: () => this.requestFreshness.isCurrent(request),
      });
      if (
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request)
      ) {
        return;
      }
      if (
        isUsableAiTaskBusinessPersistenceFailure<InterviewerSessionReviewLocalResult>(
          outcome
        )
      ) {
        this.applyLocalSessionReviewResult(sessionId, outcome.result);
        this.setSessionReviewViewState(sessionId, {
          // 中文：批处理同样保留结果，但明确告知本次未保存。
          reviewStatus: 'error',
          errorMessage: INTERVIEWER_SESSION_REVIEW_NOT_SAVED_MESSAGE,
        });
        return;
      }
    } catch (error) {
      if (
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request)
      ) {
        return;
      }
      if (
        requestState.cancelRequested ||
        this.requestFreshness.wasCancelled(request)
      ) {
        // 中文：统一交给 finally 做一次取消恢复，避免重复写本地状态。
        return;
      }
      if (!this.closeLocalSessionGenerationOnFailure(sessionId, error)) {
        this.ensureSessionReviewErrorViewState(sessionId, error);
      }
      throw error;
    } finally {
      if (
        // wasCancelled 已同时确认“仍是本请求版本”；取消会让 isCurrent 变为 false。
        this.requestFreshness.wasCancelled(request)
      ) {
        this.restoreLocalSessionReview(sessionId, previousReview);
        this.setSessionReviewViewState(sessionId, { reviewStatus: 'idle' });
      }
      this.requestFreshness.finish(request);
    }
  }

  /** 确认下一题草稿并创建新卡片。 */
  public async confirmNextQuestionDraft(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 产生草稿的来源卡片 ID。 */
    sourceCardId?: string | null
  ): Promise<InterviewCard | null> {
    const confirmationKey = `${sessionId}:${sourceCardId ?? 'missing'}`;
    if (this.confirmingDraftKeys.has(confirmationKey)) {
      this.logger.warn('replay.interviewer.next-question.skipped', {
        reason: 'confirmation_in_flight',
        sessionId,
        sourceCardId,
      });
      return null;
    }
    this.confirmingDraftKeys.add(confirmationKey);
    try {
      const session = this.viewState.selectedSession;
      if (!session || session.id !== sessionId) {
        this.logger.warn('replay.interviewer.next-question.skipped', {
          reason: 'missing_selected_session',
          sessionId,
        });
        return null;
      }
      const sourceCard = sourceCardId
        ? this.viewState.cards.find(
            card =>
              card.interviewId === sessionId && card.cardId === sourceCardId
          )
        : undefined;
      const draft = readNextQuestionDraft(sourceCard?.metadata);
      if (
        !sourceCard ||
        !draft ||
        (draft.status !== 'ready' && draft.status !== 'confirmed')
      ) {
        this.logger.warn('replay.interviewer.next-question.skipped', {
          reason: 'missing_ready_draft',
          sessionId,
          sourceCardId,
        });
        return null;
      }
      if (draft.sourceCardId !== sourceCard.cardId) {
        this.logger.warn('replay.interviewer.next-question.skipped', {
          reason: 'source_card_mismatch',
          sessionId,
          sourceCardId,
          draftSourceCardId: draft.sourceCardId,
        });
        return null;
      }
      return await this.confirmationService.confirm({
        sessionId,
        sourceCard,
      });
    } finally {
      this.confirmingDraftKeys.delete(confirmationKey);
    }
  }

  /** 取消目标会话的面试官整轮评分及其正在执行的子请求。 */
  public cancel(
    /** 要取消的目标会话；缺省时取消当前页面会话。 */
    sessionId?: string
  ): void {
    const targetSessionId = sessionId ?? this.viewState.selectedSessionId;
    if (!targetSessionId) return;
    const requestState = this.getRequestState(targetSessionId);
    requestState.cancelRequested = true;
    this.boundAudioTranscriptionCancel(targetSessionId);
    this.requestFreshness.cancel(
      `interviewer-session-review:session:${targetSessionId}`
    );
    const activeRequestScopeKey = requestState.activeRequest?.scopeKey;
    if (this.ai?.aiFacade && activeRequestScopeKey) {
      this.requestFreshness.cancelByScope(activeRequestScopeKey);
      cancelUnifiedAiRequest({
        aiFacade: this.ai.aiFacade,
        reason: 'user_interrupt',
        scopeKey: activeRequestScopeKey,
      });
    }
    let closedStaleGeneration = false;
    if (!activeRequestScopeKey) {
      closedStaleGeneration = this.closeLocalSessionGenerationOnFailure(
        targetSessionId,
        new Error('generation_interrupted')
      );
    }
    if (!closedStaleGeneration) {
      this.setSessionReviewViewState(targetSessionId, {
        reviewStatus: 'idle',
      });
    }
  }

  /** 取消目标会话的绑定音频任务，保留音频协调器作为真正取消入口。 */
  private boundAudioTranscriptionCancel(sessionId: string): void {
    // 中文：整轮评分和音频补齐共享同一会话作用域，取消必须传递到 provider。
    this.boundAudioTranscription.cancel(sessionId);
  }
}
