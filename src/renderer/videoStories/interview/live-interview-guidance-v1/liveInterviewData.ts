// E04 版本化纯数据适配：供视频 Recipe/Projection 使用，不加载 React 产品组件。
export {
  CAPTURED_AT,
  buildSegment,
} from '../journey-v1/prototypeFixtures';
export {
  buildJourneyViewState,
  buildJourneyVideoState as buildPhaseState,
} from '../journey-v1/state';
export type {
  JourneyActions,
  JourneyPhase,
  JourneyState,
} from '../journey-v1/state';
