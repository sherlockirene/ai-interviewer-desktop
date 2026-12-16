import type {
  ReplayReviewStatus,
  SessionReviewProgress,
} from 'renderer/application/types/InterviewReplayTypes';
import { isUsableAiTaskBusinessPersistenceFailure } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskBusinessTerminalResult } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { InterviewSessionUpdate } from 'shared/interview-replay/types';

import { mapReviewGenerationError } from '../review/reviewGenerationError';
import type {
  CandidateAssessmentCard,
  CandidateAssessmentGenerateResult,
  CandidateAssessmentSession,
} from './CandidateAssessmentUseCase';
import {
  type InterviewerSessionReviewExecutor,
  type InterviewerSessionReviewLocalResult,
  InterviewerSessionReviewUseCase,
} from './InterviewerSessionReviewUseCase';
import { isInterviewerAssessmentCurrent } from './interviewerAssessmentValidity';
import {
  markInterviewerSessionReviewStale,
  readInterviewerAssessment,
  readInterviewerSessionReview,
  writeInterviewerSessionReviewError,
  writeInterviewerSessionReviewGenerating,
} from './interviewerReviewMetadata';
import { resolveInterviewerSessionReviewInputHash } from './interviewerSessionReviewFingerprint';

/** 整轮面试官评分协调服务依赖。 */
export type InterviewerSessionReviewServiceDeps = {
  /** 整轮评分 AI 执行器；缺失时仅保留状态失效能力。 */
  aiExecutor?: InterviewerSessionReviewExecutor;
  /** 读取最新会话及其面试上下文。 */
  getSession: (
    /** 当前面试会话 ID。 */
    sessionId: string
  ) => CandidateAssessmentSession | undefined;
  /** 读取本轮所有包含参考答案字段的完整卡片。 */
  getFullCards: (
    /** 当前面试会话 ID。 */
    sessionId: string
  ) => Promise<CandidateAssessmentCard[]>;
  /** 写回整轮评分 metadata。 */
  updateSession: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 会话持久化补丁。 */
    patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
  /** 在统一 AI request scope 中执行整轮请求。 */
  executeWithRequestScope: <T>(
    /** 当前请求所属的面试会话 ID。 */
    sessionId: string,
    /** 当前请求作用域键。 */
    scopeKey: string,
    /** 实际整轮评分操作。 */
    operation: () => Promise<T>
  ) => Promise<T>;
  /** 查询目标会话的整轮任务是否已收到用户取消。 */
  isCancellationRequested: (
    /** 需要查询取消状态的目标会话。 */
    sessionId: string
  ) => boolean;
  /** 返回目标会话当前 UI 已知的卡片总数，用于立即展示遮罩。 */
  getKnownCardCount: (
    /** 需要查询卡片数量的目标会话。 */
    sessionId: string
  ) => number;
  /** 生成一张缺失或过期卡片的面试官评分。 */
  generateAssessment: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 当前需要补齐的卡片 ID。 */
    cardId: string
  ) => Promise<CandidateAssessmentGenerateResult | undefined>;
  /** 在任何单卡 AI 请求前补齐卡片缺失的音频文本。 */
  completeMissingText?: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 需要检查问题/回答缺失文本的卡片。 */
    card: CandidateAssessmentCard
  ) => Promise<void>;
  /** 将批处理状态同步给 facade 的视图状态仓库。 */
  onBatchStateChange: (
    /** 当前整轮批处理状态与可见进度。 */
    state: InterviewerSessionReviewBatchState
  ) => void;
  /** 当前时间函数；用于稳定状态时间戳。 */
  now: () => number;
};

/** 面试官整轮补齐任务对 UI 暴露的最小状态。 */
export type InterviewerSessionReviewBatchState = {
  /** 当前批处理所属的面试会话 ID；用于阻止后台进度污染其他会话页面。 */
  sessionId: string;
  /** 当前整轮任务状态。 */
  status: ReplayReviewStatus;
  /** 当前补齐或汇总进度。 */
  progress?: SessionReviewProgress;
  /** 失败时可展示的安全错误文本。 */
  errorMessage?: string;
};

