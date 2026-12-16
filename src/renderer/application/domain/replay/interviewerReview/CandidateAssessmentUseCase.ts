// 面试官单题评分和下一题草稿生成用例。
/**
 * File Size and Split Recommendation
 * 本文件超过 500 行，建议将评分交付、下一题重生成和持久化状态处理拆入独立文件，
 * 由 CandidateAssessmentUseCase 保持统一公共入口；本次先保持现有调用与交付边界。
 */

import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTerminalResult,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { isUsableAiTaskPersistenceFailureEvent } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionContext } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { InterviewCardUpdate } from 'shared/interview-replay/types';
import { buildInterviewPromptContext } from 'shared/interview-context/promptContext';
import type { InterviewContext } from 'shared/interview-context/types';
import { mapReviewGenerationError } from '../review/reviewGenerationError';
import { resolveAssessmentInputHash } from './assessmentInputFingerprint';
import { decideQuestionDirection, interviewerDirectionEvidence, readConsecutiveFollowUps } from './questionDirectionPolicy';
import { repeatsCandidateAnswer } from './nextQuestionDraftQuality';

import {
  clearNextQuestionDraft,
  readInterviewerAssessment,
  writeInterviewerAssessmentError,
  writeInterviewerAssessmentReady,
  writeNextQuestionDraftError,
  writeNextQuestionDraftGenerating,
  writeNextQuestionDraftReady,
} from './interviewerReviewMetadata';
import type {
  InterviewerAssessmentResult,
  NextQuestionReferenceAnswer,
} from './types';

/** 面试官单题评分 AI 任务输入。 */
export type CandidateAssessmentExecutorInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 当前评分卡片 ID。 */
  cardId: string;
  /** 当前问题文本。 */
  questionText: string;
  /** 当前问题参考答案；不得包含 reasoning。 */
  referenceAnswer: NextQuestionReferenceAnswer & { reasoning?: never };
  /** 候选人实际回答文本。 */
  candidateAnswerText: string;
  /** 会话级完整面试上下文，与 QA 链路使用同一 promptContext。 */
  interviewContext?: string;
  /** 候选人简历摘要。 */
  resumeSummary?: string;
  /** 岗位 JD 摘要。 */
  jobSummary?: string;
};

/** 面试官单题评分 AI 任务输出。 */
export type CandidateAssessmentExecutorResult = {
  /** 当前卡片的候选人回答评分。 */
  assessment: InterviewerAssessmentResult;
  /** 建议的下一题草稿内容。 */
  nextQuestion?: {
    /** 下一题题目文本。 */
    questionText: string;
    /** 下一题参考答案。 */
    referenceAnswer: NextQuestionReferenceAnswer;
    /** 推荐该题的原因。 */
    rationale: string;
    /** 创建下一张卡片时保留的可观察判分重点。 */
    evaluationFocus?: string[];
    /** 创建下一张卡片时保留的稳定难度。 */
    difficulty?: 'basic' | 'intermediate' | 'advanced';
  };
};

/** 单题评分结果在保存失败时仍可交给当前页面的本地卡片投影。 */
export type CandidateAssessmentLocalResult = {
  /** 中文：尚未写入持久化层、但已通过 TaskSpec 的卡片 metadata 补丁。 */
  patch: InterviewCardUpdate;
};

/** 单题评分用例的统一结果；未保存时禁止退化为普通 discarded。 */
export type CandidateAssessmentGenerateResult =
  | 'ready'
  | 'discarded'
  | AiTaskBusinessTerminalResult<CandidateAssessmentLocalResult>;

/** 面试官单题评分执行器；实现方必须复用现有 AI raw-result 链路。 */
export type CandidateAssessmentExecutor = {
  /** 生成当前卡评分和下一题建议。 */
  assessCandidateAnswer: (
    input: CandidateAssessmentExecutorInput
  ) => Promise<AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>>;
};

