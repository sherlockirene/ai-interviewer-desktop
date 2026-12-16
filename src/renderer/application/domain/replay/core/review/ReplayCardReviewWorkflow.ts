// 面试者模式单卡复盘生成、详情补全与精确取消工作流。

import type { Logger } from 'lib/logger/Logger';
import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';
import { buildReplayReviewRequestMeta } from 'renderer/application/flows/ai/aiRequestMeta';
import { isUsableAiTaskPersistenceFailureEvent } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { cancelUnifiedAiRequest } from 'renderer/application/flows/ai/cancelUnifiedAiRequest';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewCardUpdate,
  ReplayCardDetail,
} from 'shared/interview-replay/types';

import type { CardReviewUseCase } from '../../review/CardReviewUseCase';
import { mapReviewGenerationError } from '../../review/reviewGenerationError';
import { buildCardReviewInput } from '../../review/reviewInput';
import {
  mergeCardReviewError,
  mergeCardReviewGenerating,
} from '../../review/reviewMetadata';
import type { CardReviewInput, CardReviewMetadata } from '../../review/types';
import { isIntervieweeCardReviewReady } from '../../sessionReviewCoverage/sessionReviewCoverage';
import {
  type ReplayRequestFreshnessHandle,
  ReplayRequestFreshnessPolicy,
} from '../ai/ReplayRequestFreshnessPolicy';
import type { ReplayAiRuntime } from '../ai/replayAiRuntime';
import type { ReplayStateStore } from '../read/interviewReplayState';
import { mergeReplayCardTaskMetadata } from '../replayCardTaskMetadata';

export interface ReplayCardReviewWorkflowConfig {
  /** 回放详情读取端口。 */
  facade: InterviewReplayFacade;
  /** 领域日志端口。 */
  logger: Logger;
  /** Replay 共享视图状态仓库。 */
  state: ReplayStateStore;
  /** 可选 AI 运行时；用于精确取消请求。 */
  ai?: ReplayAiRuntime;
  /** 可选单卡复盘用例；缺失时保持复盘不可用。 */
  useCase?: CardReviewUseCase;
  /** 后台整轮批处理使用的单卡复盘用例；只持久化，不逐张同步当前页。 */
  batchUseCase?: CardReviewUseCase;
  /** 交互式单卡复盘更新后标记已有整轮复盘过期。 */
  markSessionReviewStale?: (
    /** 当前会话 ID。 */ sessionId: string
  ) => Promise<void>;
  /** 中文：恢复复盘失败尝试时使用的唯一卡片持久化入口。 */
  updateCard?: (
    /** 中文：待恢复结果所属的会话 ID。 */
    sessionId: string,
    /** 中文：待恢复结果所属的卡片 ID。 */
    cardId: string,
    /** 中文：去除失败尝试后的完整卡片 metadata。 */
    patch: InterviewCardUpdate
  ) => Promise<void>;
}

/** 单卡复盘生成策略。 */
export type ReplayCardReviewGenerateOptions = {
  /** 是否忽略相同输入的已完成结果。 */
  force?: boolean;
  /** 整轮后台批处理传入的完整卡片快照。 */
  cardSnapshot?: InterviewCard;
  /** 状态同步策略；交互模式同步当前页，批处理模式仅写持久层。 */
  stateSync?: 'interactive' | 'batch';
};

const isReadyReviewWithHash = (value: unknown, inputHash: string): boolean =>
  typeof value === 'object' &&
  value !== null &&
  ((value as { version?: unknown }).version === 1 ||
    (value as { version?: unknown }).version === 2) &&
  (value as { status?: unknown }).status === 'ready' &&
  (value as { inputHash?: unknown }).inputHash === inputHash;

