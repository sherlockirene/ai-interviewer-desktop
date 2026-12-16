// 面试官评价 metadata 读写工具。

import type {
  InterviewerAssessmentMetadata,
  InterviewerAssessmentResult,
  InterviewerReviewSafeError,
  InterviewerSessionReviewMetadata,
  NextQuestionDraft,
} from './types';
import {
  buildReviewScoreProfile,
  calculateInterviewerInsightCompleteness,
  calculateReviewScoringCompleteness,
} from '../scoring';

type Metadata = Record<string, unknown>;

export const readInterviewerAssessment = (
  metadata: Metadata | undefined
): InterviewerAssessmentMetadata | undefined => {
  const value = metadata?.interviewerAssessment;
  return value && typeof value === 'object'
    ? (value as InterviewerAssessmentMetadata)
    : undefined;
};

/** 写入带完整输入指纹的单题评分生成中状态。 */
export const writeInterviewerAssessmentGenerating = (
  /** 当前卡片 metadata。 */
  metadata: Metadata | undefined,
  /** 本次评分使用的完整输入指纹。 */
  inputHash: string,
  /** 评分开始时间。 */
  updatedAt: number
): Metadata => ({
  ...(metadata ?? {}),
  interviewerAssessment: {
    version: 2,
    status: 'generating',
    inputHash,
    updatedAt,
  } satisfies InterviewerAssessmentMetadata,
});

export const writeInterviewerAssessmentReady = (
  /** 当前卡片 metadata。 */
  metadata: Metadata | undefined,
  /** 已解析并验证的评分结果。 */
  result: InterviewerAssessmentResult,
  /** 评分完成时间。 */
  updatedAt: number,
  /** 生成该评分时使用的完整输入指纹。 */
  inputHash?: string
): Metadata => {
  const dimensions = result.dimensions;
  const scoreProfile = dimensions
    ? buildReviewScoreProfile(dimensions)
    : undefined;
  return {
    ...(metadata ?? {}),
    interviewerAssessment: {
      ...(dimensions
        ? {
            version: 2 as const,
            ...(scoreProfile ? { scoreProfile } : {}),
            scoringCompleteness: calculateReviewScoringCompleteness(dimensions),
            insightCompleteness: calculateInterviewerInsightCompleteness({
              dimensions,
              summary: result.summary,
              competencySignals: result.competencySignals,
              suggestedDecision: result.suggestedDecision,
              decisionRationale: result.decisionRationale,
            }),
          }
        : { version: 1 as const }),
      status: 'ready',
      result,
      ...(inputHash ? { inputHash } : {}),
      updatedAt,
    } satisfies InterviewerAssessmentMetadata,
  };
};

export const markInterviewerAssessmentStale = (
  metadata: Metadata | undefined,
  updatedAt: number
): Metadata => {
  const current = readInterviewerAssessment(metadata);
  if (!current) {
    return metadata ?? {};
  }
  return {
    ...(metadata ?? {}),
    interviewerAssessment: {
      ...current,
      status: 'stale',
      updatedAt,
    } satisfies InterviewerAssessmentMetadata,
  };
};

export const writeInterviewerAssessmentError = (
  metadata: Metadata | undefined,
  error: InterviewerReviewSafeError,
  updatedAt: number
): Metadata => ({
  ...(metadata ?? {}),
  interviewerAssessment: {
    version: 2,
    status: 'error',
    error,
    updatedAt,
  } satisfies InterviewerAssessmentMetadata,
});

export const readNextQuestionDraft = (
  /** 存储下一题草稿的当前卡片 metadata。 */
  cardMetadata: Metadata | undefined
): NextQuestionDraft | undefined => {
  const value = cardMetadata?.nextQuestionDraft;
  return value && typeof value === 'object'
    ? (value as NextQuestionDraft)
    : undefined;
};

export const writeNextQuestionDraftReady = (
  /** 当前卡片 metadata；用于复用同一来源的已有草稿 ID。 */
  cardMetadata: Metadata | undefined,
  /** 已完成解析的下一题草稿。 */
  draft: NextQuestionDraft
): Metadata => {
  const current = readNextQuestionDraft(cardMetadata);
  const reusableDraftId =
    current?.sourceCardId === draft.sourceCardId ? current.draftId : undefined;
  return {
    ...(cardMetadata ?? {}),
    nextQuestionDraft: {
      ...draft,
      strategyDecision:
        draft.strategyDecision ?? current?.strategyDecision ?? current?.previousDraft?.strategyDecision,
      draftId:
        draft.draftId ??
        reusableDraftId ??
        `next-${draft.sourceCardId}-${draft.createdAt}`,
    } satisfies NextQuestionDraft,
  };
};

