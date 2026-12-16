// Shared interviewer-review request metadata builders.

import type { AiRequestMeta } from './types';

export type InterviewerReviewRequestMetaInput =
  | {
      /** 面试官首题生成任务类型。 */
      taskType: 'interviewer-first-question';
      /** 当前空面试会话 ID，用于稳定去重和取消作用域。 */
      sessionId: string;
      /** 可选请求分组 ID，用于批量遥测聚合。 */
      groupId?: string;
    }
  | {
      /** 面试官单题评分任务类型。 */
      taskType: 'interviewer-candidate-assessment';
      /** 当前面试会话 ID，用于隔离不同会话的同名卡片。 */
      sessionId: string;
      /** 当前评分卡片 ID，用于稳定去重和取消作用域。 */
      cardId: string;
      /** 可选请求分组 ID，用于批量遥测聚合。 */
      groupId?: string;
    }
  | {
      /** 面试官独立换题任务类型。 */
      taskType: 'interviewer-next-question-suggestion';
      /** 当前面试会话 ID，用于隔离不同会话的同名卡片。 */
      sessionId: string;
      /** 当前来源卡片 ID，用于稳定去重和取消作用域。 */
      cardId: string;
      /** 可选请求分组 ID，用于批量遥测聚合。 */
      groupId?: string;
    }
  | {
      /** 面试官整轮评价任务类型。 */
      taskType: 'interviewer-session-review';
      /** 当前面试会话 ID，用于稳定去重和取消作用域。 */
      sessionId: string;
      /** 可选请求分组 ID，用于批量遥测聚合。 */
      groupId?: string;
    };

/**
 * Builds stable request metadata for interviewer review requests.
 */
export const buildInterviewerReviewRequestMeta = (
  input: InterviewerReviewRequestMetaInput
): AiRequestMeta => {
  const scopeKey =
    input.taskType === 'interviewer-candidate-assessment' ||
    input.taskType === 'interviewer-next-question-suggestion'
      ? `${input.taskType}:session:${input.sessionId}:card:${input.cardId}`
      : `${input.taskType}:session:${input.sessionId}`;
  return {
    taskType: input.taskType,
    scopeKey,
    groupId: input.groupId,
    cancelPolicy: 'supersede',
  };
};
