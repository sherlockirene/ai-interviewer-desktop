// Card operations for InterviewCoordinator.

import type { InterviewCardSnapshot } from '../../../cards/InterviewCardSnapshot';
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import type {
  SessionInterviewCardSource,
} from '../../../cards/SessionInterviewCardSource';

export type CardDeps = {
  interviewCardRepository: InterviewCardRepository;
  sessionCardSource: SessionInterviewCardSource;
  createCardId: () => string;
  notifyViewState: () => void;
};

export const createCard = (
  questionText: string,
  deps: CardDeps
): string => {
  return prepareCardForQuestion(questionText, undefined, undefined, deps);
};

export const deleteCard = (cardId: string, deps: CardDeps): void => {
  const snapshots = deps.interviewCardRepository.getAll();
  const index = snapshots.findIndex(snapshot => snapshot.cardId === cardId);
  if (index < 0) {
    return;
  }
  deps.sessionCardSource.removeCard(cardId);
  const remaining = deps.interviewCardRepository.getAll();
  if (remaining.length === 0) {
    deps.interviewCardRepository.setActiveCardId(null);
    deps.notifyViewState();
    return;
  }
  const nextIndex = Math.min(index, remaining.length - 1);
  deps.interviewCardRepository.setActiveCardId(remaining[nextIndex].cardId);
  deps.notifyViewState();
};

export const updateCard = (
  cardId: string,
  questionText: string | undefined,
  answerText: string | undefined,
  deps: CardDeps
): void => {
  const existing = deps.sessionCardSource.getById(cardId);
  if (!existing) {
    return;
  }
  deps.sessionCardSource.upsert({
    ...existing,
    questionText: questionText ?? existing.questionText,
    answerText: answerText ?? existing.answerText,
  });
  deps.notifyViewState();
};

export const navigatePrevCard = (deps: CardDeps): void => {
  const cards = deps.interviewCardRepository.getAll();
  if (cards.length === 0) {
    return;
  }
  const activeId = deps.interviewCardRepository.getActiveCardId();
  const index = cards.findIndex(card => card.cardId === activeId);
  if (index <= 0) {
    return;
  }
  deps.interviewCardRepository.setActiveCardId(cards[index - 1].cardId);
  deps.notifyViewState();
};

export const navigateNextCard = (deps: CardDeps): void => {
  const cards = deps.interviewCardRepository.getAll();
  if (cards.length === 0) {
    return;
  }
  const activeId = deps.interviewCardRepository.getActiveCardId();
  const index = cards.findIndex(card => card.cardId === activeId);
  if (index < 0 || index >= cards.length - 1) {
    return;
  }
  deps.interviewCardRepository.setActiveCardId(cards[index + 1].cardId);
  deps.notifyViewState();
};

export const selectCard = (cardId: string, deps: CardDeps): void => {
  const exists = deps.interviewCardRepository.getById(cardId);
  if (!exists) {
    return;
  }
  deps.interviewCardRepository.setActiveCardId(cardId);
  deps.notifyViewState();
};

export const prepareCardForQuestion = (
  question: string,
  cardId: string | undefined,
  inputImages: string[] | undefined,
  deps: CardDeps
): string => {
  const targetCardId = cardId ?? deps.createCardId();
  const existing = deps.sessionCardSource.getById(targetCardId);
  const snapshot: InterviewCardSnapshot = {
    cardId: targetCardId,
    questionText: question,
    createdAt: existing?.createdAt ?? Date.now(),
    answerText: existing?.answerText,
    ...(inputImages && inputImages.length > 0
      ? { inputImages }
      : existing?.inputImages
        ? { inputImages: existing.inputImages }
        : {}),
  };
  deps.sessionCardSource.upsert(snapshot);
  deps.interviewCardRepository.setActiveCardId(targetCardId);
  deps.notifyViewState();
  return targetCardId;
};
