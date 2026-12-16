// Pending question handlers for InterviewCoordinator.

import type { InterviewPendingQuestionManager } from
  '../handlers/interviewPendingQuestion';

export type PendingDeps = {
  pendingQuestionManager: InterviewPendingQuestionManager;
};

/**
 * Updates the pending question text from explicit user actions.
 */
export const setPendingQuestion = (
  text: string,
  source: 'user',
  deps: PendingDeps
): void => {
  deps.pendingQuestionManager.setPendingQuestion(text, source);
};

/**
 * Accepts the pending question and clears it from the buffer.
 */
export const acceptPendingQuestion = (
  mode: 'create' | 'reuse',
  /** 中文：提交开始时捕获的 Pending 时间戳；用于忽略迟到的旧接受动作。 */
  expectedTimestamp: number | undefined,
  deps: PendingDeps
): void => {
  deps.pendingQuestionManager.acceptPendingQuestion(mode, expectedTimestamp);
};

/**
 * Dismisses the pending question without affecting other state.
 */
export const dismissPendingQuestion = (
  /** 中文：提交开始时捕获的 Pending 时间戳；用于忽略迟到的旧清理动作。 */
  expectedTimestamp: number | undefined,
  deps: PendingDeps
): void => {
  deps.pendingQuestionManager.dismissPendingQuestion(expectedTimestamp);
};
