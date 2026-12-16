// Replay 会话、卡片与候选人回答更新及 stale 传播协调器。

import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
  ReplayCardDetail,
} from 'shared/interview-replay/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';

import {
  clearNextQuestionDraft,
  markInterviewerAssessmentStale,
  markInterviewerSessionReviewStale,
} from '../../interviewerReview/interviewerReviewMetadata';
import { buildCardReviewInput } from '../../review/reviewInput';
import { markCardReviewStaleIfInputChanged } from '../../review/reviewMetadata';
import type { ReplayStateStore } from '../read/interviewReplayState';
import { mergeReplayCardTaskMetadata } from '../replayCardTaskMetadata';

export interface ReplayMutationCoordinatorConfig {
  /** 回放详情和完整卡片读取端口。 */
  facade: InterviewReplayFacade;
  /** 领域日志端口。 */
  logger: Logger;
  /** Replay 共享视图状态仓库。 */
  state: ReplayStateStore;
  /** 将会话补丁写入底层持久化并同步列表。 */
  persistSessionUpdate: (
    sessionId: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 将卡片补丁写入底层持久化并同步详情。 */
  persistCardUpdate: (
    sessionId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<void>;
  /** 读取当前页或音频补齐暂存的卡片。 */
  getCard: (sessionId: string, cardId: string) => InterviewCard | undefined;
  /** 标记面试官整轮评分已过期。 */
  markInterviewerSessionReviewStale: (sessionId: string) => Promise<void>;
  /** 标记面试者整轮复盘已过期。 */
  markCandidateSessionReviewStale: (sessionId: string) => Promise<void>;
}

/** 统一处理 Replay 更新、输入指纹和复盘/评分失效传播。 */
export class ReplayMutationCoordinator {
  constructor(private readonly config: ReplayMutationCoordinatorConfig) {}

  /** 将卡片补丁合并到当前内存视图。 */
  public mergeLocalCardPatch(
    /** 当前面试会话 ID；用于避免同 cardId 在不同会话间串写。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 需要合并到内存视图的卡片补丁。 */
    patch: InterviewCardUpdate
  ): void {
    this.config.state.setViewState(previous => ({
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
    }));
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
      metadata: {
        ...(detail.metadata ?? {}),
        ...(card.metadata ?? {}),
      },
    };
  }

  /** 合并当前卡片列表项与完整详情。 */
  public async resolveReviewCard(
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

  /** 读取不受 UI 搜索和分页影响的完整卡片快照。 */
  public loadFullCards(
    /** 当前面试会话 ID。 */
    sessionId: string
  ): Promise<InterviewCard[]> {
    return this.config.facade.listFullCardsForExport(sessionId);
  }

  /** 中文：页面切换后补读目标会话卡片，保证 AI 写回仍能执行 stale 传播。 */
  private async resolveMutationCard(
    /** 中文：本次卡片写回所属的面试会话 ID。 */
    sessionId: string,
    /** 中文：本次卡片写回所属的稳定卡片 ID。 */
    cardId: string
  ): Promise<InterviewCard | undefined> {
    const visibleCard = this.config.getCard(sessionId, cardId);
    if (visibleCard) return visibleCard;
    try {
      const cards = await this.loadFullCards(sessionId);
      return cards.find(card => card.cardId === cardId);
    } catch (error) {
      // 中文：补读失败不能阻断原有卡片写回，只跳过依赖完整输入的失效传播。
      this.config.logger.warn('replay.card.mutation.target.read.failed', {
        module: 'replay',
        operation: 'resolve-mutation-card',
        sessionId,
        cardId,
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  /** 更新会话，并在上下文变化时传播评分 stale 状态。 */
  public async updateSession(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 会话字段与 metadata 补丁。 */
    patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    const viewState = this.config.state.getViewState();
    const currentSession: InterviewSession | null | undefined =
      viewState.selectedSession?.id === sessionId
        ? viewState.selectedSession
        : await this.config.facade.getSession(sessionId);
    const currentContext = currentSession?.metadata?.interviewContext;
    const nextContext = patch.metadata?.interviewContext;
    const contextChanged =
      patch.metadata !== undefined &&
      Object.hasOwn(patch.metadata, 'interviewContext') &&
      JSON.stringify(currentContext ?? null) !==
        JSON.stringify(nextContext ?? null);
    if (!contextChanged) {
      await this.config.persistSessionUpdate(sessionId, patch, commitContext);
      return;
    }
    const cards = await this.loadFullCards(sessionId);
    const metadata = markInterviewerSessionReviewStale(
      {
        ...(currentSession?.metadata ?? {}),
        ...(patch.metadata ?? {}),
      },
      Date.now()
    );
    await this.config.persistSessionUpdate(
      sessionId,
      { ...patch, metadata },
      commitContext
    );
    for (const card of cards) {
      await this.persistCardUpdate(sessionId, card.cardId, {
        metadata: clearNextQuestionDraft(
          markInterviewerAssessmentStale(card.metadata, Date.now())
        ),
      }, commitContext);
    }
  }

  /** 持久化已完成业务派生的卡片补丁。 */
  public async persistCardUpdate(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前卡片 ID。 */
    cardId: string,
    /** 已完成业务状态派生的卡片补丁。 */
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    await this.config.persistCardUpdate(
      sessionId,
      cardId,
      patch,
      commitContext
    );
    this.mergeLocalCardPatch(sessionId, cardId, patch);
  }

  /** 更新卡片，并在评分输入变化时传播 stale 状态。 */
  public async updateCard(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前卡片 ID。 */
    cardId: string,
    /** 卡片字段与 metadata 补丁。 */
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    const assessmentInputChanged =
      Object.hasOwn(patch, 'questionText') ||
      Object.hasOwn(patch, 'summary') ||
      Object.hasOwn(patch, 'keyPoints') ||
      Object.hasOwn(patch, 'explanation');
    if (!assessmentInputChanged) {
      await this.persistCardUpdate(sessionId, cardId, patch, commitContext);
      return;
    }
    const card = await this.resolveMutationCard(sessionId, cardId);
    const reviewCard = card
      ? await this.resolveReviewCard(sessionId, card)
      : undefined;
    let metadata = clearNextQuestionDraft(
      markInterviewerAssessmentStale(
        { ...(card?.metadata ?? {}), ...(patch.metadata ?? {}) },
        Date.now()
      )
    );
    if (reviewCard) {
      const reviewInput = await buildCardReviewInput({
        ...reviewCard,
        ...patch,
        metadata,
      });
      metadata = markCardReviewStaleIfInputChanged(
        metadata,
        reviewInput.inputHash
      );
    }
    await this.persistCardUpdate(
      sessionId,
      cardId,
      { ...patch, metadata },
      commitContext
    );
    await this.config.markCandidateSessionReviewStale(sessionId);
    await this.config.markInterviewerSessionReviewStale(sessionId);
  }

  /** 保存候选人回答并同步单卡复盘和面试官评分 stale 状态。 */
  public async updateCandidateAnswer(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前卡片 ID。 */
    cardId: string,
    /** 新的候选人回答文本。 */
    text: string,
    /** 回答文本来源。 */
    source: 'manual' | 'capture_draft' | 'audio_transcription' = 'manual'
  ): Promise<void> {
    const existingCard = this.config.getCard(sessionId, cardId);
    const reviewCard = existingCard
      ? await this.resolveReviewCard(sessionId, existingCard)
      : undefined;
    const metadataWithAnswer: Record<string, unknown> = {
      ...(reviewCard?.metadata ?? existingCard?.metadata ?? {}),
      candidateAnswerText: text,
      candidateAnswerSource: source,
      candidateAnswerUpdatedAt: Date.now(),
    };
    let metadata = metadataWithAnswer;
    if (
      metadataWithAnswer.review &&
      typeof metadataWithAnswer.review === 'object' &&
      reviewCard
    ) {
      const reviewInput = await buildCardReviewInput({
        ...reviewCard,
        metadata: metadataWithAnswer,
      });
      metadata = markCardReviewStaleIfInputChanged(
        metadataWithAnswer,
        reviewInput.inputHash
      );
    }
    metadata = clearNextQuestionDraft(
      markInterviewerAssessmentStale(metadata, Date.now())
    );
    await this.updateCard(sessionId, cardId, { metadata });
    try {
      await this.config.markCandidateSessionReviewStale(sessionId);
      await this.config.markInterviewerSessionReviewStale(sessionId);
    } catch (error) {
      this.config.logger.warn(
        'replay.interviewer.session-review.invalidate.failed',
        {
          sessionId,
          cardId,
          message: error instanceof Error ? error.message : String(error),
        }
      );
    }
  }
}
