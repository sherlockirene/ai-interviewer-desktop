// Factory for InterviewCoordinator pending question handler dependencies.
import type { InterviewPendingQuestionManager } from '../handlers/interviewPendingQuestion';
import type { PendingDeps } from './interviewCoordinatorPending';

export const createInterviewCoordinatorPendingDeps = (input: {
  pendingQuestionManager: InterviewPendingQuestionManager;
}): PendingDeps => {
  return {
    pendingQuestionManager: input.pendingQuestionManager,
  };
};
