import type {
  InterviewCard,
  InterviewCardCreateInput,
} from 'shared/interview-replay/types';

import { readNextQuestionDraft } from './interviewerReviewMetadata';
import { readConsecutiveFollowUps } from './questionDirectionPolicy';

/** 下一题确认持久化依赖。 */
export type NextQuestionConfirmationDeps = {
  /** 按稳定卡片 ID 查询当前已加载卡片，避免重复确认覆盖既有内容。 */
  getCardById: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 已确认草稿记录的目标卡片 ID。 */
    cardId: string
  ) => Promise<InterviewCard | undefined>;
  /** 使用稳定卡片 ID 一次写入题目、参考答案和来源 metadata。 */
  createCardFromInput: (
    /** 新卡片完整持久化输入。 */
    input: InterviewCardCreateInput
  ) => Promise<InterviewCard | null>;
  /** 将来源草稿标记为已确认，并关联实际生成的新卡。 */
  confirmSourceDraft: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 持有已确认草稿的来源卡。 */
    sourceCard: InterviewCard,
    /** 已创建或幂等更新的目标卡片。 */
    confirmedCard: InterviewCard
  ) => Promise<void>;
};

/** 下一题确认参数。 */
export type NextQuestionConfirmationInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 持有 ready 草稿的来源卡。 */
  sourceCard: InterviewCard;
};

/** 通过稳定草稿 ID 派生稳定卡片 ID，保证跨重启重复 upsert 幂等。 */
export class NextQuestionConfirmationService {
  public constructor(
    /** 下一题建卡和来源草稿确认状态持久化依赖。 */
    private readonly deps: NextQuestionConfirmationDeps
  ) {}

  public async confirm(
    /** 本次确认的会话和来源卡快照。 */
    input: NextQuestionConfirmationInput
  ): Promise<InterviewCard | null> {
    const draft = readNextQuestionDraft(input.sourceCard.metadata);
    if (
      !draft ||
      (draft.status !== 'ready' && draft.status !== 'confirmed') ||
      draft.sourceCardId !== input.sourceCard.cardId
    ) {
      return null;
    }
    // 回答被清空后不能将历史草稿确认为下一题。
    const candidateAnswer = input.sourceCard.metadata?.candidateAnswerText;
    if (typeof candidateAnswer !== 'string' || !candidateAnswer.trim()) {
      throw new Error('candidate_answer_required');
    }
    const questionText = draft.questionText?.trim();
    const referenceAnswer = draft.referenceAnswer;
    if (!questionText || !referenceAnswer) return null;
    if (draft.status === 'confirmed' && draft.confirmedCardId) {
      const existingCard = await this.deps.getCardById(
        input.sessionId,
        draft.confirmedCardId
      );
      if (existingCard) return existingCard;
    }

    const draftId =
      draft.draftId ?? `next-${draft.sourceCardId}-${draft.createdAt}`;
    const previousDepth = readConsecutiveFollowUps(input.sourceCard.metadata);
    const nextDepth = draft.nextQuestionIntent === 'change_topic'
      ? 0
      : draft.nextQuestionIntent === 'follow_up' && previousDepth !== undefined
        ? previousDepth + 1
        : undefined;
    const created = await this.deps.createCardFromInput({
      cardId: `next-${draftId}`,
      interviewId: input.sessionId,
      questionText,
      summary: referenceAnswer.summary,
      keyPoints: referenceAnswer.keyPoints,
      explanation: referenceAnswer.explanation,
      createdAt: draft.createdAt,
      metadata: {
        sourceDraftId: draftId,
        sourceCardId: input.sourceCard.cardId,
        ...(draft.nextQuestionIntent ? {
          questionStrategy: {
            version: 1,
            sourceCardId: input.sourceCard.cardId,
            direction: draft.nextQuestionIntent,
            ...(draft.strategyDecision ? { decision: draft.strategyDecision } : {}),
            ...(draft.origin ? { origin: draft.origin } : {}),
            ...(nextDepth !== undefined ? { consecutiveFollowUps: nextDepth } : {}),
          },
        } : {}),
        ...(draft.rationale ? { rationale: draft.rationale } : {}),
        ...(draft.evaluationFocus
          ? { evaluationFocus: draft.evaluationFocus }
          : {}),
        ...(draft.difficulty ? { difficulty: draft.difficulty } : {}),
      },
    });
    if (!created) return null;
    await this.deps.confirmSourceDraft(
      input.sessionId,
      input.sourceCard,
      created
    );
    return created;
  }
}
