// 面试官整轮候选人评价 v2 聚合用例。
import type { InterviewSessionUpdate } from 'shared/interview-replay/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import { mapReviewGenerationError } from '../review/reviewGenerationError';
import { isAiTaskDiscardedError } from 'renderer/application/flows/ai/aiTaskOutcome';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTerminalResult,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import {
  buildInterviewerSessionCardSources,
  buildInterviewerSessionReviewV2,
} from './interviewerSessionReviewAggregation';
import {
  buildInterviewerAssessedCardSummary,
  buildInterviewerSessionAiAggregate,
  resolveInterviewerSessionEvidenceReferences,
  type InterviewerAssessedCardSummary,
  type InterviewerSessionAiAggregate,
} from './interviewerSessionReviewAiInput';
import type { InterviewerSessionReviewReadyContract } from './interviewerSessionReviewV2';
import type {
  InterviewerAssessmentMetadata,
  InterviewerSessionReviewResult,
} from './types';

/** 整轮评价执行器；实现方复用现有 AI raw-result 与 debug 链路。 */
export interface InterviewerSessionReviewExecutor {
  /** 生成整轮语义解释，不返回或修改客户端数值聚合。 */
  reviewSession: (input: {
    /** 当前面试会话 ID，仅用于请求元数据。 */
    sessionId: string;
    /** 已启用且非空的简历和岗位上下文。 */
    interviewContext?: string;
    /** 客户端确定性生成的整轮聚合。 */
    aggregate: InterviewerSessionAiAggregate;
    /** 已评分单题的丰富证据。 */
    assessedCards: InterviewerAssessedCardSummary[];
    /** 未纳入聚合的卡片和稳定原因。 */
    excludedCards: Array<{
      /** 被排除题目的短证据编号。 */
      evidenceId: string;
      /** 未进入聚合的稳定原因。 */
      reason: string;
    }>;
  }) => Promise<AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>>;
}

/** 面试官整轮评价 TaskSpec 解释后的领域结果。 */
export type InterviewerSessionReviewExecutorResult =
  | (InterviewerSessionReviewReadyContract['report']['narrative'] & {
      /** AI 生成的下一轮可执行考察计划。 */
      nextRoundPlan: InterviewerSessionReviewReadyContract['nextRoundPlan'];
    })
  | InterviewerSessionReviewResult;

/** 面试官整轮评价写入前可供页面保留的本地结果投影。 */
export type InterviewerSessionReviewLocalResult = {
  /** 中文：结果在业务层已完成映射，但不代表已经成功落盘。 */
  status: 'ready';
  /** 已完成 v2 结构化聚合的整轮评价。 */
  result: InterviewerSessionReviewReadyContract;
  /** 已参与本次聚合的卡片 ID。 */
  assessedCardIds: string[];
  /** 未参与本次聚合的卡片 ID。 */
  unassessedCardIds: string[];
  /** 本地结果生成时间。 */
  updatedAt: number;
};

/** 面试官整轮评价用例依赖。 */
export interface InterviewerSessionReviewUseCaseDeps {
  /** 面试官整轮评价 AI 执行器。 */
  aiExecutor: InterviewerSessionReviewExecutor;
  /** 当前时间函数；用于测试稳定 metadata 时间。 */
  now: () => number;
  /** 写回会话 metadata。 */
  updateSession: (
    /** 当前会话 ID。 */ sessionId: string,
    /** 会话持久化补丁。 */ patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<unknown>;
}

/** 可参与整轮面试官评价的最小卡片快照。 */
export interface InterviewerSessionReviewCard {
  /** 当前卡片 ID。 */
  cardId: string;
  /** 当前题在本轮中的可选稳定顺序。 */
  order?: number;
  /** 卡片创建时间；列表倒序返回时用于恢复真实面试顺序。 */
  createdAt?: number;
  /** 当前题目文本。 */
  questionText: string;
  /** 当前完整输入是否仍与 ready 评分指纹一致。 */
  assessmentInputMatches?: boolean;
  /** 卡片 metadata，可能包含 interviewerAssessment。 */
  metadata?: Record<string, unknown>;
}

/** 可参与整轮面试官评价的最小会话快照。 */
export interface InterviewerSessionReviewSession {
  /** 当前面试会话 ID。 */
  id: string;
  /** 当前会话 metadata。 */
  metadata?: Record<string, unknown>;
}

/** 安全读取单卡评分 metadata。 */
const readAssessment = (
  /** 可能不存在或为旧结构的卡片 metadata。 */ metadata?: Record<
    string,
    unknown
  >
): InterviewerAssessmentMetadata | undefined => {
  const value = metadata?.interviewerAssessment;
  return value && typeof value === 'object'
    ? (value as InterviewerAssessmentMetadata)
    : undefined;
};

/** 读取非空面试上下文；空上下文不写入 Prompt。 */
const readInterviewContext = (
  /** 当前会话 metadata。 */ metadata?: Record<string, unknown>
): string | undefined => {
  const value = metadata?.interviewContext;
  if (!value || typeof value !== 'object') return undefined;
  const promptContext = (value as { promptContext?: unknown }).promptContext;
  return typeof promptContext === 'string' && promptContext.trim()
    ? promptContext.trim()
    : undefined;
};

/** 统一确定性聚合、AI 解释、迟到结果丢弃和 v2 持久化。 */
export class InterviewerSessionReviewUseCase {
  public constructor(
    /** 整轮评分的 AI、时间和持久化依赖。 */
    private readonly deps: InterviewerSessionReviewUseCaseDeps
  ) {}

