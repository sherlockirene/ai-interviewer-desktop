import type {
  InterviewCardUpdate,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';

import {
  type CandidateAssessmentCard,
  type CandidateAssessmentExecutor,
  type CandidateAssessmentGenerateResult,
  type CandidateAssessmentSession,
  CandidateAssessmentUseCase,
  type NextQuestionSuggestionExecutor,
  resolveCandidateAssessmentInputHash,
} from './CandidateAssessmentUseCase';
import {
  markInterviewerSessionReviewStale,
  readInterviewerSessionReview,
  writeInterviewerAssessmentGenerating,
  writeNextQuestionDraftGenerating,
} from './interviewerReviewMetadata';

/** 面试官单题评分服务依赖。 */
export type InterviewerAssessmentServiceDeps = {
  /** 面试官评分 AI 执行器。 */
  aiExecutor?: CandidateAssessmentExecutor;
  /** 用户主动换题专用 AI 执行器，避免重复生成单题评分。 */
  nextQuestionExecutor?: NextQuestionSuggestionExecutor;
  /** 读取包含详情字段的最新卡片。 */
  getFullCard: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前卡片 ID。 */
    cardId: string
  ) => Promise<CandidateAssessmentCard | undefined>;
  /** 读取最新会话上下文。 */
  getSession: (
    /** 当前面试会话 ID。 */
    sessionId: string
  ) => CandidateAssessmentSession | undefined;
  /** 写回卡片 metadata。 */
  updateCard: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前卡片 ID。 */
    cardId: string,
    /** 卡片持久化补丁。 */
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
  /** 写回会话 metadata。 */
  updateSession: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 会话持久化补丁。 */
    patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
  /** 当前时间函数；用于稳定状态时间戳。 */
  now: () => number;
};

/** 单题评分服务调用参数。 */
export type InterviewerAssessmentGenerateInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 当前评分卡片 ID。 */
  cardId: string;
  /** AI 返回时判断本次请求是否仍可写入结果。 */
  isResultCurrent?: () => boolean;
};

/** 用户主动生成下一题草稿的参数。 */
export type InterviewerNextQuestionGenerateInput =
  InterviewerAssessmentGenerateInput & {
    /** 用户选择追问当前缺口或切换能力主题。 */
    nextQuestionIntent: NextQuestionGenerationIntent;
    /** 本次用户选择的面试难度。 */
    difficulty?: NextQuestionDifficulty;
  };

/** 统一评分生成状态、完整指纹、迟到保护和整轮 stale 传播。 */
export class InterviewerAssessmentService {
  private readonly useCase?: CandidateAssessmentUseCase;

  public constructor(
    /** 单题评分所需的读取、写入和 AI 依赖。 */
    private readonly deps: InterviewerAssessmentServiceDeps
  ) {
    this.useCase = deps.aiExecutor
      ? new CandidateAssessmentUseCase({
          aiExecutor: deps.aiExecutor,
          nextQuestionExecutor: deps.nextQuestionExecutor,
          updateCard: deps.updateCard,
          getCard: deps.getFullCard,
          getSession: deps.getSession,
          now: deps.now,
        })
      : undefined;
  }

  /** 当前服务是否具备实际发起评分请求的 AI 能力。 */
  public isGenerationConfigured(): boolean {
    return Boolean(this.useCase);
  }

  /** 当前服务是否具备独立生成下一题草稿的 AI 能力。 */
  public isNextQuestionGenerationConfigured(): boolean {
    return Boolean(this.useCase && this.deps.nextQuestionExecutor);
  }

  public async generate(
    /** 本次评分目标。 */
    input: InterviewerAssessmentGenerateInput
  ): Promise<CandidateAssessmentGenerateResult | undefined> {
    const useCase = this.useCase;
    if (!useCase) return undefined;
    const session = this.deps.getSession(input.sessionId);
    const card = await this.deps.getFullCard(input.sessionId, input.cardId);
    if (!session || !card) return undefined;

    const inputHash = await resolveCandidateAssessmentInputHash(card, session);
    const now = this.deps.now();
    const metadata = writeNextQuestionDraftGenerating(
      writeInterviewerAssessmentGenerating(card.metadata ?? {}, inputHash, now),
      { sourceCardId: input.cardId, now }
    );
    await this.deps.updateCard(input.sessionId, input.cardId, { metadata });

    const outcome = await useCase.generate({
      session,
      card: { ...card, metadata },
      isResultCurrent: input.isResultCurrent,
      onCommit: async commitContext => {
        const latestSession = this.deps.getSession(input.sessionId);
        if (!latestSession) {
          throw { code: 'retryable', reason: 'cancelled' };
        }
        // 尚无整轮结果时无需标记过期，单题评分仍应正常提交。
        if (!readInterviewerSessionReview(latestSession.metadata)) return;
        const patch: InterviewSessionUpdate = {
          metadata: markInterviewerSessionReviewStale(
            latestSession?.metadata,
            this.deps.now()
          ),
        };
        if (commitContext) {
          await this.deps.updateSession(
            input.sessionId,
            patch,
            commitContext
          );
        } else {
          await this.deps.updateSession(input.sessionId, patch);
        }
      },
    });
    return outcome;
  }

  /** 只重新生成下一题草稿，不覆盖当前已成功的单题评分。 */
  public async regenerateNextQuestion(
    /** 本次下一题重生成目标。 */
    input: InterviewerNextQuestionGenerateInput
  ): Promise<CandidateAssessmentGenerateResult | undefined> {
    const useCase = this.useCase;
    if (!useCase) return undefined;
    const session = this.deps.getSession(input.sessionId);
    const card = await this.deps.getFullCard(input.sessionId, input.cardId);
    if (!session || !card) return undefined;
    const now = this.deps.now();
    const metadata = writeNextQuestionDraftGenerating(card.metadata ?? {}, {
      sourceCardId: input.cardId,
      nextQuestionIntent: input.nextQuestionIntent,
      now,
    });
    await this.deps.updateCard(input.sessionId, input.cardId, { metadata });
    return useCase.regenerateNextQuestion({
      session,
      card: { ...card, metadata },
      nextQuestionIntent: input.nextQuestionIntent,
      isResultCurrent: input.isResultCurrent,
      difficulty: input.difficulty,
    });
  }

  /** 将已有整轮评分标记为过期并保留旧结果。 */
  public async markSessionReviewStale(
    /** 输入发生变化的面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    const session = this.deps.getSession(sessionId);
    if (!readInterviewerSessionReview(session?.metadata)) return;
    await this.deps.updateSession(sessionId, {
      metadata: markInterviewerSessionReviewStale(
        session?.metadata,
        this.deps.now()
      ),
    });
  }
}
