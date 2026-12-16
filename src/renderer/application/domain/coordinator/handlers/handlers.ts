// Coordinator pending-question handlers.
import {
  acceptPendingQuestion,
  dismissPendingQuestion,
  setPendingQuestion,
} from '../state/interviewCoordinatorPending';
import type { PendingDeps } from '../state/interviewCoordinatorPending';

export const handleSetPendingQuestion = (
  text: string,
  source: 'user',
  pendingDeps: PendingDeps
) => {
  setPendingQuestion(text, source, pendingDeps);
};

export const handleAcceptPendingQuestion = (
  mode: 'create' | 'reuse',
  /** 中文：提交开始时捕获的 Pending 时间戳；用于忽略迟到的旧接受动作。 */
  expectedTimestamp: number | undefined,
  pendingDeps: PendingDeps
) => {
  acceptPendingQuestion(mode, expectedTimestamp, pendingDeps);
};

export const handleDismissPendingQuestion = (
  /** 中文：提交开始时捕获的 Pending 时间戳；用于忽略迟到的旧清理动作。 */
  expectedTimestamp: number | undefined,
  pendingDeps: PendingDeps
) => {
  dismissPendingQuestion(expectedTimestamp, pendingDeps);
};
