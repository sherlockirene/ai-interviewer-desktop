// Transition helpers for InterviewCoordinator runtime operations.
import { prepareCardForQuestion } from '../handlers/interviewCoordinatorCards';
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import type { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';

export type ResolveAiTargetCardDeps = {
  interviewCardRepository: InterviewCardRepository;
  sessionCardSource: SessionInterviewCardSource;
  createCardId: () => string;
  notifyViewState: () => void;
};

export const resolveAiTargetCardId = (
  question: string,
  cardId: string | undefined,
  inputImages: string[] | undefined,
  deps: ResolveAiTargetCardDeps
): string | undefined => {
  return prepareCardForQuestion(question, cardId, inputImages, deps);
};

export type ResetCoordinatorDeps = {
  aiCoordinator: { resetForAll: () => void };
  pendingQuestionManager: { reset: () => void };
  sttCoordinator: { handleReset: () => Promise<void> };
};

export const resetCoordinatorFlow = async (
  deps: ResetCoordinatorDeps
): Promise<void> => {
  deps.aiCoordinator.resetForAll();
  deps.pendingQuestionManager.reset();
  await deps.sttCoordinator.handleReset();
};
