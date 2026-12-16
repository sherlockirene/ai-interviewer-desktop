// Factory for InterviewCoordinator card operation dependencies.
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import type { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';
import type { CardDeps } from './interviewCoordinatorCards';

export const createInterviewCoordinatorCardDeps = (input: {
  interviewCardRepository: InterviewCardRepository;
  sessionCardSource: SessionInterviewCardSource;
  createCardId: () => string;
  notifyViewState: () => void;
}): CardDeps => {
  return {
    interviewCardRepository: input.interviewCardRepository,
    sessionCardSource: input.sessionCardSource,
    createCardId: input.createCardId,
    notifyViewState: input.notifyViewState,
  };
};
