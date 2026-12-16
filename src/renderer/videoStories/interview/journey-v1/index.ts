export { interviewJourneyV1Manifest } from './manifest';
export { MainScreenJourneyView } from './MainScreenJourneyView';
export {
  PROTO_ANSWER_SEGMENT,
  PROTO_EXPLANATION_LENGTH,
  PROTO_TARGET_LOCAL_DEVICE_ID,
  PROTO_TARGET_REMOTE_DEVICE_ID,
} from './prototypeFixtures';
export { QUESTION } from './realflowFixtures';
export {
  JOURNEY_PHASES,
  buildJourneyVideoState,
  buildJourneyViewState,
} from './state';
export { buildPhaseState, usePrototypeJourney } from './usePrototypeJourney';
export type {
  AiFieldRun,
  JourneyActions,
  JourneyPhase,
  JourneyState,
} from './state';
