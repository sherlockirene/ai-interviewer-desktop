// 面试者模式整轮复盘、音频补齐、进度与取消工作流。

import type { Logger } from 'lib/logger/Logger';
import { buildReplayReviewRequestMeta } from 'renderer/application/flows/ai/aiRequestMeta';
import { isUsableAiTaskBusinessPersistenceFailure } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessTerminalResult } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { cancelUnifiedAiRequest } from 'renderer/application/flows/ai/cancelUnifiedAiRequest';
import type {
  InterviewReplayViewState,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import { ReviewBatchRunner } from '../../review/ReviewBatchRunner';
import type { SessionReviewUseCase } from '../../review/SessionReviewUseCase';
import { resolveCandidateSessionReviewInputHash } from '../../review/candidateSessionReviewFingerprint';
import { mapReviewGenerationError } from '../../review/reviewGenerationError';
import {
  buildCardReviewInput,
  selectAnsweredReviewCards,
} from '../../review/reviewInput';
import {
  markCardReviewStaleIfInputChanged,
  mergeCandidateSessionReviewError,
  mergeCandidateSessionReviewGenerating,
} from '../../review/reviewMetadata';
import type { SessionReviewMetadataContainer } from '../../review/types';
import { isIntervieweeCardReviewReady } from '../../sessionReviewCoverage/sessionReviewCoverage';
import { ReplayRequestFreshnessPolicy } from '../ai/ReplayRequestFreshnessPolicy';
import type { ReplayAiRuntime } from '../ai/replayAiRuntime';
import type { ReplayBoundAudioTranscriptionCoordinator } from '../audio/ReplayBoundAudioTranscriptionCoordinator';
import type { ReplayStateStore } from '../read/interviewReplayState';
import type { ReplayCardReviewWorkflow } from './ReplayCardReviewWorkflow';

export type ReviewBatchRunnerPort = Pick<ReviewBatchRunner, 'runSessionReview'>;

const restoreSessionReviewMetadata = (
  /** 中文：当前会话 metadata，可能含失败尝试或旧错误态。 */
  metadata: Record<string, unknown> | undefined
): { metadata: Record<string, unknown> | undefined; changed: boolean } => {
  if (!metadata) return { metadata, changed: false };
  const review = metadata.review;
  if (typeof review !== 'object' || review === null) {
    return { metadata, changed: false };
  }
  const reviewRecord = review as Record<string, unknown>;
  const status = reviewRecord.status;
  const hasCanonicalResult =
    (status === 'ready' || status === 'stale') &&
    reviewRecord.result !== undefined;
  const hasAttempt = Object.hasOwn(reviewRecord, 'attempt');
  if (hasCanonicalResult && hasAttempt) {
    const {
      error: _error,
      attempt: _attempt,
      ...canonicalReview
    } = reviewRecord;
    return {
      metadata: { ...metadata, review: canonicalReview },
      changed: true,
    };
  }
  if (status === 'error' || hasAttempt) {
    const { review: _review, ...nextMetadata } = metadata;
    return {
      metadata: Object.keys(nextMetadata).length > 0 ? nextMetadata : undefined,
      changed: true,
    };
  }
  return { metadata, changed: false };
};

/** 单个会话整轮复盘的公共运行状态。 */
type ReplaySessionRequestState = {
  /** 当前会话是否收到用户取消。 */
  cancelRequested: boolean;
  /** 中文：当前会话正在执行的请求身份；结束时按身份清理，不能误删新请求。 */
  activeRequest?: {
    /** 当前请求用于 Provider 取消的稳定作用域。 */
    scopeKey: string;
    /** 当前工作流内递增的调用序号。 */
    token: number;
  };
  /** 当前会话的结果是否因输入变化被丢弃。 */
  resultDiscarded: boolean;
  /** 中文：结果有效但会话写入失败；页面需保留本地结果并离开生成态。 */
  persistenceFailed: boolean;
};

export interface ReplaySessionReviewWorkflowConfig {
  /** 回放完整卡片读取端口。 */
  facade: InterviewReplayFacade;
  /** 领域日志端口。 */
  logger: Logger;
  /** Replay 共享视图状态仓库。 */
  state: ReplayStateStore;
  /** 可选 AI 运行时；用于取消当前整轮请求。 */
  ai?: ReplayAiRuntime;
  /** 绑定音频转写协调器。 */
  boundAudioTranscription: ReplayBoundAudioTranscriptionCoordinator;
  /** 单卡复盘工作流。 */
  cardReviewWorkflow: ReplayCardReviewWorkflow;
  /** 可选整轮复盘用例。 */
  sessionReviewUseCase?: SessionReviewUseCase;
  /** 通过既有入口持久化会话。 */
  updateSession: (
    sessionId: string,
    patch: InterviewSessionUpdate
  ) => Promise<void>;
  /** 测试或外部注入的整轮复盘执行器。 */
  reviewBatchRunner?: ReviewBatchRunnerPort;
}

/** 执行整轮复盘并维护全局进度与取消状态。 */
export class ReplaySessionReviewWorkflow {
  private readonly reviewBatchRunner?: ReviewBatchRunnerPort;
  /** 中文：按会话保存取消、活动请求和结果丢弃状态，禁止不同会话互相干扰。 */
  private readonly requestStates = new Map<string, ReplaySessionRequestState>();
  /** 中文：按整轮复盘作用域判断流程是否仍是当前代，旧代不得清理新代。 */
  private readonly requestFreshness = new ReplayRequestFreshnessPolicy();
  /** 中文：为活动请求分配唯一序号，保护同 scope 重入时的 finally 清理。 */
  private requestScopeSequence = 0;

  constructor(private readonly config: ReplaySessionReviewWorkflowConfig) {
    this.reviewBatchRunner =
      config.reviewBatchRunner ?? this.createDefaultBatchRunner();
  }

  /** 返回整轮音频补齐流程是否已请求取消。 */
  public isCancellationRequested(
    /** 可选的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string
  ): boolean {
    const targetSessionId =
      sessionId ?? this.config.state.getViewState().selectedSessionId;
    return targetSessionId
      ? this.getRequestState(targetSessionId).cancelRequested
      : false;
  }

  /** 在开始任一整轮任务前清除上次取消标记。 */
  public resetCancellation(
    /** 要重置的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string
  ): void {
    const targetSessionId =
      sessionId ?? this.config.state.getViewState().selectedSessionId;
    if (!targetSessionId) return;
    this.getRequestState(targetSessionId).cancelRequested = false;
  }

  private getRequestState(
    /** 需要读取公共整轮请求状态的目标会话。 */
    sessionId: string
  ): ReplaySessionRequestState {
    const existing = this.requestStates.get(sessionId);
    if (existing) return existing;
    const created = {
      cancelRequested: false,
      resultDiscarded: false,
      persistenceFailed: false,
    };
    this.requestStates.set(sessionId, created);
    return created;
  }

  /** 按目标会话更新当前页面投影；页面已切换时丢弃后台进度。 */
  private setSelectedSessionViewState(
    /** 当前请求所属的目标面试会话 ID。 */
    sessionId: string,
    /** 仅在当前页面仍查看目标会话时需要应用的视图补丁。 */
    patch:
      | Partial<InterviewReplayViewState>
      | ((
          previous: InterviewReplayViewState
        ) => Partial<InterviewReplayViewState>)
  ): void {
    this.config.state.setViewState(previous => {
      if (
        previous.selectedSessionId !== sessionId ||
        previous.selectedSession?.id !== sessionId
      ) {
        return {};
      }
      return typeof patch === 'function' ? patch(previous) : patch;
    });
  }

  /** 从本地会话列表或当前选中会话中读取目标会话，避免把页面选择当作任务身份。 */
  private findSession(sessionId: string): InterviewSession | undefined {
    const viewState = this.config.state.getViewState();
    if (viewState.selectedSession?.id === sessionId) {
      return viewState.selectedSession;
    }
    return viewState.sessions.find(session => session.id === sessionId);
  }

  private createDefaultBatchRunner(): ReviewBatchRunnerPort | undefined {
    const sessionReviewUseCase = this.config.sessionReviewUseCase;
    if (!sessionReviewUseCase) return undefined;
    const runner = new ReviewBatchRunner({
      completeMissingText: ({
        cardId,
        card: fullCard,
        sessionId: targetSessionId,
        isCurrent,
      }) => {
        if (isCurrent && !isCurrent()) return Promise.resolve();
        const viewState = this.config.state.getViewState();
        const sessionId = targetSessionId ?? fullCard?.interviewId;
        const card =
          fullCard ??
          viewState.cards.find(
            item => item.interviewId === sessionId && item.cardId === cardId
          );
        if (!card || !sessionId || card.interviewId !== sessionId) {
          this.config.logger.warn('replay.review.card.skipped', {
            reason: 'card_session_mismatch',
            cardId,
            sessionId,
            cardSessionId: card?.interviewId,
          });
          return Promise.resolve();
        }
        return this.config.boundAudioTranscription.completeMissingText({
          sessionId,
          card,
        });
      },
      onAudioProgress: ({ sessionId, ...progress }) => {
        if (!sessionId) return;
        this.setSelectedSessionViewState(sessionId, {
          reviewProgress: { phase: 'transcribing_audio', ...progress },
        });
      },
      onCardPhaseStart: ({ sessionId, ...progress }) => {
        if (!sessionId) return;
        this.setSelectedSessionViewState(sessionId, {
          reviewProgress: {
            phase: 'reviewing_cards',
            ...progress,
          },
        });
      },
      generateCardReview: async ({
        cardId,
        card,
        sessionId: targetSessionId,
        isCurrent,
      }) => {
        if (isCurrent && !isCurrent()) return;
        const sessionId = targetSessionId ?? card?.interviewId;
        if (!sessionId) return;
        if (card && card.interviewId !== sessionId) {
          this.config.logger.warn('replay.review.card.skipped', {
            reason: 'card_session_mismatch',
            cardId,
            sessionId,
            cardSessionId: card.interviewId,
          });
          return;
        }
        const scopeKey = this.resolveScopeKey(
          'replay-card-review',
          cardId,
          sessionId
        );
        await this.executeWithRequestScope(sessionId, scopeKey, () =>
          this.config.cardReviewWorkflow.generate(sessionId, cardId, {
            cardSnapshot: card,
            stateSync: 'batch',
          })
        );
        if (isCurrent && !isCurrent()) return;
        this.setSelectedSessionViewState(sessionId, previous => {
          const progress = previous.reviewProgress;
          if (!progress) return {};
          return {
            reviewProgress: {
              phase: 'reviewing_cards',
              completed: Math.min(progress.total, progress.completed + 1),
              total: progress.total,
              currentCardIndex: Math.min(
                progress.total,
                progress.completed + 2
              ),
            },
          };
        });
      },
      generateSessionReview: async ({
        sessionId,
        expectedCardIds,
        isCurrent,
      }) => {
        if (isCurrent && !isCurrent()) return;
        const requestState = this.getRequestState(sessionId);
        const viewState = this.config.state.getViewState();
        const session = this.findSession(sessionId);
        if (!session) {
          this.config.logger.warn('replay.review.session.skipped', {
            reason: 'missing_session',
            sessionId,
          });
          return;
        }
        const progress = viewState.reviewProgress;
        if (progress) {
          this.setSelectedSessionViewState(sessionId, {
            reviewProgress: {
              phase: 'generating_session',
              completed: progress.total,
              total: progress.total,
            },
          });
        }
        const scopeKey = this.resolveScopeKey(
          'replay-session-review',
          sessionId
        );
        const cards =
          await this.config.facade.listFullCardsForExport(sessionId);
        if (isCurrent && !isCurrent()) return;
        if (expectedCardIds && !this.hasSameCardIds(cards, expectedCardIds)) {
          throw new Error('session_cards_changed');
        }
        const aggregationCards = await this.normalizeCardsForAggregation(cards);
        if (isCurrent && !isCurrent()) return;
        const previousReview = await this.markSessionReviewGenerating(
          sessionId,
          aggregationCards
        );
        const inputHash =
          await resolveCandidateSessionReviewInputHash(aggregationCards);
        if (isCurrent && !isCurrent()) return;
        const outcome = await this.executeWithRequestScope(
          sessionId,
          scopeKey,
          () =>
            sessionReviewUseCase.generate({
              session,
              cards: aggregationCards,
              isResultCurrent: async () => {
                if (
                  requestState.cancelRequested ||
                  (isCurrent && !isCurrent())
                ) {
                  return false;
                }
                const latestCards =
                  await this.config.facade.listFullCardsForExport(sessionId);
                if (!this.hasSameCardIds(latestCards, expectedCardIds ?? [])) {
                  return false;
                }
                const latestNormalized =
                  await this.normalizeCardsForAggregation(latestCards);
                return (
                  (await resolveCandidateSessionReviewInputHash(
                    latestNormalized
                  )) === inputHash
                );
              },
            })
        );
        if (
          isCurrent &&
          !isCurrent() &&
          !this.isCancellationRequested(sessionId)
        ) {
          return;
        }
        requestState.resultDiscarded = !this.applySessionReviewTerminalOutcome(
          sessionId,
          outcome
        );
        if (requestState.cancelRequested || requestState.resultDiscarded) {
          await this.restorePreviousSessionReview(sessionId, previousReview);
        }
      },
      shouldStop: sessionId => this.isCancellationRequested(sessionId),
    });
    return {
      runSessionReview: input => runner.runSessionReview(input),
    };
  }

  private hasSameCardIds(
    /** 聚合前重新读取的完整卡片集合。 */
    cards: ReadonlyArray<{ cardId: string }>,
    /** 任务开始时冻结的卡片 ID 集合。 */
    expectedCardIds: readonly string[]
  ): boolean {
    const actualCardIds = cards.map(card => card.cardId).sort();
    const frozenCardIds = [...expectedCardIds].sort();
    return (
      actualCardIds.length === frozenCardIds.length &&
      actualCardIds.every((cardId, index) => cardId === frozenCardIds[index])
    );
  }

  private async selectCardsNeedingReview(
    /** 当前阶段重新读取的完整卡片集合。 */
    cards: InterviewCard[]
  ): Promise<InterviewCard[]> {
    const cardsNeedingReview: InterviewCard[] = [];
    for (const card of selectAnsweredReviewCards(cards)) {
      if (!isIntervieweeCardReviewReady(card)) {
        cardsNeedingReview.push(card);
        continue;
      }
      const input = await buildCardReviewInput(card);
      const review = card.metadata?.review as { inputHash?: unknown };
      if (review.inputHash !== input.inputHash) {
        cardsNeedingReview.push(card);
      }
    }
    return cardsNeedingReview;
  }

  private async normalizeCardsForAggregation(
    /** 聚合前重新读取的完整持久化卡片集合。 */
    cards: InterviewCard[]
  ): Promise<InterviewCard[]> {
    const normalizedCards: InterviewCard[] = [];
    for (const card of cards) {
      const input = await buildCardReviewInput(card);
      normalizedCards.push({
        ...card,
        metadata: markCardReviewStaleIfInputChanged(
          card.metadata ?? {},
          input.inputHash
        ),
      });
    }
    return normalizedCards;
  }

  private async markSessionReviewGenerating(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 已校验单卡输入状态、即将用于整轮聚合的完整卡片。 */
    cards: InterviewCard[]
  ): Promise<unknown> {
    const session = this.findSession(sessionId);
    const previousReview = session?.metadata?.review;
    const sourceCardIds = cards
      .filter(isIntervieweeCardReviewReady)
      .map(card => card.cardId);
    const unreviewedCardIds = cards
      .filter(card => !isIntervieweeCardReviewReady(card))
      .map(card => card.cardId);
    await this.config.updateSession(sessionId, {
      metadata: mergeCandidateSessionReviewGenerating(session?.metadata ?? {}, {
        sourceCardCount: sourceCardIds.length,
        sourceCardIds,
        unreviewedCardIds,
      }),
    });
    return previousReview;
  }

  private async restorePreviousSessionReview(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 生成开始前的整轮复盘元数据；缺失时恢复为未生成。 */
    previousReview: unknown
  ): Promise<void> {
    const session = this.findSession(sessionId);
    if (!session) return;
    try {
      await this.config.updateSession(sessionId, {
        metadata: {
          ...(session.metadata ?? {}),
          review: previousReview,
        },
      });
    } catch (error) {
      this.config.logger.warn('replay.review.session.restore.persist.failed', {
        module: 'replay',
        operation: 'session-review-restore',
        error: error instanceof Error ? error.message : String(error),
      });
      this.updateLocalSessionReview(sessionId, previousReview);
    }
  }

  /** 按目标会话更新本地投影；当前页面不是目标会话时只更新会话列表。 */
  private updateLocalSessionReview(
    /** 需要更新的面试会话 ID。 */
    sessionId: string,
    /** 要写入当前会话 metadata.review 的值。 */
    review: unknown
  ): boolean {
    let updated = false;
    this.config.state.setViewState(previous => {
      const targetSession =
        previous.selectedSession?.id === sessionId
          ? previous.selectedSession
          : previous.sessions.find(item => item.id === sessionId);
      if (!targetSession) return {};
      const nextTargetSession = {
        ...targetSession,
        metadata: {
          ...targetSession.metadata,
          review,
        },
      };
      updated = true;
      return {
        ...(previous.selectedSession?.id === sessionId
          ? { selectedSession: nextTargetSession }
          : {}),
        sessions: previous.sessions.map(session =>
          session.id === sessionId
            ? {
                ...session,
                metadata: {
                  ...session.metadata,
                  review,
                },
              }
            : session
        ),
      };
    });
    return updated;
  }

  /** 把整轮复盘唯一终态映射到本地页面；未保存结果仍保留可展示内容。 */
  private applySessionReviewTerminalOutcome(
    /** 当前整轮复盘所属的会话。 */
    sessionId: string,
    /** UseCase 返回的领域结果与公共终态。 */
    outcome:
      | AiTaskBusinessTerminalResult<SessionReviewMetadataContainer>
      | 'discarded'
  ): boolean {
    if (outcome === 'discarded') {
      return false;
    }
    if (!isUsableAiTaskBusinessPersistenceFailure(outcome)) {
      return true;
    }
    this.getRequestState(sessionId).persistenceFailed = true;
    this.updateLocalSessionReview(sessionId, outcome.result.review);
    this.setSelectedSessionViewState(sessionId, {
      // 中文：结果有效但未落盘，允许展示结果并保留可重试的错误终态。
      reviewStatus: 'error',
      errorMessage: '整轮复盘结果已生成，但尚未保存。',
    });
    return true;
  }

  /** 构造不会暴露 provider 原始异常的候选人整轮复盘错误状态。 */
  private buildSessionReviewErrorMetadata(
    /** 当前会话已有 metadata.review；用于保留来源卡片等上下文。 */
    currentReview: unknown,
    /** 本次任务使用的卡片快照；读取失败时允许为空。 */
    cards: ReadonlyArray<InterviewCard>,
    /** 导致任务终止的底层异常。 */
    error: unknown
  ): Record<string, unknown> {
    const previous =
      typeof currentReview === 'object' && currentReview !== null
        ? (currentReview as Record<string, unknown>)
        : {};
    const previousSourceCardIds = Array.isArray(previous.sourceCardIds)
      ? previous.sourceCardIds.filter(
          (cardId): cardId is string => typeof cardId === 'string'
        )
      : [];
    const previousUnreviewedCardIds = Array.isArray(previous.unreviewedCardIds)
      ? previous.unreviewedCardIds.filter(
          (cardId): cardId is string => typeof cardId === 'string'
        )
      : [];
    const sourceCardIds =
      cards.length > 0
        ? cards.filter(isIntervieweeCardReviewReady).map(card => card.cardId)
        : previousSourceCardIds;
    const unreviewedCardIds =
      cards.length > 0
        ? cards
            .filter(card => !isIntervieweeCardReviewReady(card))
            .map(card => card.cardId)
        : previousUnreviewedCardIds;
    return mergeCandidateSessionReviewError(
      { review: previous },
      {
        sourceCardCount: sourceCardIds.length,
        sourceCardIds,
        unreviewedCardIds,
        ...mapReviewGenerationError(error, 'replay-session-review'),
      }
    ).review;
  }

  /** 远端错误态写回失败时，仍在当前会话本地关闭 generating。 */
  private closeLocalSessionReviewOnFailure(
    /** 需要关闭的面试会话 ID。 */
    sessionId: string,
    /** 本次任务的卡片快照；可为空。 */
    cards: ReadonlyArray<InterviewCard>,
    /** 导致任务终止的底层异常。 */
    error: unknown
  ): boolean {
    const session = this.findSession(sessionId);
    const currentReview = session?.metadata?.review;
    if (
      !session ||
      session.id !== sessionId ||
      typeof currentReview !== 'object' ||
      currentReview === null ||
      ((currentReview as { status?: unknown }).status !== 'generating' &&
        (currentReview as { attempt?: { status?: unknown } }).attempt
          ?.status !== 'generating')
    ) {
      return false;
    }
    const review = this.buildSessionReviewErrorMetadata(
      currentReview,
      cards,
      error
    );
    const updated = this.updateLocalSessionReview(sessionId, review);
    if (updated) {
      const safeError = mapReviewGenerationError(
        error,
        'replay-session-review'
      );
      this.setSelectedSessionViewState(sessionId, {
        reviewStatus: 'error',
        errorMessage: safeError.message,
      });
    }
    return updated;
  }

  /** 持久化整轮复盘的终态错误，避免失败后仍被 UI 识别为生成中。 */
  private async persistSessionReviewError(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 本次尝试冻结的卡片快照；读取失败时允许为空。 */
    cards: ReadonlyArray<InterviewCard>,
    /** 导致本次复盘终止的原始错误。 */
    error: unknown
  ): Promise<void> {
    const session = this.findSession(sessionId);
    if (!session) return;
    const readyCards = cards.filter(isIntervieweeCardReviewReady);
    const metadata = mergeCandidateSessionReviewError(session.metadata ?? {}, {
      sourceCardCount: readyCards.length,
      sourceCardIds: readyCards.map(card => card.cardId),
      unreviewedCardIds: cards
        .filter(card => !isIntervieweeCardReviewReady(card))
        .map(card => card.cardId),
      ...mapReviewGenerationError(error, 'replay-session-review'),
    });
    try {
      await this.config.updateSession(sessionId, {
        metadata: {
          ...(session.metadata ?? {}),
          review: metadata.review,
        },
      });
    } catch (persistError) {
      this.config.logger.warn('replay.review.session.error.persist.failed', {
        module: 'replay',
        operation: 'session-review',
        error:
          persistError instanceof Error
            ? persistError.message
            : String(persistError),
      });
      this.closeLocalSessionReviewOnFailure(sessionId, cards, error);
    }
  }

  private resolveScopeKey(
    taskType: 'replay-card-review' | 'replay-session-review',
    id: string,
    /** 单卡任务所属会话；整场任务使用 id 自身。 */
    sessionId?: string
  ): string {
    const scopeKey =
      taskType === 'replay-card-review'
        ? buildReplayReviewRequestMeta({
            taskType,
            sessionId: sessionId ?? '',
            cardId: id,
          }).scopeKey
        : buildReplayReviewRequestMeta({ taskType, sessionId: id }).scopeKey;
    if (!scopeKey) {
      throw new Error(`${taskType.replaceAll('-', '_')}_scope_required`);
    }
    return scopeKey;
  }

  private async executeWithRequestScope<T>(
    /** 当前 AI 请求所属的面试会话。 */
    sessionId: string,
    /** 当前 AI 请求的稳定取消作用域。 */
    scopeKey: string,
    /** 实际执行 AI 请求的异步操作。 */
    execute: () => Promise<T>
  ): Promise<T> {
    const requestState = this.getRequestState(sessionId);
    /** 中文：本次调用的请求身份；同 scope 新调用不能被旧 finally 清掉。 */
    const activeRequest = {
      scopeKey,
      token: ++this.requestScopeSequence,
    };
    requestState.activeRequest = activeRequest;
    try {
      return await execute();
    } finally {
      if (requestState.activeRequest?.token === activeRequest.token) {
        requestState.activeRequest = undefined;
      }
    }
  }

  /** 补齐缺失单卡复盘后生成整轮复盘。 */
  public async generate(
    /** 当前面试会话 ID。 */ sessionId: string,
    /** 失败后需要恢复的阶段；首次执行时从音频补齐开始。 */
    startPhase: SessionReviewProgressPhase = 'transcribing_audio'
  ): Promise<void> {
    if (!this.reviewBatchRunner) {
      this.config.logger.warn('replay.review.session.skipped', {
        reason: 'review_runner_not_configured',
        sessionId,
      });
      return;
    }
    this.resetCancellation(sessionId);
    const requestState = this.getRequestState(sessionId);
    requestState.resultDiscarded = false;
    requestState.persistenceFailed = false;
    const request = this.requestFreshness.begin(
      this.resolveScopeKey('replay-session-review', sessionId)
    );
    let fullCards: InterviewCard[] = [];
    let expectedCardIds: string[] = [];
    let expectedCardIdSet = new Set<string>();
    /** 中文：记录本轮生成前的会话复盘，取消时恢复而不遗留生成态。 */
    let previousReview: unknown;
    try {
      const targetSession = this.findSession(sessionId);
      previousReview =
        targetSession?.id === sessionId
          ? targetSession.metadata?.review
          : undefined;
      if (targetSession && targetSession.endedAt == null) {
        await this.config.updateSession(sessionId, { endedAt: Date.now() });
      }
      fullCards = await this.config.facade.listFullCardsForExport(sessionId);
      /** 任务开始时冻结的完整卡片 ID 集合。 */
      expectedCardIds = fullCards.map(card => card.cardId);
      /** 用于在阶段间过滤任务开始后新增卡片的冻结 ID 索引。 */
      expectedCardIdSet = new Set(expectedCardIds);
      const audioCards = startPhase === 'transcribing_audio' ? fullCards : [];
      const cardsToReview = await this.selectCardsNeedingReview(fullCards);
      const readyCardCount = fullCards.length - cardsToReview.length;
      this.setSelectedSessionViewState(sessionId, {
        reviewStatus: 'generating',
        reviewProgress: {
          phase: startPhase,
          completed: startPhase === 'transcribing_audio' ? 0 : readyCardCount,
          total: fullCards.length,
          currentCardIndex:
            cardsToReview.length > 0 ? readyCardCount + 1 : undefined,
        },
      });
      await this.reviewBatchRunner.runSessionReview({
        sessionId,
        startPhase,
        audioCards: audioCards.map(card => ({ cardId: card.cardId, card })),
        cards: cardsToReview.map(card => ({ cardId: card.cardId, card })),
        loadCardsForReview: async () => {
          const latestCards =
            await this.config.facade.listFullCardsForExport(sessionId);
          const frozenCards = latestCards.filter(card =>
            expectedCardIdSet.has(card.cardId)
          );
          const latestCardsToReview =
            await this.selectCardsNeedingReview(frozenCards);
          return latestCardsToReview.map(card => ({
            cardId: card.cardId,
            card,
          }));
        },
        expectedCardIds,
        totalCardCount: fullCards.length,
        isCurrent: () => this.requestFreshness.isCurrent(request),
      });
      const requestWasSuperseded =
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request) &&
        !requestState.cancelRequested;
      if (requestWasSuperseded) {
        return;
      }
      if (
        requestState.cancelRequested ||
        this.requestFreshness.wasCancelled(request)
      ) {
        await this.restorePreviousSessionReview(sessionId, previousReview);
        this.setSelectedSessionViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      if (requestState.resultDiscarded) {
        this.setSelectedSessionViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      if (requestState.persistenceFailed) {
        return;
      }
      this.setSelectedSessionViewState(sessionId, previous => {
        const progress = previous.reviewProgress;
        return {
          reviewStatus: 'ready',
          reviewProgress: progress
            ? {
                phase: 'generating_session',
                completed: progress.total,
                total: progress.total,
              }
            : undefined,
        };
      });
    } catch (error) {
      const requestWasSuperseded =
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request) &&
        !requestState.cancelRequested;
      if (requestWasSuperseded) {
        return;
      }
      if (
        requestState.cancelRequested ||
        this.requestFreshness.wasCancelled(request)
      ) {
        await this.restorePreviousSessionReview(sessionId, previousReview);
        this.setSelectedSessionViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      await this.persistSessionReviewError(sessionId, fullCards, error);
      this.config.logger.warn('replay.review.session.failed', {
        module: 'replay',
        operation: 'session-review',
        error: error instanceof Error ? error.message : String(error),
      });
      const safeError = mapReviewGenerationError(
        error,
        'replay-session-review'
      );
      this.setSelectedSessionViewState(sessionId, {
        reviewStatus: 'error',
        errorMessage: safeError.message,
      });
    } finally {
      this.requestFreshness.finish(request);
    }
  }

  /** 只使用已完成单卡复盘直接生成整轮结果。 */
  public async generateDirectly(
    /** 当前面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    const useCase = this.config.sessionReviewUseCase;
    const session = this.findSession(sessionId);
    if (!useCase) {
      this.config.logger.warn('replay.review.session.skipped', {
        reason: 'session_review_use_case_not_configured',
        sessionId,
      });
      return;
    }
    if (!session || session.id !== sessionId) {
      this.config.logger.warn('replay.review.session.skipped', {
        reason: 'missing_selected_session',
        sessionId,
      });
      return;
    }
    this.resetCancellation(sessionId);
    const requestState = this.getRequestState(sessionId);
    const request = this.requestFreshness.begin(
      this.resolveScopeKey('replay-session-review', sessionId)
    );
    let cards: InterviewCard[] = [];
    let previousReview: unknown;
    try {
      const persistedCards =
        await this.config.facade.listFullCardsForExport(sessionId);
      cards = await this.normalizeCardsForAggregation(persistedCards);
      const inputHash = await resolveCandidateSessionReviewInputHash(cards);
      const readyCardCount = cards.filter(isIntervieweeCardReviewReady).length;
      previousReview = await this.markSessionReviewGenerating(sessionId, cards);
      const scopeKey = this.resolveScopeKey('replay-session-review', sessionId);
      this.setSelectedSessionViewState(sessionId, {
        reviewStatus: 'generating',
        reviewProgress: {
          phase: 'generating_session',
          completed: readyCardCount,
          total: cards.length,
        },
      });
      const outcome = await this.executeWithRequestScope(
        sessionId,
        scopeKey,
        () =>
          useCase.generate({
            session,
            cards,
            isResultCurrent: async () => {
              if (
                requestState.cancelRequested ||
                !this.requestFreshness.isCurrent(request)
              ) {
                return false;
              }
              const latestCards =
                await this.config.facade.listFullCardsForExport(sessionId);
              const latestNormalized =
                await this.normalizeCardsForAggregation(latestCards);
              return (
                this.hasSameCardIds(
                  latestCards,
                  cards.map(card => card.cardId)
                ) &&
                (await resolveCandidateSessionReviewInputHash(
                  latestNormalized
                )) === inputHash
              );
            },
          })
      );
      if (
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request)
      ) {
        return;
      }
      const resultDiscarded = !this.applySessionReviewTerminalOutcome(
        sessionId,
        outcome
      );
      if (requestState.cancelRequested || resultDiscarded) {
        await this.restorePreviousSessionReview(sessionId, previousReview);
      }
      this.setSelectedSessionViewState(sessionId, {
        reviewStatus:
          requestState.cancelRequested || resultDiscarded
            ? 'idle'
            : isUsableAiTaskBusinessPersistenceFailure<SessionReviewMetadataContainer>(
                  outcome
                )
              ? 'error'
              : 'ready',
      });
    } catch (error) {
      if (
        !this.requestFreshness.isCurrent(request) &&
        !this.requestFreshness.wasCancelled(request)
      ) {
        return;
      }
      if (requestState.cancelRequested) {
        await this.restorePreviousSessionReview(sessionId, previousReview);
        this.setSelectedSessionViewState(sessionId, { reviewStatus: 'idle' });
        return;
      }
      await this.persistSessionReviewError(sessionId, cards, error);
      const safeError = mapReviewGenerationError(
        error,
        'replay-session-review'
      );
      this.setSelectedSessionViewState(sessionId, {
        reviewStatus: 'error',
        errorMessage: safeError.message,
      });
      throw error;
    } finally {
      this.requestFreshness.finish(request);
    }
  }

  /** 恢复整轮复盘：有旧报告时清理尝试，没有旧结果时回到空态。 */
  public async restore(
    /** 中文：待恢复结果所属的面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    const session = this.findSession(sessionId);
    if (!session) return;
    const restored = restoreSessionReviewMetadata(session.metadata);
    if (!restored.changed) return;
    await this.config.updateSession(sessionId, {
      metadata: restored.metadata ?? {},
    });
    this.updateLocalSessionReview(sessionId, restored.metadata?.review);
    this.setSelectedSessionViewState(sessionId, {
      reviewStatus: restored.metadata?.review ? 'ready' : 'idle',
      errorMessage: undefined,
    });
  }

  /** 取消当前单卡补齐、音频补齐或整轮复盘请求。 */
  public cancel(
    /** 要取消的目标会话；缺省时取消当前页面会话。 */
    sessionId?: string
  ): void {
    const targetSessionId =
      sessionId ?? this.config.state.getViewState().selectedSessionId;
    if (!targetSessionId) return;
    const requestState = this.getRequestState(targetSessionId);
    requestState.cancelRequested = true;
    this.requestFreshness.cancel(
      this.resolveScopeKey('replay-session-review', targetSessionId)
    );
    this.config.boundAudioTranscription.cancel(targetSessionId);
    const activeRequestScopeKey = requestState.activeRequest?.scopeKey;
    if (this.config.ai?.aiFacade && activeRequestScopeKey) {
      this.config.cardReviewWorkflow.cancelByScope(activeRequestScopeKey);
      cancelUnifiedAiRequest({
        aiFacade: this.config.ai.aiFacade,
        reason: 'user_interrupt',
        scopeKey: activeRequestScopeKey,
      });
    }
    if (!activeRequestScopeKey) {
      this.closeLocalSessionReviewOnFailure(
        targetSessionId,
        [],
        new Error('generation_interrupted')
      );
    }
    this.setSelectedSessionViewState(targetSessionId, previous =>
      previous.reviewStatus === 'error' ? {} : { reviewStatus: 'idle' }
    );
  }
}
