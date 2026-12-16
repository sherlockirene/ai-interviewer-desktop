import { sha256 } from 'renderer/shared/utils';

import type { NextQuestionReferenceAnswer } from './types';

/** 影响单题评分结论的完整稳定输入快照。 */
export type AssessmentInputSnapshot = {
  /** 当前题目。 */
  questionText: string;
  /** 不含 reasoning 的参考答案。 */
  referenceAnswer: NextQuestionReferenceAnswer;
  /** 候选人实际回答。 */
  candidateAnswerText: string;
  /** 简历、岗位 JD 和 prompt context 的稳定组合。 */
  interviewContext: string;
};

/** 生成覆盖完整评分输入的稳定 SHA-256 指纹。 */
export const resolveAssessmentInputHash = async (
  /** 评分开始或结果返回时读取的完整输入快照。 */
  input: AssessmentInputSnapshot
): Promise<string> =>
  sha256(
    JSON.stringify({
      questionText: input.questionText.trim(),
      referenceAnswer: {
        summary: input.referenceAnswer.summary.trim(),
        keyPoints: input.referenceAnswer.keyPoints.map(value => value.trim()),
        explanation: input.referenceAnswer.explanation.trim(),
      },
      candidateAnswerText: input.candidateAnswerText.trim(),
      interviewContext: input.interviewContext.trim(),
    })
  );
