import { sha256 } from 'renderer/shared/utils';

import type {
  CandidateAssessmentCard,
  CandidateAssessmentSession,
} from './CandidateAssessmentUseCase';
import { isInterviewerAssessmentCurrent } from './interviewerAssessmentValidity';
import { readInterviewerAssessment } from './interviewerReviewMetadata';

const readPromptContext = (
  /** 当前会话 metadata。 */
  metadata: Record<string, unknown> | undefined
): unknown => metadata?.interviewContext ?? null;

/** 计算整轮评分实际聚合输入的稳定指纹。 */
export const resolveInterviewerSessionReviewInputHash = async (input: {
  /** 当前完整会话快照。 */
  session: CandidateAssessmentSession;
  /** 当前会话的全部完整卡片。 */
  cards: CandidateAssessmentCard[];
}): Promise<string> => {
  const cardSnapshots = [];
  for (const card of input.cards) {
    const current = await isInterviewerAssessmentCurrent(card, input.session);
    const assessment = readInterviewerAssessment(card.metadata);
    const readyAssessment =
      current && assessment?.status === 'ready' ? assessment : undefined;
    cardSnapshots.push({
      cardId: card.cardId,
      questionText: card.questionText.trim(),
      assessmentInputHash: readyAssessment?.inputHash ?? '',
      assessmentVersion: readyAssessment?.version ?? null,
      scoreProfile: readyAssessment?.scoreProfile ?? null,
      insightCompleteness: readyAssessment?.insightCompleteness ?? null,
      result: readyAssessment?.result ?? null,
    });
  }
  return sha256(
    JSON.stringify({
      interviewContext: readPromptContext(input.session.metadata),
      cards: cardSnapshots,
    })
  );
};
