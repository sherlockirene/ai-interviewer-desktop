import type { CardReviewResult, ReviewInputCompleteness } from './types';

/**
 * 判断模型是否返回了至少一个候选人表现洞察区块。
 *
 * 题目元数据可以在没有回答时正常返回；但有实际回答时，至少要有一个
 * 候选人洞察区块，避免把“只分析题目”的结果误标为 ready。
 */
export const hasCandidateReviewOutput = (
  /** 当前单卡复盘模型结果。 */
  result: CardReviewResult
): boolean =>
  result.dimensions !== undefined ||
  result.overall !== undefined ||
  result.globalDetail !== undefined ||
  result.candidateAssessment !== undefined;

/**
 * 校验候选回答复盘结果是否满足最小业务完整度。
 *
 * 维度内部字段仍允许弱模型部分返回，由既有完整度计算负责展示；这里只
 * 拦截完全没有候选人洞察的题目元数据结果。
 */
export const assertCandidateReviewOutput = (
  /** AI 返回的单卡复盘结果。 */
  result: CardReviewResult,
  /** 本次请求是否包含候选人实际回答。 */
  inputCompleteness: ReviewInputCompleteness
): void => {
  if (
    inputCompleteness === 'with_candidate_answer' &&
    !hasCandidateReviewOutput(result)
  ) {
    throw new Error('invalid_replay_card_review');
  }
};
