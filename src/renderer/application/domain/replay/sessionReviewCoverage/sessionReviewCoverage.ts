// 整轮复盘/评分覆盖率决策工具，供面试者和面试官模式共用。

import type { InterviewCard } from 'shared/interview-replay/types';
import { readAudioBindings } from '../audioBindings';

/** 整轮动作所属模式，决定 UI 文案和单卡完成判定。 */
export type SessionReviewCoverageMode = 'interviewee' | 'interviewer';

/** 整轮动作前对未完成单卡的推荐处理方式。 */
export type SessionReviewCoverageAction =
  | 'generate_directly'
  | 'confirm_missing'
  | 'complete_missing_required'
  | 'empty_session';

/** 可参与整轮覆盖率计算的最小卡片结构。 */
export type SessionReviewCoverageCard = {
  /** 卡片 ID。 */
  cardId: string;
  /** 可选问题文本；存在时启用文本覆盖率检查。 */
  questionText?: string;
  /** 可选卡片元数据；用于读取回答文本与绑定音频。 */
  metadata?: InterviewCard['metadata'];
};

/** 整轮复盘/评分前置决策结果。 */
export type SessionReviewCoverageDecision = {
  /** 当前面试模式。 */
  mode: SessionReviewCoverageMode;
  /** 本场卡片总数。 */
  totalCount: number;
  /** 已完成单卡复盘/评分的卡片 ID。 */
  readyCardIds: string[];
  /** 尚未完成单卡复盘/评分的卡片 ID。 */
  missingCardIds: string[];
  /** 已完成单卡数量。 */
  readyCount: number;
  /** 尚未完成单卡数量。 */
  missingCount: number;
  /** 问题或回答文本存在缺口的卡片 ID。 */
  missingTextCardIds: string[];
  /** 问题文本为空的卡片数量。 */
  missingQuestionTextCount: number;
  /** 候选人回答文本为空的卡片数量。 */
  missingCandidateAnswerTextCount: number;
  /** 存在对应绑定音频、可尝试补齐的空文本字段数量。 */
  audioBackedTextFieldCount: number;
  /** 没有对应绑定音频、无法自动补齐的空文本字段数量。 */
  unavailableTextFieldCount: number;
  /** 是否允许直接基于已完成单卡生成整轮结果。 */
  canGenerateDirectly: boolean;
  /** 是否需要先让用户确认补齐或跳过。 */
  shouldConfirm: boolean;
  /** 推荐下一步动作。 */
  recommendedAction: SessionReviewCoverageAction;
};

export const buildSessionReviewCoverageDecision = <
  TCard extends SessionReviewCoverageCard,
>(input: {
  /** 当前整轮动作所属模式。 */
  mode: SessionReviewCoverageMode;
  /** 本场面试卡片列表。 */
  cards: TCard[];
  /** 单卡是否已具备参与整轮聚合的结果。 */
  isCardReady: (card: TCard) => boolean;
}): SessionReviewCoverageDecision => {
  const readyCardIds: string[] = [];
  const missingResultCardIds: string[] = [];
  const missingTextCardIds: string[] = [];
  let missingQuestionTextCount = 0;
  let missingCandidateAnswerTextCount = 0;
  let audioBackedTextFieldCount = 0;
  let unavailableTextFieldCount = 0;

  for (const card of input.cards) {
    if (input.isCardReady(card)) {
      readyCardIds.push(card.cardId);
    } else {
      missingResultCardIds.push(card.cardId);
    }
    if (typeof card.questionText !== 'string') continue;
    const bindings = readAudioBindings(card.metadata);
    const questionMissing = card.questionText.trim().length === 0;
    const candidateAnswer = card.metadata?.candidateAnswerText;
    const candidateAnswerMissing =
      typeof candidateAnswer !== 'string' ||
      candidateAnswer.trim().length === 0;
    if (questionMissing) {
      missingQuestionTextCount += 1;
      if (bindings.questionSource.length > 0) {
        audioBackedTextFieldCount += 1;
      } else {
        unavailableTextFieldCount += 1;
      }
    }
    if (candidateAnswerMissing) {
      missingCandidateAnswerTextCount += 1;
      if (bindings.candidateAnswerSource.length > 0) {
        audioBackedTextFieldCount += 1;
      } else {
        unavailableTextFieldCount += 1;
      }
    }
    if (questionMissing || candidateAnswerMissing) {
      missingTextCardIds.push(card.cardId);
    }
  }

  const totalCount = input.cards.length;
  const readyCount = readyCardIds.length;
  const missingCount = missingResultCardIds.length;
  const missingCardIds = Array.from(
    new Set([...missingResultCardIds, ...missingTextCardIds])
  );
  const hasMissingText = missingTextCardIds.length > 0;
  const recommendedAction: SessionReviewCoverageAction =
    totalCount === 0
      ? 'empty_session'
      : missingCount === 0 && !hasMissingText
        ? 'generate_directly'
        : readyCount === 0
          ? 'complete_missing_required'
          : 'confirm_missing';

  return {
    mode: input.mode,
    totalCount,
    readyCardIds,
    missingCardIds,
    readyCount,
    missingCount,
    missingTextCardIds,
    missingQuestionTextCount,
    missingCandidateAnswerTextCount,
    audioBackedTextFieldCount,
    unavailableTextFieldCount,
    canGenerateDirectly: readyCount > 0,
    shouldConfirm:
      recommendedAction === 'confirm_missing' ||
      recommendedAction === 'complete_missing_required',
    recommendedAction,
  };
};

/** 判断面试者模式单卡复盘是否已完成。 */
export const isIntervieweeCardReviewReady = (card: InterviewCard): boolean => {
  const review = card.metadata?.review;
  return (
    typeof review === 'object' &&
    review !== null &&
    (review as { version?: unknown }).version === 2 &&
    (review as { status?: unknown }).status === 'ready' &&
    typeof (review as { inputHash?: unknown }).inputHash === 'string' &&
    Boolean((review as { inputHash?: string }).inputHash?.trim()) &&
    (review as { inputCompleteness?: unknown }).inputCompleteness ===
      'with_candidate_answer' &&
    typeof (review as { scoreProfile?: unknown }).scoreProfile === 'object' &&
    (review as { scoreProfile?: unknown }).scoreProfile !== null &&
    (review as { scoreProfile?: { rubricVersion?: unknown } }).scoreProfile
      ?.rubricVersion === 1
  );
};

/** 判断面试官模式单题评分是否已完成。 */
export const isInterviewerCardAssessmentReady = (
  card: InterviewCard
): boolean => {
  const assessment = card.metadata?.interviewerAssessment;
  return (
    typeof assessment === 'object' &&
    assessment !== null &&
    (assessment as { status?: unknown }).status === 'ready' &&
    typeof (assessment as { inputHash?: unknown }).inputHash === 'string' &&
    Boolean((assessment as { inputHash?: string }).inputHash?.trim()) &&
    Boolean((assessment as { result?: unknown }).result)
  );
};