/** 整轮评分调用参数。 */
export type InterviewerSessionReviewGenerateInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 本次批处理从哪个阶段开始；缺失时从音频检查开始。 */
  startPhase?: SessionReviewProgress['phase'];
  /** 中文：流程身份仍有效时为 true；旧流程不得写入整轮结果。 */
  isResultCurrent?: () => boolean;
};

/** 中文：整轮任务返回的业务结果；持久化失败时必须把可展示结果和终态一起上交。 */
export type InterviewerSessionReviewGenerateResult =
  | 'completed'
  | 'discarded'
  | AiTaskBusinessTerminalResult<InterviewerSessionReviewLocalResult>;

/** 中文：结果已生成但未落盘时，所有面试官整轮入口共用的页面提示。 */
export const INTERVIEWER_SESSION_REVIEW_NOT_SAVED_MESSAGE =
  '整轮评价已生成，但尚未保存。';

/** 中文：单卡评分已生成但未保存时，中止整轮汇总并保留已展示评分。 */
export const INTERVIEWER_ASSESSMENT_NOT_SAVED_MESSAGE =
  '单卡评分已生成，但尚未保存。';

/** 统一有效指纹过滤、生成状态、错误与取消恢复。 */
export class InterviewerSessionReviewService {
  private readonly useCase?: InterviewerSessionReviewUseCase;

  public constructor(
    /** 整轮评分所需的读取、写入、取消和 AI 依赖。 */
    private readonly deps: InterviewerSessionReviewServiceDeps
  ) {
    this.useCase = deps.aiExecutor
      ? new InterviewerSessionReviewUseCase({
          aiExecutor: deps.aiExecutor,
          updateSession: deps.updateSession,
          now: deps.now,
        })
      : undefined;
  }

  /** 当前服务是否具备实际发起整轮评分请求的 AI 能力。 */
  public isGenerationConfigured(): boolean {
    return Boolean(this.useCase);
  }

