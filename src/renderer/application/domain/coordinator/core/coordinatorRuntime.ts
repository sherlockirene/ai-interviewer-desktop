// coordinatorRuntime contains runtime helper factories for InterviewCoordinator.
import {
  createCoordinatorCardId,
  createCoordinatorRuntimeState,
} from '../state/runtimeState';
import type { InterviewProductStatus } from
  '../../../types/InterviewApplicationTypes';
import type {
  CoordinatorDeps,
  SubscriptionManager,
} from '../state/interviewCoordinator.types';

export const createCoordinatorRuntime = () => {
  return createCoordinatorRuntimeState();
};

export const createCoordinatorRuntimeHelpers = (input: {
  runtimeState: ReturnType<typeof createCoordinatorRuntimeState>;
  subscription: SubscriptionManager;
}) => {
  return {
    createCardId: () => createCoordinatorCardId(input.runtimeState),
    notifyViewState: () => input.subscription.notify(),
  };
};

export const createCoordinatorEffectInput = (input: {
  deps: CoordinatorDeps;
  subscription: SubscriptionManager;
  runtimeState: ReturnType<typeof createCoordinatorRuntimeState>;
  createCardId: () => string;
  notifyViewState: () => void;
}) => {
  return {
    deps: input.deps,
    subscription: input.subscription,
    createCardId: input.createCardId,
    notifyViewState: input.notifyViewState,
    setProductStatusOverride: (status?: InterviewProductStatus) => {
      input.runtimeState.productStatusOverride = status;
    },
    setLastAutoTriggeredFinalText: (value: string | null) => {
      input.runtimeState.lastAutoTriggeredFinalText = value;
    },
    resetAutoTriggeredFinal: () => {
      input.runtimeState.lastAutoTriggeredFinalText = null;
    },
  };
};
