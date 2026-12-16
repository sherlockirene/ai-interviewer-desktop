// Helpers for building replay review inputs from persisted card data.

import { sha256 } from 'renderer/shared/utils';

import type {
  CardReviewInput,
  ReviewInputCompleteness,
  ReviewableInterviewCard,
} from './types';

/** 参与复盘输入哈希计算的稳定文本字段。 */
export type CardReviewHashInput = {
  /** 面试官或出题方提出的问题。 */
  questionText: string;
  /** 参考答案拼接文本；缺失时使用空字符串参与哈希。 */
  referenceAnswerText: string;
  /** 候选人的实际回答文本；缺失时使用空字符串参与哈希。 */
  candidateAnswerText?: string;
};

const readCandidateAnswerText = (
  metadata: Record<string, unknown> | undefined
): string | undefined => {
  const value = metadata?.candidateAnswerText;
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

/** 整轮复盘仅为包含实际回答的卡片生成单题复盘。 */
export const selectAnsweredReviewCards = <T extends ReviewableInterviewCard>(
  /** 完整题卡集合；未作答卡片仍保留在会话中。 */
  cards: T[]
): T[] => cards.filter(card => Boolean(readCandidateAnswerText(card.metadata)));

const buildReferenceAnswerText = (card: ReviewableInterviewCard): string => {
  const chunks = [
    card.summary,
    ...(card.keyPoints ?? []),
    card.explanation,
  ].filter((value): value is string => typeof value === 'string');
  return chunks.map(value => value.trim()).filter(Boolean).join('\n');
};

const resolveInputCompleteness = (input: {
  referenceAnswerText: string;
  candidateAnswerText?: string;
}): ReviewInputCompleteness => {
  if (input.candidateAnswerText) {
    return 'with_candidate_answer';
  }
  if (input.referenceAnswerText.trim().length > 0) {
    return 'with_reference';
  }
  return 'question_only';
};

export const resolveCardReviewInputHash = async (
  input: CardReviewHashInput
): Promise<string> =>
  sha256(
    JSON.stringify({
      questionText: input.questionText.trim(),
      referenceAnswerText: input.referenceAnswerText.trim(),
      candidateAnswerText: input.candidateAnswerText?.trim() ?? '',
    })
  );

export const buildCardReviewInput = async (
  card: ReviewableInterviewCard
): Promise<CardReviewInput> => {
  const candidateAnswerText = readCandidateAnswerText(card.metadata);
  const referenceAnswerText = buildReferenceAnswerText(card);
  const inputCompleteness = resolveInputCompleteness({
    referenceAnswerText,
    candidateAnswerText,
  });
  const inputHash = await resolveCardReviewInputHash({
    questionText: card.questionText,
    referenceAnswerText,
    candidateAnswerText,
  });

  return {
    sessionId: card.interviewId,
    cardId: card.cardId,
    questionText: card.questionText,
    referenceAnswer: {
      summary: card.summary,
      keyPoints: card.keyPoints ?? [],
      explanation: card.explanation,
    },
    candidateAnswerText,
    inputCompleteness,
    inputHash,
  };
};