export const writeNextQuestionDraftGenerating = (
  /** 当前卡片 metadata；生成态仅写回来源卡片。 */
  cardMetadata: Metadata | undefined,
  input: {
    /** 触发生成下一题草稿的当前卡片 ID。 */
    sourceCardId: string;
    /** 当前生成请求选择的追问或换题方向。 */
    nextQuestionIntent?: NextQuestionDraft['nextQuestionIntent'];
    /** 状态写入时间。 */
    now: number;
  }
): Metadata => {
  const current = readNextQuestionDraft(cardMetadata);
  const previousDraft =
    current?.sourceCardId === input.sourceCardId
      ? current.status === 'ready'
        ? current
        : current.previousDraft
      : undefined;
  return {
    ...(cardMetadata ?? {}),
    nextQuestionDraft: {
      status: 'generating',
      sourceCardId: input.sourceCardId,
      nextQuestionIntent: input.nextQuestionIntent,
      ...(previousDraft ? { previousDraft } : {}),
      createdAt: readNextQuestionDraft(cardMetadata)?.createdAt ?? input.now,
      updatedAt: input.now,
    } satisfies NextQuestionDraft,
  };
};

export const writeNextQuestionDraftError = (
  /** 当前卡片 metadata；错误态仅写回来源卡片。 */
  cardMetadata: Metadata | undefined,
  input: {
    /** 触发生成下一题草稿的当前卡片 ID。 */
    sourceCardId: string;
    /** 可展示的安全错误。 */
    error: InterviewerReviewSafeError;
    /** 状态写入时间。 */
    now: number;
  }
): Metadata => {
  const current = readNextQuestionDraft(cardMetadata);
  return {
    ...(cardMetadata ?? {}),
    nextQuestionDraft: {
      status: 'error',
      sourceCardId: input.sourceCardId,
      nextQuestionIntent: current?.nextQuestionIntent,
      ...(current?.previousDraft
        ? { previousDraft: current.previousDraft }
        : {}),
      error: input.error,
      createdAt: current?.createdAt ?? input.now,
      updatedAt: input.now,
    } satisfies NextQuestionDraft,
  };
};

/** 确认下一题后保留原草稿，并记录已经生成的目标卡片。 */
export const writeNextQuestionDraftConfirmed = (
  /** 当前来源卡 metadata，必须包含可确认的 ready 草稿。 */
  cardMetadata: Metadata | undefined,
  input: {
    /** 确认操作实际创建或更新的目标卡片 ID。 */
    confirmedCardId: string;
    /** 确认完成时间。 */
    now: number;
  }
): Metadata => {
  const current = readNextQuestionDraft(cardMetadata);
  if (
    !current ||
    (current.status !== 'ready' && current.status !== 'confirmed')
  ) {
    return cardMetadata ?? {};
  }
  return {
    ...(cardMetadata ?? {}),
    nextQuestionDraft: {
      ...current,
      status: 'confirmed',
      confirmedCardId: input.confirmedCardId,
      error: undefined,
      updatedAt: input.now,
    } satisfies NextQuestionDraft,
  };
};

export const clearNextQuestionDraft = (
  /** 当前卡片 metadata；只清理该卡片的下一题草稿。 */
  cardMetadata: Metadata | undefined
): Metadata => {
  const next = { ...(cardMetadata ?? {}) };
  next.nextQuestionDraft = undefined;
  return next;
};

export const readInterviewerSessionReview = (
  sessionMetadata: Metadata | undefined
): InterviewerSessionReviewMetadata | undefined => {
  const value = sessionMetadata?.interviewerReview;
  return value && typeof value === 'object'
    ? (value as InterviewerSessionReviewMetadata)
    : undefined;
};

/** 将已有整轮评分标记为过期，并保留旧结果供用户查看。 */
export const markInterviewerSessionReviewStale = (
  /** 当前会话 metadata。 */
  sessionMetadata: Metadata | undefined,
  /** 整轮评分变为过期的时间。 */
  updatedAt: number
): Metadata => {
  const current = readInterviewerSessionReview(sessionMetadata);
  if (!current) {
    return sessionMetadata ?? {};
  }
  return {
    ...(sessionMetadata ?? {}),
    interviewerReview: {
      ...current,
      status: 'stale',
      updatedAt,
    } satisfies InterviewerSessionReviewMetadata,
  };
};

export const writeInterviewerSessionReviewGenerating = (
  sessionMetadata: Metadata | undefined,
  input: {
    /** 本次整轮评价纳入聚合的已评分卡片 ID。 */
    assessedCardIds: string[];
    /** 本次整轮评价未纳入聚合的卡片 ID。 */
    unassessedCardIds: string[];
    /** 状态写入时间。 */
    now: number;
  }
): Metadata => ({
  ...(sessionMetadata ?? {}),
  interviewerReview: {
    status: 'generating',
    assessedCardIds: input.assessedCardIds,
    unassessedCardIds: input.unassessedCardIds,
    updatedAt: input.now,
  } satisfies InterviewerSessionReviewMetadata,
});

export const writeInterviewerSessionReviewError = (
  sessionMetadata: Metadata | undefined,
  input: {
    /** 本次整轮评价纳入聚合的已评分卡片 ID。 */
    assessedCardIds: string[];
    /** 本次整轮评价未纳入聚合的卡片 ID。 */
    unassessedCardIds: string[];
    /** 可展示的安全错误。 */
    error: InterviewerReviewSafeError;
    /** 状态写入时间。 */
    now: number;
  }
): Metadata => ({
  ...(sessionMetadata ?? {}),
  interviewerReview: {
    status: 'error',
    error: input.error,
    assessedCardIds: input.assessedCardIds,
    unassessedCardIds: input.unassessedCardIds,
    updatedAt: input.now,
  } satisfies InterviewerSessionReviewMetadata,
});