  public async generate(
    /** 本次整轮评分目标。 */
    input: InterviewerSessionReviewGenerateInput
  ): Promise<InterviewerSessionReviewGenerateResult> {
    const useCase = this.useCase;
    const session = this.deps.getSession(input.sessionId);
    if (!useCase || !session) return 'completed';
    const cards = await this.deps.getFullCards(input.sessionId);
    const cardsWithValidity: Array<
      CandidateAssessmentCard & { assessmentInputMatches: boolean }
    > = [];
    for (const card of cards) {
      cardsWithValidity.push({
        ...card,
        assessmentInputMatches: await isInterviewerAssessmentCurrent(
          card,
          session
        ),
      });
    }
    const assessedCardIds = cardsWithValidity
      .filter(card => {
        const assessment = readInterviewerAssessment(card.metadata);
        return (
          assessment?.version === 2 &&
          assessment.status === 'ready' &&
          Boolean(assessment.result) &&
          Boolean(assessment.scoreProfile) &&
          card.assessmentInputMatches
        );
      })
      .map(card => card.cardId);
    const unassessedCardIds = cardsWithValidity
      .filter(card => !assessedCardIds.includes(card.cardId))
      .map(card => card.cardId);
    const previousReview = readInterviewerSessionReview(session.metadata);
    const inputHash = await resolveInterviewerSessionReviewInputHash({
      session,
      cards,
    });
    if (input.isResultCurrent && !input.isResultCurrent()) {
      return 'discarded';
    }
    await this.deps.updateSession(input.sessionId, {
      metadata: writeInterviewerSessionReviewGenerating(
        session.metadata ?? {},
        { assessedCardIds, unassessedCardIds, now: this.deps.now() }
      ),
    });
    try {
      const outcome = await this.deps.executeWithRequestScope(
        input.sessionId,
        `interviewer-session-review:session:${input.sessionId}`,
        () =>
          useCase.generate({
            session: this.deps.getSession(input.sessionId) ?? session,
            cards: cardsWithValidity,
            isResultCurrent: async () => {
              if (
                this.deps.isCancellationRequested(input.sessionId) ||
                (input.isResultCurrent && !input.isResultCurrent())
              ) {
                return false;
              }
              const latestSession = this.deps.getSession(input.sessionId);
              if (!latestSession) return false;
              const latestCards = await this.deps.getFullCards(input.sessionId);
              return (
                (await resolveInterviewerSessionReviewInputHash({
                  session: latestSession,
                  cards: latestCards,
                })) === inputHash
              );
            },
          })
      );
      if (outcome === 'discarded') return 'discarded';
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return 'discarded';
      }
      if (this.deps.isCancellationRequested(input.sessionId)) {
        await this.restorePreviousReview(input.sessionId, previousReview);
      }
      return isUsableAiTaskBusinessPersistenceFailure<InterviewerSessionReviewLocalResult>(
        outcome
      )
        ? outcome
        : 'completed';
    } catch (error) {
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return 'discarded';
      }
      if (this.deps.isCancellationRequested(input.sessionId)) {
        await this.restorePreviousReview(input.sessionId, previousReview);
        return 'completed';
      }
      const latestSession = this.deps.getSession(input.sessionId) ?? session;
      await this.deps.updateSession(input.sessionId, {
        metadata: writeInterviewerSessionReviewError(
          latestSession.metadata ?? {},
          {
            assessedCardIds,
            unassessedCardIds,
            error: mapReviewGenerationError(
              error,
              'interviewer-session-review'
            ),
            now: this.deps.now(),
          }
        ),
      });
      throw error;
    }
  }

  /** 补齐全部无效单卡评分后生成整轮评分。 */
  public async generateWithMissing(
    /** 本次整轮补齐目标。 */
    input: InterviewerSessionReviewGenerateInput
  ): Promise<InterviewerSessionReviewGenerateResult> {
    const startPhase = input.startPhase ?? 'transcribing_audio';
    const knownTotal = this.deps.getKnownCardCount(input.sessionId);
    /** 最近一次已发布的阶段进度；失败时原样保留给阶段级重试。 */
    let currentProgress: SessionReviewProgress = {
      phase: startPhase,
      completed: startPhase === 'generating_session' ? knownTotal : 0,
      total: knownTotal,
      currentCardIndex:
        startPhase === 'generating_session' || knownTotal === 0 ? undefined : 1,
    };
    const publishBatchState = (
      /** 中文：当前会话即将发布的批处理状态。 */
      state: Omit<InterviewerSessionReviewBatchState, 'sessionId'>
    ): void => {
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return;
      }
      this.deps.onBatchStateChange({
        sessionId: input.sessionId,
        ...state,
      });
    };
    const publishProgress = (
      /** 即将发布并保存的最新阶段进度。 */ progress: SessionReviewProgress
    ): void => {
      currentProgress = progress;
      publishBatchState({ status: 'generating', progress });
    };
    publishProgress(currentProgress);
    try {
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return 'discarded';
      }
      const session = this.deps.getSession(input.sessionId);
      if (!session) {
        publishBatchState({ status: 'idle' });
        return 'completed';
      }
      let cards = await this.deps.getFullCards(input.sessionId);
      if (startPhase === 'transcribing_audio') {
        let audioCompleted = 0;
        for (const card of cards) {
          if (
            this.deps.isCancellationRequested(input.sessionId) ||
            (input.isResultCurrent && !input.isResultCurrent())
          ) {
            publishBatchState({ status: 'idle' });
            return 'discarded';
          }
          publishProgress({
            phase: 'transcribing_audio',
            completed: audioCompleted,
            total: cards.length,
            currentCardIndex: audioCompleted + 1,
          });
          await this.deps.completeMissingText?.(input.sessionId, card);
          audioCompleted += 1;
        }
        if (this.deps.completeMissingText) {
          cards = await this.deps.getFullCards(input.sessionId);
        }
      }
      if (startPhase !== 'generating_session') {
        const cardsToAssess: CandidateAssessmentCard[] = [];
        for (const card of cards) {
          // 没有回答的题目不评分，保留为本轮未评价题目。
          const answer = card.metadata?.candidateAnswerText;
          if (typeof answer !== 'string' || !answer.trim()) continue;
          if (!(await isInterviewerAssessmentCurrent(card, session))) {
            cardsToAssess.push(card);
          }
        }
        let completed = cards.length - cardsToAssess.length;
        publishProgress({
          phase: 'reviewing_cards',
          completed,
          total: cards.length,
          currentCardIndex:
            cardsToAssess.length > 0 ? completed + 1 : undefined,
        });

        for (const card of cardsToAssess) {
          if (
            this.deps.isCancellationRequested(input.sessionId) ||
            (input.isResultCurrent && !input.isResultCurrent())
          ) {
            publishBatchState({ status: 'idle' });
            return 'discarded';
          }
          const assessmentOutcome = await this.deps.generateAssessment(
            input.sessionId,
            card.cardId
          );
          if (isUsableAiTaskBusinessPersistenceFailure(assessmentOutcome)) {
            /** 中文：不让缺失的单卡评分继续进入整轮 AI 聚合。 */
            throw new Error(INTERVIEWER_ASSESSMENT_NOT_SAVED_MESSAGE);
          }
          completed += 1;
          publishProgress({
            phase: 'reviewing_cards',
            completed,
            total: cards.length,
            currentCardIndex:
              completed < cards.length ? completed + 1 : undefined,
          });
        }
      }
      if (
        this.deps.isCancellationRequested(input.sessionId) ||
        (input.isResultCurrent && !input.isResultCurrent())
      ) {
        publishBatchState({ status: 'idle' });
        return 'discarded';
      }
      const progress: SessionReviewProgress = {
        phase: 'generating_session',
        completed: cards.length,
        total: cards.length,
      };
      publishProgress(progress);
      const outcome = await this.generate(input);
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return 'discarded';
      }
      if (outcome === 'discarded') {
        publishBatchState({ status: 'idle' });
        return 'discarded';
      }
      if (
        isUsableAiTaskBusinessPersistenceFailure<InterviewerSessionReviewLocalResult>(
          outcome
        )
      ) {
        publishBatchState({
          status: 'error',
          errorMessage: INTERVIEWER_SESSION_REVIEW_NOT_SAVED_MESSAGE,
          progress,
        });
        return outcome;
      }
      publishBatchState(
        this.deps.isCancellationRequested(input.sessionId)
          ? { status: 'idle' }
          : { status: 'ready', progress }
      );
      return 'completed';
    } catch (error) {
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return 'discarded';
      }
      if (this.deps.isCancellationRequested(input.sessionId)) {
        publishBatchState({ status: 'idle' });
        return 'discarded';
      }
      publishBatchState({
        status: 'error',
        errorMessage: error instanceof Error ? error.message : String(error),
        progress: currentProgress,
      });
      throw error;
    }
  }

  /** 保留旧整轮结果并标记为过期。 */
  public async markStale(
    /** 当前面试会话 ID。 */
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

  private async restorePreviousReview(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 请求开始前的整轮评分；缺失表示原本尚未生成。 */
    previousReview: ReturnType<typeof readInterviewerSessionReview>
  ): Promise<void> {
    const latestSession = this.deps.getSession(sessionId);
    await this.deps.updateSession(sessionId, {
      metadata: {
        ...(latestSession?.metadata ?? {}),
        interviewerReview: previousReview,
      },
    });
  }
}
