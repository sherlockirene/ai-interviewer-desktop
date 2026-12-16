import {
  type CandidateAssessmentCard,
  type CandidateAssessmentSession,
  resolveCandidateAssessmentInputHash,
} from './CandidateAssessmentUseCase';
import { readInterviewerAssessment } from './interviewerReviewMetadata';

/** 判断单题评分是否可安全参与当前会话的整轮聚合。 */
export const isInterviewerAssessmentCurrent = async (
  /** 包含参考答案、候选人回答和评分 metadata 的完整卡片。 */
  card: CandidateAssessmentCard,
  /** 包含当前简历、JD 与提示上下文的会话。 */
  session: CandidateAssessmentSession
): Promise<boolean> => {
  // 空回答不能因历史指纹一致而重新成为有效评分。
  const answer = card.metadata?.candidateAnswerText;
  if (typeof answer !== 'string' || !answer.trim()) return false;
  const assessment = readInterviewerAssessment(card.metadata);
  if (
    assessment?.status !== 'ready' ||
    !assessment.result ||
    !assessment.inputHash
  ) {
    return false;
  }
  return (
    assessment.inputHash ===
    (await resolveCandidateAssessmentInputHash(card, session))
  );
};
