// Shared AI request metadata builders for renderer request routing.

import type {
  AiRequestCancelPolicy,
  AiRequestMeta,
  AiTaskType,
} from 'lib/ai/types';
export {
  buildReplayReviewRequestMeta,
  type ReplayReviewRequestMetaInput,
} from 'lib/ai/replayReviewRequestMeta';
export {
  buildInterviewerReviewRequestMeta,
  type InterviewerReviewRequestMetaInput,
} from 'lib/ai/interviewerReviewRequestMeta';

export type ExtractionTaskType = Extract<
  AiTaskType,
  | 'interview-context-job'
  | 'interview-context-resume'
  | 'replay-card-review'
  | 'replay-session-review'
  | 'review-plan-generation'
  | 'review-plan-diagnosis'
  | 'review-plan-adjustment'
  | 'interviewer-first-question'
  | 'interviewer-candidate-assessment'
  | 'interviewer-next-question-suggestion'
  | 'interviewer-session-review'
>;

/**
 * Builds stable request metadata for interview answer generation.
 */
export const buildInterviewAnswerRequestMeta = (input: {
  /** 中文：当前问答所属的面试会话，用于隔离不同会话的同卡片请求。 */
  sessionId?: string;
  requestId: number;
  cardId?: string;
  groupId?: string;
}): AiRequestMeta => {
  const scopePrefix = input.sessionId
    ? `interview-answer:session:${input.sessionId}`
    : 'interview-answer';
  return {
    taskType: 'interview-answer',
    scopeKey: input.cardId
      ? `${scopePrefix}:card:${input.cardId}`
      : `${scopePrefix}:request:${input.requestId}`,
    groupId: input.groupId,
    cancelPolicy: 'supersede',
  };
};

/**
 * Builds stable request metadata for extraction requests.
 */
export const buildExtractionRequestMeta = (input: {
  requestId: number;
  taskType: ExtractionTaskType;
  scopeKey?: string;
  groupId?: string;
  cancelPolicy?: AiRequestCancelPolicy;
}): AiRequestMeta => ({
  taskType: input.taskType,
  scopeKey: input.scopeKey ?? `${input.taskType}:request:${input.requestId}`,
  groupId: input.groupId,
  cancelPolicy: input.cancelPolicy ?? 'supersede',
});
