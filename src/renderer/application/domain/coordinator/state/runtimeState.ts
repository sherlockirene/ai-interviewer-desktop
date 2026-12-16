// Runtime mutable state helpers for InterviewCoordinator.
import type { InterviewProductStatus } from
  '../../../types/InterviewApplicationTypes';

export type CoordinatorRuntimeState = {
  lastAutoTriggeredFinalText: string | null;
  productStatusOverride?: InterviewProductStatus;
  cardSeed: number;
};

export const createCoordinatorRuntimeState = (): CoordinatorRuntimeState => ({
  lastAutoTriggeredFinalText: null,
  productStatusOverride: undefined,
  cardSeed: 0,
});

export const createCoordinatorCardId = (
  runtimeState: CoordinatorRuntimeState
): string => {
  const next = runtimeState.cardSeed;
  runtimeState.cardSeed += 1;
  return `card_${next}`;
};