const restoreCardReviewMetadata = (
  /** 中文：当前卡片 metadata，可能含失败尝试或旧错误态。 */
  metadata: Record<string, unknown> | undefined
): { metadata: Record<string, unknown> | undefined; changed: boolean } => {
  if (!metadata) return { metadata, changed: false };
  const review = metadata.review;
  if (typeof review !== 'object' || review === null) {
    return { metadata, changed: false };
  }
  const reviewRecord = review as Record<string, unknown>;
  const status = reviewRecord.status;
  const hasCanonicalResult = status === 'ready' || status === 'stale';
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

/** 执行单卡复盘并维护卡片级请求生命周期。 */
export class ReplayCardReviewWorkflow {
  /** 只判断卡片结果新鲜度；实际 transport 取消走统一取消入口。 */
  private readonly requestFreshness = new ReplayRequestFreshnessPolicy();

  constructor(private readonly config: ReplayCardReviewWorkflowConfig) {}

  private mergeLocalCardPatch(
    /** 当前请求所属会话；只允许更新仍展示该会话时的本地投影。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 需要合并到内存视图的卡片补丁。 */
    patch: InterviewCardUpdate
  ): void {
    this.config.state.setViewState(previous => {
      if (previous.selectedSessionId !== sessionId) return {};
      return {
        cards: previous.cards.map(card =>
          card.interviewId === sessionId && card.cardId === cardId
            ? {
                ...card,
                ...patch,
                metadata: mergeReplayCardTaskMetadata(
                  card.metadata,
                  patch.metadata
                ),
              }
            : card
        ),
      };
    });
  }

  private replaceLocalCardMetadata(
    /** 中文：当前请求所属会话；防止恢复动作写入其他会话。 */
    sessionId: string,
    /** 中文：待恢复的目标卡片 ID。 */
    cardId: string,
    /** 中文：恢复后的完整卡片 metadata。 */
    metadata: Record<string, unknown> | undefined
  ): void {
    this.config.state.setViewState(previous => {
      if (previous.selectedSessionId !== sessionId) return {};
      return {
        cards: previous.cards.map(card =>
          card.interviewId === sessionId && card.cardId === cardId
            ? { ...card, metadata }
            : card
        ),
      };
    });
  }

  private closeLocalCardReviewOnFailure(
    /** 当前面试会话 ID；只允许关闭当前可见会话的本地生成态。 */
    sessionId: string,
    /** 目标卡片 ID；用于定位需要退出 generating 的卡片。 */
    cardId: string,
    /** 当前请求句柄；避免旧请求覆盖同作用域的新请求。 */
    request: ReplayRequestFreshnessHandle,
    /** 已构建的复盘输入；可能因输入构建失败而不存在。 */
    reviewInput: CardReviewInput | undefined,
    /** AI 或结果交付阶段抛出的底层异常。 */
    error: unknown
  ): void {
    if (
      !this.requestFreshness.isCurrent(request) ||
      this.requestFreshness.wasCancelled(request)
    ) {
      return;
    }
    const currentCard = this.config.state
      .getViewState()
      .cards.find(
        item => item.interviewId === sessionId && item.cardId === cardId
      );
    const currentReview = currentCard?.metadata?.review;
    if (
      !currentReview ||
      typeof currentReview !== 'object' ||
      ((currentReview as { status?: unknown }).status !== 'generating' &&
        (currentReview as { attempt?: { status?: unknown } }).attempt
          ?.status !== 'generating')
    ) {
      return;
    }
    const inputHash =
      reviewInput?.inputHash ??
      (typeof (currentReview as { inputHash?: unknown }).inputHash === 'string'
        ? (currentReview as { inputHash: string }).inputHash
        : `pending:${cardId}`);
    const inputCompleteness =
      reviewInput?.inputCompleteness ??
      (
        currentReview as {
          inputCompleteness?: CardReviewInput['inputCompleteness'];
        }
      ).inputCompleteness ??
      'question_only';
    const safeError = mapReviewGenerationError(error, 'replay-card-review');
    const metadata = mergeCardReviewError(currentCard.metadata ?? {}, {
      inputHash,
      inputCompleteness,
      code: safeError.code,
      message: safeError.message,
      retryable: safeError.retryable,
    });
    this.mergeLocalCardPatch(sessionId, cardId, { metadata });
    this.config.state.setViewState(previous =>
      previous.selectedSessionId === sessionId
        ? { errorMessage: safeError.message }
        : {}
    );
  }

  /** 只清理卡片复盘自己的残留生成态，不改动评分或下一题任务。 */
  private closeStaleLocalCardReview(
    /** 当前面试会话 ID；用于限制本地状态更新范围。 */
    sessionId: string,
    /** 目标卡片 ID；用于定位复盘字段。 */
    cardId: string
  ): void {
    const viewState = this.config.state.getViewState();
    const card = viewState.cards.find(
      item => item.interviewId === sessionId && item.cardId === cardId
    );
    const currentReview = card?.metadata?.review;
    if (
      !card ||
      !currentReview ||
      typeof currentReview !== 'object' ||
      ((currentReview as { status?: unknown }).status !== 'generating' &&
        (currentReview as { attempt?: { status?: unknown } }).attempt
          ?.status !== 'generating')
    ) {
      return;
    }
    const inputHash =
      typeof (currentReview as { inputHash?: unknown }).inputHash === 'string'
        ? (currentReview as { inputHash: string }).inputHash
        : `pending:${cardId}`;
    const inputCompleteness =
      (
        currentReview as {
          inputCompleteness?: CardReviewInput['inputCompleteness'];
        }
      ).inputCompleteness ?? 'question_only';
    const safeError = mapReviewGenerationError(
      new Error('generation_interrupted'),
      'replay-card-review'
    );
    const metadata = mergeCardReviewError(card.metadata ?? {}, {
      inputHash,
      inputCompleteness,
      code: safeError.code,
      message: safeError.message,
      retryable: safeError.retryable,
    });
    this.mergeLocalCardPatch(sessionId, cardId, { metadata });
    this.config.state.setViewState(previous =>
      previous.selectedSessionId === sessionId
        ? { errorMessage: safeError.message }
        : {}
    );
  }

  private mergeCardWithDetail(
    card: InterviewCard,
    detail: ReplayCardDetail | null | undefined
  ): InterviewCard {
    if (!detail) return card;
    return {
      ...card,
      summary: detail.summary ?? card.summary,
      keyPoints: detail.keyPoints ?? card.keyPoints,
      explanation: detail.explanation ?? card.explanation,
      reasoning: detail.reasoning ?? card.reasoning,
      inputImages: detail.inputImages ?? card.inputImages,
      finalTokenUsage: detail.finalTokenUsage ?? card.finalTokenUsage,
      provider: detail.provider ?? card.provider,
      model: detail.model ?? card.model,
      performance: detail.performance ?? card.performance,
      metadata: { ...(detail.metadata ?? {}), ...(card.metadata ?? {}) },
    };
  }

  private async resolveReviewCard(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前分页中的卡片快照。 */
    card: InterviewCard
  ): Promise<InterviewCard> {
    const activeDetail = this.config.state.getViewState().activeCardDetail;
    if (
      activeDetail?.interviewId === sessionId &&
      activeDetail.cardId === card.cardId
    ) {
      return this.mergeCardWithDetail(card, activeDetail);
    }
    if (!this.config.facade.getCardDetail) return card;
    try {
      const detail = await this.config.facade.getCardDetail(
        sessionId,
        card.cardId
      );
      return this.mergeCardWithDetail(card, detail);
    } catch (error) {
      this.config.logger.warn('replay.review.card.detail.failed', {
        module: 'replay',
        operation: 'card-review-detail',
        cardId: card.cardId,
        error: error instanceof Error ? error.message : String(error),
      });
      return card;
    }
  }

  private async isReviewInputCurrent(
    /** 中文：当前请求固定的会话 ID。 */
    sessionId: string,
    /** 中文：当前请求固定的卡片 ID。 */
    cardId: string,
    /** 中文：请求启动时交给 TaskSpec 的输入哈希。 */
    inputHash: string,
    /** 中文：请求启动时使用的卡片快照，页面切换后仍可作为兜底。 */
    fallbackCard: InterviewCard
  ): Promise<boolean> {
    let currentCard = this.config.state
      .getViewState()
      .cards.find(
        item => item.interviewId === sessionId && item.cardId === cardId
      );
    if (!currentCard && this.config.facade.getCardDetail) {
      try {
        const detail = await this.config.facade.getCardDetail(
          sessionId,
          cardId
        );
        currentCard = detail
          ? {
              ...fallbackCard,
              ...detail,
              // 中文：页面已切换时以持久化详情中的最新业务输入为准；旧 generating 只用于展示保护。
              metadata: {
                ...(fallbackCard.metadata ?? {}),
                ...(detail.metadata ?? {}),
              },
            }
          : undefined;
      } catch {
        // 中文：页面已切换且详情暂不可读时，不把不可观测误判成输入变化。
        return true;
      }
    }
    if (!currentCard) return true;
    const currentInput = await buildCardReviewInput(currentCard);
    return currentInput.inputHash === inputHash;
  }

  private replaceLocalCardReview(
    /** 中文：当前复盘结果所属的会话。 */
    sessionId: string,
    /** 中文：当前复盘结果所属的卡片。 */
    cardId: string,
    /** 中文：复盘任务自己的终态，允许覆盖本地 generating。 */
    review: CardReviewMetadata
  ): void {
    this.config.state.setViewState(previous => {
      if (previous.selectedSessionId !== sessionId) return {};
      return {
        cards: previous.cards.map(item =>
          item.interviewId === sessionId && item.cardId === cardId
            ? {
                ...item,
                metadata: {
                  ...(item.metadata ?? {}),
                  review,
                },
              }
            : item
        ),
      };
    });
  }

  private resolveScopeKey(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ): string {
    const scopeKey = buildReplayReviewRequestMeta({
      taskType: 'replay-card-review',
      sessionId,
      cardId,
    }).scopeKey;
    if (!scopeKey) throw new Error('replay_card_review_scope_required');
    return scopeKey;
  }

  /** 生成或强制刷新指定卡片的复盘。 */
  public async generate(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 单卡复盘生成策略。 */
    options: ReplayCardReviewGenerateOptions = {}
  ): Promise<void> {
    const isBatch = options.stateSync === 'batch';
    const useCase = isBatch ? this.config.batchUseCase : this.config.useCase;
    if (!useCase) {
      this.config.logger.warn('replay.review.card.skipped', {
        reason: 'review_use_case_not_configured',
        interviewId: sessionId,
        cardId,
      });
      return;
    }
    const card = options.cardSnapshot
      ? options.cardSnapshot.interviewId === sessionId
        ? options.cardSnapshot
        : undefined
      : this.config.state
          .getViewState()
          .cards.find(
            item => item.interviewId === sessionId && item.cardId === cardId
          );
    if (!card) {
      this.config.logger.warn('replay.review.card.skipped', {
        reason: 'missing_card',
        interviewId: sessionId,
        cardId,
      });
      return;
    }
    const previousReview = card.metadata?.review;
    const scopeKey = this.resolveScopeKey(sessionId, cardId);
    const request = this.requestFreshness.begin(scopeKey);
    let reviewInput: CardReviewInput | undefined;
    try {
      if (!isBatch && (!isIntervieweeCardReviewReady(card) || options.force)) {
        this.mergeLocalCardPatch(sessionId, cardId, {
          metadata: mergeCardReviewGenerating(card.metadata ?? {}, {
            inputHash: `pending:${cardId}`,
            inputCompleteness: 'question_only',
          }),
        });
      }
      const reviewCard = isBatch
        ? card
        : await this.resolveReviewCard(sessionId, card);
      reviewInput = await buildCardReviewInput(reviewCard);
      if (!reviewInput.candidateAnswerText) {
        throw new Error('candidate_answer_required');
      }
      if (
        !options.force &&
        isReadyReviewWithHash(
          reviewCard.metadata?.review,
          reviewInput.inputHash
        )
      ) {
        if (!isBatch) {
          this.mergeLocalCardPatch(sessionId, cardId, {
            summary: reviewCard.summary,
            keyPoints: reviewCard.keyPoints,
            explanation: reviewCard.explanation,
            reasoning: reviewCard.reasoning,
            metadata: reviewCard.metadata,
          });
        }
        return;
      }
      if (!isBatch) {
        this.mergeLocalCardPatch(sessionId, cardId, {
          summary: reviewCard.summary,
          keyPoints: reviewCard.keyPoints,
          explanation: reviewCard.explanation,
          reasoning: reviewCard.reasoning,
          metadata: mergeCardReviewGenerating(reviewCard.metadata ?? {}, {
            inputHash: `pending:${cardId}`,
            inputCompleteness: 'question_only',
          }),
        });
      }
      const cardWithPendingMetadata =
        (isBatch
          ? undefined
          : this.config.state
              .getViewState()
              .cards.find(
                item => item.interviewId === sessionId && item.cardId === cardId
              )) ?? reviewCard;
      if (!isBatch) {
        this.mergeLocalCardPatch(sessionId, cardId, {
          metadata: mergeCardReviewGenerating(
            cardWithPendingMetadata.metadata ?? reviewCard.metadata ?? {},
            {
              inputHash: reviewInput.inputHash,
              inputCompleteness: reviewInput.inputCompleteness,
            }
          ),
        });
      }
      const latestCard =
        (isBatch
          ? undefined
          : this.config.state
              .getViewState()
              .cards.find(
                item => item.interviewId === sessionId && item.cardId === cardId
              )) ?? reviewCard;
      const outcome = await useCase.generate({
        sessionId,
        card: {
          ...reviewCard,
          metadata: {
            ...(reviewCard.metadata ?? {}),
            ...(latestCard.metadata ?? {}),
          },
        },
        force: options.force,
        isResultCurrent: () => this.requestFreshness.isCurrent(request),
        ...(isBatch
          ? {}
          : {
              isInputCurrent: (currentInput: CardReviewInput) =>
                this.isReviewInputCurrent(
                  sessionId,
                  cardId,
                  currentInput.inputHash,
                  reviewCard
                ),
            }),
      });
      const hasUsablePersistenceFailure = isUsableAiTaskPersistenceFailureEvent(
        outcome.terminalEvent
      );
      const review = outcome.review;
      if (!isBatch && hasUsablePersistenceFailure) {
        // 中文：持久化失败不能丢掉有效复盘；先保留当前页面结果并结束生成态。
        if (review?.status === 'stale') {
          this.replaceLocalCardReview(sessionId, cardId, review);
        } else if (review) {
          this.mergeLocalCardPatch(sessionId, cardId, {
            metadata: {
              review,
            },
          });
        }
      }
      if (!isBatch && !outcome.skipped && !hasUsablePersistenceFailure) {
        if (review?.status === 'stale') {
          this.replaceLocalCardReview(sessionId, cardId, review);
        }
        await this.config.markSessionReviewStale?.(sessionId);
      }
    } catch (error) {
      if (!isCancelledError(error)) {
        if (!isBatch) {
          this.closeLocalCardReviewOnFailure(
            sessionId,
            cardId,
            request,
            reviewInput,
            error
          );
        }
        throw error;
      }
    } finally {
      if (!isBatch && this.requestFreshness.wasCancelled(request)) {
        const latestCard = this.config.state
          .getViewState()
          .cards.find(
            item => item.interviewId === sessionId && item.cardId === cardId
          );
        this.mergeLocalCardPatch(sessionId, cardId, {
          metadata: {
            ...(latestCard?.metadata ?? card.metadata ?? {}),
            review: previousReview,
          },
        });
      }
      this.requestFreshness.finish(request);
    }
  }

  /** 恢复单卡复盘：有旧结果时清理尝试，没有旧结果时回到空态。 */
  public async restore(
    /** 中文：待恢复结果所属的面试会话 ID。 */
    sessionId: string,
    /** 中文：待恢复结果所属的卡片 ID。 */
    cardId: string
  ): Promise<void> {
    const card = this.config.state
      .getViewState()
      .cards.find(
        item => item.interviewId === sessionId && item.cardId === cardId
      );
    if (!card) return;
    const restored = restoreCardReviewMetadata(card.metadata);
    if (!restored.changed) return;
    const patch = { metadata: restored.metadata ?? {} };
    if (this.config.updateCard) {
      await this.config.updateCard(sessionId, cardId, patch);
    }
    this.replaceLocalCardMetadata(sessionId, cardId, restored.metadata);
    this.config.state.setViewState(previous =>
      previous.selectedSessionId === sessionId
        ? { errorMessage: undefined }
        : {}
    );
  }

  /** 取消指定卡片的单卡复盘请求。 */
  public cancel(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ): void {
    const scopeKey = this.resolveScopeKey(sessionId, cardId);
    const activeScopeKey = this.requestFreshness.cancel(scopeKey);
    if (activeScopeKey) {
      this.cancelUnifiedRequest(activeScopeKey);
      return;
    }

    const viewState = this.config.state.getViewState();
    if (viewState.selectedSessionId !== sessionId) {
      return;
    }
    const card = viewState.cards.find(
      item => item.interviewId === sessionId && item.cardId === cardId
    );
    if (!card) {
      return;
    }
    this.closeStaleLocalCardReview(sessionId, cardId);
  }

  /** 按整轮流程登记的 scope 标记当前单卡请求已取消。 */
  public cancelByScope(/** 当前 AI 请求作用域。 */ scopeKey: string): void {
    this.requestFreshness.cancelByScope(scopeKey);
  }

  private cancelUnifiedRequest(scopeKey: string | undefined): void {
    if (scopeKey && this.config.ai?.aiFacade) {
      cancelUnifiedAiRequest({
        aiFacade: this.config.ai.aiFacade,
        reason: 'user_interrupt',
        scopeKey,
      });
    }
  }
}