/** 独立换题执行器；只返回下一题，不得重新计算或写入当前题评分。 */
export type NextQuestionSuggestionExecutor = {
  /** 根据当前题事实生成新的下一题草稿。 */
  suggestNextQuestion: (
    /** 当前题、参考答案、候选回答和会话上下文。 */
    input: CandidateAssessmentExecutorInput & {
      /** 用户选择的追问或换题方向。 */
      nextQuestionIntent: NextQuestionGenerationIntent;
      /** 可选的历史、评价、知识及难度上下文；由调用方提供。 */
      questionContext?: NextQuestionContext;
    }
  ) => Promise<
    AiTaskBusinessDelivery<
      NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>
    >
  >;
};

/** 面试官单题评分用例依赖。 */
export type CandidateAssessmentUseCaseDeps = {
  /** 面试官评分 AI 执行器。 */
  aiExecutor: CandidateAssessmentExecutor;
  /** 用户主动换题所需的独立 AI 执行器；评分链路可在兼容期单独存在。 */
  nextQuestionExecutor?: NextQuestionSuggestionExecutor;
  /** 当前时间函数；用于测试稳定 metadata 时间。 */
  now: () => number;
  /** 写回当前卡片 metadata。 */
  updateCard: (
    sessionId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
  /** 读取最新卡片快照；用于丢弃候选人回答变化后的迟到评分。 */
  getCard?: (
    sessionId: string,
    cardId: string
  ) =>
    | CandidateAssessmentCard
    | undefined
    | Promise<CandidateAssessmentCard | undefined>;
  /** 读取最新会话上下文；用于阻止上下文变化后的迟到评分。 */
  getSession?: (
    sessionId: string
  ) =>
    | CandidateAssessmentSession
    | undefined
    | Promise<CandidateAssessmentSession | undefined>;
};

/** 可生成面试官评分的最小卡片快照。 */
export type CandidateAssessmentCard = {
  /** 当前卡片 ID。 */
  cardId: string;
  /** 卡片创建时间；整轮评价使用它恢复真实面试顺序。 */
  createdAt?: number;
  /** 当前问题文本。 */
  questionText: string;
  /** 参考答案摘要。 */
  summary?: string;
  /** 参考答案要点。 */
  keyPoints?: string[];
  /** 参考答案说明。 */
  explanation?: string;
  /** 流式思考过程；评分输入必须忽略。 */
  reasoning?: string;
  /** 卡片 metadata，包含 candidateAnswerText。 */
  metadata?: Record<string, unknown>;
};

/** 可生成面试官评分的最小会话快照。 */
export type CandidateAssessmentSession = {
  /** 当前面试会话 ID。 */
  id: string;
  /** 当前会话 metadata。 */
  metadata?: Record<string, unknown>;
};

const readCandidateAnswerText = (
  metadata: Record<string, unknown> | undefined
): string => {
  const value = metadata?.candidateAnswerText;
  return typeof value === 'string' ? value.trim() : '';
};

/** 从会话读取已保存的简历和岗位上下文。 */
export const readInterviewContextSummaries = (
  metadata: Record<string, unknown> | undefined
): Pick<
  CandidateAssessmentExecutorInput,
  'interviewContext' | 'resumeSummary' | 'jobSummary'
> => {
  const interviewContext = metadata?.interviewContext;
  if (
    !interviewContext ||
    typeof interviewContext !== 'object' ||
    Array.isArray(interviewContext)
  ) {
    return {};
  }
  const context = interviewContext as {
    promptContext?: unknown;
    resume?: { compactSummary?: unknown };
    jobDescription?: { compactSummary?: unknown };
  };
  const structuredContext = interviewContext as InterviewContext;
  const rebuilt = buildInterviewPromptContext(structuredContext.resume, structuredContext.jobDescription);
  return {
    interviewContext:
      rebuilt || (typeof context.promptContext === 'string' && context.promptContext.trim()
        ? context.promptContext.trim()
        : undefined),
    resumeSummary:
      typeof context.resume?.compactSummary === 'string'
        ? context.resume.compactSummary
        : undefined,
    jobSummary:
      typeof context.jobDescription?.compactSummary === 'string'
        ? context.jobDescription.compactSummary
        : undefined,
  };
};

export const resolveCandidateAssessmentInputHash = async (
  /** 当前完整卡片快照。 */
  card: CandidateAssessmentCard,
  /** 当前完整会话快照。 */
  session: CandidateAssessmentSession
): Promise<string> => {
  const context = readInterviewContextSummaries(session.metadata);
  return resolveAssessmentInputHash({
    questionText: card.questionText,
    referenceAnswer: {
      summary: card.summary ?? '',
      keyPoints: card.keyPoints ?? [],
      explanation: card.explanation ?? '',
    },
    candidateAnswerText: readCandidateAnswerText(card.metadata),
    interviewContext: JSON.stringify({
      promptContext: context.interviewContext ?? '',
      resumeSummary: context.resumeSummary ?? '',
      jobSummary: context.jobSummary ?? '',
    }),
  });
};

const isUsableNextQuestion = (
  value: CandidateAssessmentExecutorResult['nextQuestion']
): value is NonNullable<CandidateAssessmentExecutorResult['nextQuestion']> =>
  Boolean(
    value?.questionText.trim() &&
      value.referenceAnswer.summary.trim() &&
      value.referenceAnswer.keyPoints.some(point => point.trim()) &&
      value.referenceAnswer.explanation.trim() &&
      (value.evaluationFocus?.length ?? 0) > 0 &&
      value.difficulty
  );

export class CandidateAssessmentUseCase {
  constructor(private readonly deps: CandidateAssessmentUseCaseDeps) {}

  private async getLatestCard(input: {
    session: CandidateAssessmentSession;
    card: CandidateAssessmentCard;
  }): Promise<CandidateAssessmentCard | undefined> {
    if (!this.deps.getCard) {
      return input.card;
    }
    return await this.deps.getCard(input.session.id, input.card.cardId);
  }

  private async getLatestSession(
    /** 评分开始时的会话快照。 */
    session: CandidateAssessmentSession
  ): Promise<CandidateAssessmentSession | undefined> {
    if (!this.deps.getSession) {
      return session;
    }
    return await this.deps.getSession(session.id);
  }

  /** 保存 AI 请求前的本地校验状态；该路径不代表任何 AI 结果交付。 */
  private async persistLocalCardPatch(input: {
    /** 中文：需要更新的面试会话 ID。 */
    sessionId: string;
    /** 中文：需要更新的面试卡片 ID。 */
    cardId: string;
    /** 中文：本地校验产生的卡片 metadata 补丁。 */
    patch: InterviewCardUpdate;
  }): Promise<void> {
    await this.deps.updateCard(input.sessionId, input.cardId, input.patch);
  }

  /** 在公共交付边界内写入一份卡片结果，并可继续执行外层联动写入。 */
  private async persistCardPatch(input: {
    /** 中文：当前评分或下一题请求的统一业务交付对象。 */
    delivery: AiTaskBusinessDelivery<unknown>;
    /** 目标会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 已完成业务派生的卡片 metadata 补丁。 */
    patch: InterviewCardUpdate;
    /** 中文：同一次公共提交中需要联动的外层业务写入。 */
    onCommit?: (commitContext?: AiTaskCommitContext) => Promise<void>;
  }): Promise<AiTaskUserFacingTerminalEvent> {
    const persist = async (): Promise<boolean> => {
      const commitContext = input.delivery.commitContext;
      if (commitContext) {
        await this.deps.updateCard(
          input.sessionId,
          input.cardId,
          input.patch,
          commitContext
        );
      } else {
        await this.deps.updateCard(input.sessionId, input.cardId, input.patch);
      }
      if (input.onCommit) {
        await input.onCommit(commitContext);
      }
      return true;
    };
    const event = await input.delivery.complete({
      persist,
      ...(input.delivery.outcome.status === 'failed'
        ? { persistFailedOutcomeMetadata: true }
        : {}),
    });
    return event;
  }

  /** 中文：把一次持久化结果转换成业务结果或明确的丢弃信号。 */
  private toPersistenceResult(
    /** 中文：本次唯一业务提交对应的卡片补丁。 */
    patch: InterviewCardUpdate,
    /** 中文：公共终态协调器返回的唯一事件。 */
    event: AiTaskUserFacingTerminalEvent
  ): CandidateAssessmentGenerateResult | undefined {
    if (isUsableAiTaskPersistenceFailureEvent(event)) {
      return {
        result: { patch },
        terminalEvent: event,
      };
    }
    return event.status === 'discarded' ? 'discarded' : undefined;
  }

  public async generate(input: {
    session: CandidateAssessmentSession;
    card: CandidateAssessmentCard;
    /** AI 返回时判断本次请求是否仍可写入结果。 */
    isResultCurrent?: () => boolean;
    /** 中文：在同一受保护提交内执行外层业务的最终联动写入。 */
    onCommit?: (commitContext?: AiTaskCommitContext) => Promise<void>;
  }): Promise<CandidateAssessmentGenerateResult> {
    let inputHash: string | undefined;
    /** 中文：主评分请求的统一业务交付对象。 */
    let assessmentDelivery:
      | AiTaskBusinessDelivery<CandidateAssessmentExecutorResult>
      | undefined;
    /** 中文：补偿下一题请求的统一业务交付对象。 */
    let nextQuestionDelivery:
      | AiTaskBusinessDelivery<
          NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>
        >
      | undefined;
    const discard = async (
      /** 中文：需要结束的具体 AI 子请求；缺省结束主评分请求。 */
      delivery: AiTaskBusinessDelivery<unknown> | undefined = assessmentDelivery
    ): Promise<'discarded'> => {
      if (delivery) await delivery.discard();
      return 'discarded';
    };
    try {
      const candidateAnswerText = readCandidateAnswerText(input.card.metadata);
      if (!candidateAnswerText) {
        throw new Error('candidate_answer_required');
      }
      inputHash = await resolveCandidateAssessmentInputHash(
        input.card,
        input.session
      );
      const interviewContextSummaries = readInterviewContextSummaries(
        input.session.metadata
      );
      assessmentDelivery = await this.deps.aiExecutor.assessCandidateAnswer({
        sessionId: input.session.id,
        cardId: input.card.cardId,
        questionText: input.card.questionText,
        referenceAnswer: {
          summary: input.card.summary ?? '',
          keyPoints: input.card.keyPoints ?? [],
          explanation: input.card.explanation ?? '',
        },
        candidateAnswerText,
        ...interviewContextSummaries,
      });
      if (!assessmentDelivery) {
        throw new Error('interviewer_assessment_delivery_missing');
      }
      if (assessmentDelivery.outcome.status === 'failed') {
        throw assessmentDelivery.outcome.error;
      }
      const result = assessmentDelivery.outcome.result;
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return discard(assessmentDelivery);
      }
      const latestCard = await this.getLatestCard(input);
      const latestSession = await this.getLatestSession(input.session);
      if (!latestCard || !latestSession) {
        return discard(assessmentDelivery);
      }
      if (
        (await resolveCandidateAssessmentInputHash(
          latestCard,
          latestSession
        )) !== inputHash
      ) {
        return discard(assessmentDelivery);
      }
      let metadata = writeInterviewerAssessmentReady(
        latestCard.metadata ?? {},
        result.assessment,
        this.deps.now(),
        inputHash
      );
      const direction = decideQuestionDirection({
        answer: candidateAnswerText,
        evidence: interviewerDirectionEvidence(result.assessment),
        consecutiveFollowUps: readConsecutiveFollowUps(latestCard.metadata),
      });
      if (direction.status === 'ready' && this.deps.nextQuestionExecutor) {
        const recommendedNextQuestionIntent = direction.direction;
        metadata = writeNextQuestionDraftGenerating(metadata, {
          sourceCardId: input.card.cardId,
          nextQuestionIntent: recommendedNextQuestionIntent,
          now: this.deps.now(),
        });
        const event = await this.persistCardPatch({
          delivery: assessmentDelivery,
          sessionId: input.session.id,
          cardId: input.card.cardId,
          patch: { metadata },
          onCommit: input.onCommit,
        });
        /** 中文：评分未落盘时只投影已完成评分，不能把尚未启动的下一题显示为生成中。 */
        const localPatch = { metadata: clearNextQuestionDraft(metadata) };
        const persistenceResult = this.toPersistenceResult(localPatch, event);
        if (persistenceResult) return persistenceResult;
        /** 补偿下一题请求的独立公共提交上下文。 */
        try {
          nextQuestionDelivery =
            await this.deps.nextQuestionExecutor.suggestNextQuestion({
              sessionId: input.session.id,
              cardId: input.card.cardId,
              questionText: input.card.questionText,
              referenceAnswer: {
                summary: input.card.summary ?? '',
                keyPoints: input.card.keyPoints ?? [],
                explanation: input.card.explanation ?? '',
              },
              candidateAnswerText,
              nextQuestionIntent: recommendedNextQuestionIntent,
              questionContext: {
                evaluationSummary: [
                  result.assessment.summary,
                  direction.target ? `本次考察目标：${direction.target}` : '',
                ].filter(Boolean).join('\n'),
              },
              ...interviewContextSummaries,
            });
          if (nextQuestionDelivery.outcome.status === 'failed') {
            throw nextQuestionDelivery.outcome.error;
          }
          const compensated = nextQuestionDelivery.outcome.result;
          if (input.isResultCurrent && !input.isResultCurrent()) {
            return discard(nextQuestionDelivery);
          }
          const latestCompensationCard = await this.getLatestCard(input);
          const latestCompensationSession = await this.getLatestSession(
            input.session
          );
          if (
            !latestCompensationCard ||
            !latestCompensationSession ||
            (await resolveCandidateAssessmentInputHash(
              latestCompensationCard,
              latestCompensationSession
            )) !== inputHash
          ) {
            return discard(nextQuestionDelivery);
          }
          if (!isUsableNextQuestion(compensated) || repeatsCandidateAnswer(compensated.questionText, candidateAnswerText)) {
            throw new Error('invalid_next_question_draft');
          }
          const compensatedAt = this.deps.now();
          metadata = writeNextQuestionDraftReady(metadata, {
            status: 'ready',
            sourceCardId: input.card.cardId,
            nextQuestionIntent: recommendedNextQuestionIntent,
            origin: 'ai_recommendation',
            strategyDecision: {
              version: 1,
              recommendedDirection: direction.direction,
              reason: direction.reason,
              ...(direction.target ? { target: direction.target } : {}),
            },
            questionText: compensated.questionText,
            referenceAnswer: compensated.referenceAnswer,
            rationale: direction.reason === 'candidate_unsure'
              ? '候选人表示不会，建议切换话题。'
              : direction.reason === 'follow_up_limit'
                ? '当前话题已连续追问两次，建议切换话题。'
              : direction.reason,
            evaluationFocus: compensated.evaluationFocus,
            difficulty: compensated.difficulty,
            createdAt: compensatedAt,
            updatedAt: compensatedAt,
          });
          const event = await this.persistCardPatch({
            delivery: nextQuestionDelivery,
            sessionId: input.session.id,
            cardId: input.card.cardId,
            patch: { metadata },
          });
          const persistenceResult = this.toPersistenceResult(
            { metadata },
            event
          );
          if (persistenceResult) return persistenceResult;
        } catch (error) {
          if (isCancelledError(error)) {
            return discard(nextQuestionDelivery);
          }
          if (!nextQuestionDelivery) {
            throw error;
          }
          metadata = writeNextQuestionDraftError(metadata, {
            sourceCardId: input.card.cardId,
            error: mapReviewGenerationError(error, 'next-question-draft'),
            now: this.deps.now(),
          });
          const event = await this.persistCardPatch({
            delivery: nextQuestionDelivery,
            sessionId: input.session.id,
            cardId: input.card.cardId,
            patch: { metadata },
          });
          const persistenceResult = this.toPersistenceResult(
            { metadata },
            event
          );
          if (persistenceResult) return persistenceResult;
        }
      } else {
        metadata = writeNextQuestionDraftError(metadata, {
          sourceCardId: input.card.cardId,
          error: direction.status === 'unavailable'
            ? { code: 'question_direction_uncertain', message: '当前评分不足以推荐出题方向，请选择方向后重新生成。', retryable: true }
            : mapReviewGenerationError(
                new Error('invalid_next_question_draft'),
                'next-question-draft'
              ),
          now: this.deps.now(),
        });
        const event = await this.persistCardPatch({
          delivery: assessmentDelivery,
          sessionId: input.session.id,
          cardId: input.card.cardId,
          patch: { metadata },
          onCommit: input.onCommit,
        });
        const persistenceResult = this.toPersistenceResult({ metadata }, event);
        if (persistenceResult) return persistenceResult;
      }
      return 'ready';
    } catch (error) {
      if (isCancelledError(error)) {
        if (assessmentDelivery) {
          await assessmentDelivery.discard();
        }
        if (nextQuestionDelivery) {
          await nextQuestionDelivery.discard();
        }
        return 'discarded';
      }
      const safeError = mapReviewGenerationError(
        error,
        'interviewer-assessment'
      );
      const latestCard = await this.getLatestCard(input);
      const latestSession = await this.getLatestSession(input.session);
      if (!latestCard || !latestSession) {
        return discard(assessmentDelivery);
      }
      if (safeError.code === 'candidate_answer_required') {
        await this.persistLocalCardPatch({
          sessionId: input.session.id,
          cardId: input.card.cardId,
          patch: {
            metadata: clearNextQuestionDraft(
              writeInterviewerAssessmentError(
                latestCard.metadata ?? {},
                safeError,
                this.deps.now()
              )
            ),
          },
        });
        throw error;
      }
      if (!assessmentDelivery) {
        throw error;
      }
      if (
        inputHash &&
        (await resolveCandidateAssessmentInputHash(
          latestCard,
          latestSession
        )) !== inputHash
      ) {
        return discard(assessmentDelivery);
      }
      const event = await this.persistCardPatch({
        delivery: assessmentDelivery,
        sessionId: input.session.id,
        cardId: input.card.cardId,
        patch: {
          metadata: writeNextQuestionDraftError(
            writeInterviewerAssessmentError(
              latestCard.metadata ?? {},
              safeError,
              this.deps.now()
            ),
            {
              sourceCardId: input.card.cardId,
              error: safeError,
              now: this.deps.now(),
            }
          ),
        },
      });
      if (event.status === 'discarded') return discard(assessmentDelivery);
      throw error;
    }
  }

  /** 只重新生成下一题草稿，不覆盖当前卡片已存在的单题评分。 */
  public async regenerateNextQuestion(input: {
    session: CandidateAssessmentSession;
    card: CandidateAssessmentCard;
    /** 用户明确选择的追问或换题方向。 */
    nextQuestionIntent: NextQuestionGenerationIntent;
    /** 用户选择的面试难度。 */
    difficulty?: NextQuestionContext['difficulty'];
    /** AI 返回时判断本次请求是否仍可写入结果。 */
    isResultCurrent?: () => boolean;
  }): Promise<CandidateAssessmentGenerateResult> {
    const candidateAnswerText = readCandidateAnswerText(input.card.metadata);
    if (!candidateAnswerText) {
      throw new Error('candidate_answer_required');
    }
    const inputHash = await resolveCandidateAssessmentInputHash(
      input.card,
      input.session
    );
    const interviewContextSummaries = readInterviewContextSummaries(
      input.session.metadata
    );
    /** 中文：独立下一题请求的统一业务交付对象。 */
    let delivery:
      | AiTaskBusinessDelivery<
          NonNullable<CandidateAssessmentExecutorResult['nextQuestion']>
        >
      | undefined;
    const discardNextQuestion = async (): Promise<'discarded'> => {
      if (delivery) await delivery.discard();
      return 'discarded';
    };
    try {
      const nextQuestionExecutor = this.deps.nextQuestionExecutor;
      if (!nextQuestionExecutor) {
        throw new Error('next_question_executor_not_configured');
      }
      delivery = await nextQuestionExecutor.suggestNextQuestion({
        sessionId: input.session.id,
        cardId: input.card.cardId,
        questionText: input.card.questionText,
        referenceAnswer: {
          summary: input.card.summary ?? '',
          keyPoints: input.card.keyPoints ?? [],
          explanation: input.card.explanation ?? '',
        },
        candidateAnswerText,
        nextQuestionIntent: input.nextQuestionIntent,
        questionContext: {
          ...(input.difficulty ? { difficulty: input.difficulty } : {}),
          ...(readInterviewerAssessment(input.card.metadata)?.result?.summary
            ? { evaluationSummary: readInterviewerAssessment(input.card.metadata)?.result?.summary }
            : {}),
        },
        ...interviewContextSummaries,
      });
      if (!delivery) {
        throw new Error('next_question_delivery_missing');
      }
      if (delivery.outcome.status === 'failed') {
        throw delivery.outcome.error;
      }
      const result = delivery.outcome.result;
      if (input.isResultCurrent && !input.isResultCurrent()) {
        return discardNextQuestion();
      }
      const latestCard = await this.getLatestCard(input);
      const latestSession = await this.getLatestSession(input.session);
      if (!latestCard || !latestSession) {
        return discardNextQuestion();
      }
      if (
        (await resolveCandidateAssessmentInputHash(
          latestCard,
          latestSession
        )) !== inputHash
      ) {
        return discardNextQuestion();
      }
      const now = this.deps.now();
      const metadata = isUsableNextQuestion(result) && !repeatsCandidateAnswer(result.questionText, candidateAnswerText)
        ? writeNextQuestionDraftReady(latestCard.metadata ?? {}, {
            status: 'ready',
            sourceCardId: input.card.cardId,
            nextQuestionIntent: input.nextQuestionIntent,
            origin: 'manual',
            questionText: result.questionText,
            referenceAnswer: result.referenceAnswer,
            rationale: result.rationale,
            evaluationFocus: result.evaluationFocus,
            difficulty: result.difficulty,
            createdAt: now,
            updatedAt: now,
          })
        : writeNextQuestionDraftError(latestCard.metadata ?? {}, {
            sourceCardId: input.card.cardId,
            error: mapReviewGenerationError(
              new Error('invalid_next_question_draft'),
              'next-question-draft'
            ),
            now,
          });
      const event = await this.persistCardPatch({
        delivery,
        sessionId: input.session.id,
        cardId: input.card.cardId,
        patch: { metadata },
      });
      const persistenceResult = this.toPersistenceResult({ metadata }, event);
      if (persistenceResult) return persistenceResult;
      return 'ready';
    } catch (error) {
      if (isCancelledError(error)) {
        if (delivery) await delivery.discard();
        return 'discarded';
      }
      if (!delivery) {
        throw error;
      }
      const latestCard = await this.getLatestCard(input);
      const latestSession = await this.getLatestSession(input.session);
      if (!latestCard || !latestSession) {
        return discardNextQuestion();
      }
      if (
        (await resolveCandidateAssessmentInputHash(
          latestCard,
          latestSession
        )) !== inputHash
      ) {
        return discardNextQuestion();
      }
      const event = await this.persistCardPatch({
        delivery,
        sessionId: input.session.id,
        cardId: input.card.cardId,
        patch: {
          metadata: writeNextQuestionDraftError(latestCard.metadata ?? {}, {
            sourceCardId: input.card.cardId,
            error: mapReviewGenerationError(error, 'next-question-draft'),
            now: this.deps.now(),
          }),
        },
      });
      if (event.status === 'discarded') return discardNextQuestion();
      throw error;
    }
  }
}
