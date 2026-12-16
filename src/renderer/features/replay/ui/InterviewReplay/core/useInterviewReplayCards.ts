// useInterviewReplayCards handles local card navigation for replay view.

import { useEffect, useMemo, useState } from 'react';

import type { InterviewCard } from 'shared/interview-replay/types';

export type UseInterviewReplayCardsInput = {
  cards: InterviewCard[];
};

export type UseInterviewReplayCardsResult = {
  activeCard: InterviewCard | null;
  activeCardIndex: number;
  cardCount: number;
  isSingleCard: boolean;
  setActiveCardIndex: (index: number) => void;
  selectPrevCard: () => void;
  selectNextCard: () => void;
};

export const useInterviewReplayCards = ({
  cards,
}: UseInterviewReplayCardsInput): UseInterviewReplayCardsResult => {
  const [activeCardIndex, setActiveCardIndex] = useState(0);

  useEffect(() => {
    if (cards.length === 0) {
      setActiveCardIndex(0);
      return;
    }
    if (activeCardIndex >= cards.length) {
      setActiveCardIndex(0);
    }
  }, [cards, activeCardIndex]);

  const activeCard = useMemo(
    () => (cards.length > 0 ? cards[activeCardIndex] : null),
    [cards, activeCardIndex]
  );

  const selectPrevCard = () => {
    setActiveCardIndex((current) => Math.max(current - 1, 0));
  };

  const selectNextCard = () => {
    if (cards.length === 0) {
      return;
    }
    setActiveCardIndex((current) =>
      Math.min(current + 1, cards.length - 1)
    );
  };

  return {
    activeCard,
    activeCardIndex,
    cardCount: cards.length,
    isSingleCard: cards.length <= 1,
    setActiveCardIndex,
    selectPrevCard,
    selectNextCard,
  };
};
