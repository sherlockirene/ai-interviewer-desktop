// Zustand store for InterviewOverlay card state across route changes.
import { create } from 'zustand';
import type { AnswerViewModel } from
  'renderer/application/types/InterviewApplicationTypes';

export type InterviewCard = {
  cardId: string;
  questionText: string;
  answer?: AnswerViewModel;
  acknowledgedFinalSuggestion?: string | null;
};

type InterviewOverlayState = {
  cards: InterviewCard[];
  activeCardIndex: number;
  initializeCards: (cards: InterviewCard[]) => void;
  setCards: (
    cards:
      | InterviewCard[]
      | ((cards: InterviewCard[]) => InterviewCard[])
  ) => void;
  setActiveCardIndex: (index: number) => void;
  reset: () => void;
};

const DEFAULT_STATE = {
  cards: [] as InterviewCard[],
  activeCardIndex: 0,
};

export const useInterviewOverlayStore = create<InterviewOverlayState>()(
  (set, get) => ({
    ...DEFAULT_STATE,
    initializeCards: (cards) => {
      if (get().cards.length > 0) {
        return;
      }
      set({
        cards,
        activeCardIndex: Math.min(
          get().activeCardIndex,
          Math.max(cards.length - 1, 0)
        ),
      });
    },
    setCards: (cards) =>
      set((state) => {
        const nextCards =
          typeof cards === 'function' ? cards(state.cards) : cards;
        return {
          cards: nextCards,
          activeCardIndex: Math.min(
            state.activeCardIndex,
            Math.max(nextCards.length - 1, 0)
          ),
        };
      }),
    setActiveCardIndex: (index) => set({ activeCardIndex: index }),
    reset: () => set({ ...DEFAULT_STATE }),
  })
);
