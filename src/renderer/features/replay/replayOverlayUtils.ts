// replayOverlayUtils contains pure utility guards and helpers for replay overlay actions.
import type { AppError } from 'shared/appError';
import type { InterviewCard } from 'shared/interview-replay/types';
import type {
  InterviewProductStatus,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import {
  hasMeaningfulAnswer,
  normalizePartialAnswer,
} from 'renderer/application/domain/ai/answerSemantics';

export const ensureReplaySessionId = async ({
  sessionId,
  replayService,
}: {
  sessionId: string | null;
  replayService: Pick<
    InterviewReplayService,
    'createSession' | 'getViewState'
  >;
}): Promise<string | null> => {
  if (sessionId) {
    return sessionId;
  }
  const currentSelected = replayService.getViewState().selectedSessionId;
  if (currentSelected) {
    return currentSelected;
  }
  if (pendingSessionCreation) {
    return pendingSessionCreation;
  }
  pendingSessionCreation = replayService
    .createSession()
    .then(created => created?.id ?? null)
    .finally(() => {
      pendingSessionCreation = null;
    });
  return pendingSessionCreation;
};

let pendingSessionCreation: Promise<string | null> | null = null;

export const findCardByQuestion = (
  cards: InterviewCard[],
  question: string
): InterviewCard | null => {
  const target = normalizeQuestion(question);
  for (const card of cards) {
    if (!card.questionText) {
      continue;
    }
    if (normalizeQuestion(card.questionText) === target) {
      return card;
    }
  }
  return null;
};

export const isCancelledReplayError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const reason =
    'reason' in error ? (error as { reason?: unknown }).reason : undefined;
  return reason === 'cancelled';
};

export { hasMeaningfulAnswer, normalizePartialAnswer };

export const mapReplayErrorStatus = (error: unknown): InterviewProductStatus => {
  if (isAppError(error)) {
    if (error.code === 'permission_denied') {
      return 'permission_denied';
    }
    if (error.code === 'provider_not_configured') {
      return 'provider_not_configured';
    }
    if (error.code === 'fatal') {
      return 'fatal_error';
    }
  }
  return 'retryable_error';
};

export const getAdjacentCardId = ({
  cards,
  activeCardId,
  direction,
}: {
  cards: InterviewCard[];
  activeCardId: string | null;
  direction: 'prev' | 'next';
}): string | null => {
  if (cards.length === 0) {
    return null;
  }
  const resolvedId = activeCardId ?? cards[cards.length - 1].cardId;
  const activeIndex = cards.findIndex(card => card.cardId === resolvedId);
  const index = activeIndex >= 0 ? activeIndex : cards.length - 1;
  const nextIndex =
    direction === 'prev'
      ? Math.max(index - 1, 0)
      : Math.min(index + 1, cards.length - 1);
  return cards[nextIndex]?.cardId ?? null;
};

const normalizeQuestion = (text: string): string =>
  text.trim().replace(/\s+/g, ' ').toLowerCase();

const isAppError = (error: unknown): error is AppError => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  );
};