  public async generate(input: {
    /** 当前会话快照。 */
    session: InterviewerSessionReviewSession;
    /** 当前会话全部卡片。 */
    cards: InterviewerSessionReviewCard[];
    /** AI 返回时判断本次聚合输入是否仍然有效。 */
    isResultCurrent?: () => boolean | Promise<boolean>;
  }): Promise<
    AiTaskBusinessTerminalResult<InterviewerSessionReviewLocalResult> | 'discarded'
  > {
    const orderedCards = [...input.cards].sort((left, right) => {
      if (left.order !== undefined && right.order !== undefined) {
        return left.order - right.order;
      }
      if (left.createdAt !== undefined && right.createdAt !== undefined) {
        return left.createdAt - right.createdAt;
      }
      return 0;
    });
    const cardInputs = orderedCards.map((card, index) => ({
      cardId: card.cardId,
      order: card.order ?? index + 1,
      questionText: card.questionText,
      // 没有实际回答的历史评分不能参与整轮评价。
      assessmentInputMatches:
        card.assessmentInputMatches !== false &&
        typeof card.metadata?.candidateAnswerText === 'string' &&
        Boolean(card.metadata.candidateAnswerText.trim()),
      assessment: readAssessment(card.metadata),
    }));
    const cardSources = buildInterviewerSessionCardSources(cardInputs);
    const includedCards = cardSources.filter(
      (
        card
      ): card is typeof card & {
        included: true;
        dimensions: NonNullable<typeof card.dimensions>;
        totalScore: number;
      } =>
        card.included &&
        card.dimensions !== undefined &&
        card.totalScore !== undefined
    );
    if (includedCards.length === 0) {
      throw new Error('interviewer_assessment_required');
    }
    const emptyNarrative: InterviewerSessionReviewReadyContract['report']['narrative'] =
      {
        overallSummary: '',
        competencyThemes: [],
        riskThemes: [],
        recommendation: {
          decision: 'unknown',
          rationale: '',
          supportingCardIds: [],
          reservations: [],
        },
      };
    const preview = buildInterviewerSessionReviewV2({
      cards: cardSources,
      narrative: emptyNarrative,
      nextRoundPlan: [],
    });
    const assessedCards = includedCards.map(card => {
      const assessment = readAssessment(
        input.cards.find(item => item.cardId === card.cardId)?.metadata
      )?.result;
      if (!assessment) {
        throw new Error('interviewer_session_source_assessment_missing');
      }
      return buildInterviewerAssessedCardSummary(
        {
          evidenceId: `Q${card.order}`,
          order: card.order,
          questionText: card.questionTitle,
          totalScore: card.totalScore,
        },
        assessment
      );
    });
    const excludedCards = cardSources.flatMap(card =>
      !card.included && card.exclusionReason
        ? [{ evidenceId: `Q${card.order}`, reason: card.exclusionReason }]
        : []
    );
    const excludedCardIds = cardSources
      .filter(card => !card.included)
      .map(card => card.cardId);
    const interviewContext = readInterviewContext(input.session.metadata);
    let aiResult: InterviewerSessionReviewExecutorResult;
    let narrativeError: ReturnType<typeof mapReviewGenerationError> | undefined;
    /** 中文：整轮结果的统一业务交付对象；只绑定本次 sessionId。 */
    let delivery:
      | AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>
      | undefined;
    const discard = async (): Promise<'discarded'> => {
      if (delivery) await delivery.discard();
      return 'discarded';
    };
    try {
      delivery = await this.deps.aiExecutor.reviewSession({
        sessionId: input.session.id,
        ...(interviewContext ? { interviewContext } : {}),
        aggregate: buildInterviewerSessionAiAggregate(preview.report.aggregate),
        assessedCards,
        excludedCards,
      });
      if (!delivery) {
        throw new Error('interviewer_session_review_delivery_missing');
      }
      if (delivery.outcome.status === 'failed') {
        narrativeError = mapReviewGenerationError(
          delivery.outcome.error,
          'interviewer-session-review'
        );
        aiResult = {
          overallSummary: '',
          competencyThemes: [],
          riskStatus: 'insufficient',
          riskThemes: [],
          recommendation: {
            decision: 'unknown',
            rationale: '',
            supportingCardIds: [],
            reservations: [],
          },
          nextRoundPlan: [],
        };
      } else {
        aiResult = delivery.outcome.result;
      }
    } catch (error) {
      if (isAiTaskDiscardedError(error)) {
        return discard();
      }
      if (!delivery) {
        throw error;
      }
      narrativeError = mapReviewGenerationError(
        error,
        'interviewer-session-review'
      );
      aiResult = {
        overallSummary: '',
        competencyThemes: [],
        riskStatus: 'insufficient',
        riskThemes: [],
        recommendation: {
          decision: 'unknown',
          rationale: '',
          supportingCardIds: [],
          reservations: [],
        },
        nextRoundPlan: [],
      };
    }
    if (input.isResultCurrent && !(await input.isResultCurrent())) {
      return discard();
    }
    const cardIdByEvidenceId = new Map(
      includedCards.map(card => [`Q${card.order}`, card.cardId])
    );
    const narrative =
      'competencyThemes' in aiResult
        ? {
            ...aiResult,
            competencyThemes: aiResult.competencyThemes.map(theme => ({
              ...theme,
              supportingCardIds: resolveInterviewerSessionEvidenceReferences(
                cardIdByEvidenceId,
                theme.supportingCardIds
              ),
              concernCardIds: resolveInterviewerSessionEvidenceReferences(
                cardIdByEvidenceId,
                theme.concernCardIds
              ),
            })),
            riskThemes: aiResult.riskThemes.map(theme => ({
              ...theme,
              evidenceCardIds: resolveInterviewerSessionEvidenceReferences(
                cardIdByEvidenceId,
                theme.evidenceCardIds
              ),
            })),
            recommendation: {
              ...aiResult.recommendation,
              supportingCardIds: resolveInterviewerSessionEvidenceReferences(
                cardIdByEvidenceId,
                aiResult.recommendation.supportingCardIds
              ),
            },
          }
        : {
            overallSummary: aiResult.overallSummary,
            competencyThemes: [],
            riskThemes: [],
            recommendation: {
              decision: aiResult.hiringRecommendation,
              rationale: aiResult.hiringRecommendationDetail ?? '',
              supportingCardIds: [],
              reservations: aiResult.weaknesses,
            },
            nextRoundPlan: aiResult.nextRoundAdvice.map((advice, index) => ({
              id: `legacy-advice-${index + 1}`,
              priority: index + 1,
              objective: advice,
              suggestedQuestion: '',
              positiveSignal: '',
              riskSignal: '',
            })),
          };
    const result = buildInterviewerSessionReviewV2({
      cards: cardSources,
      hasJobContext: Boolean(interviewContext),
      narrative: {
        overallSummary: narrative.overallSummary,
        competencyThemes: narrative.competencyThemes,
        riskThemes: narrative.riskThemes,
        recommendation: narrative.recommendation,
      },
      nextRoundPlan: narrative.nextRoundPlan,
      narrativeError,
    });
    const reviewMetadata: InterviewerSessionReviewLocalResult = {
      status: 'ready',
      result,
      assessedCardIds: includedCards.map(card => card.cardId),
      unassessedCardIds: excludedCardIds,
      updatedAt: this.deps.now(),
    };
    const patch: InterviewSessionUpdate = {
      metadata: {
        ...(input.session.metadata ?? {}),
        interviewerReview: reviewMetadata,
      },
    };
    const persistReview = async (): Promise<boolean> => {
      const commitContext = delivery.commitContext;
      if (commitContext) {
        await this.deps.updateSession(input.session.id, patch, commitContext);
      } else {
        await this.deps.updateSession(input.session.id, patch);
      }
      return true;
    };
    const event = await delivery.complete({
      ...(delivery.outcome.status === 'failed'
        ? { recoveredResultStatus: 'partial' as const }
        : {}),
      persist: persistReview,
    });
    if (event.status === 'discarded' || event.persistence === 'skipped') {
      return discard();
    }
    return {
      result: reviewMetadata,
      terminalEvent: event,
    };
  }
}
