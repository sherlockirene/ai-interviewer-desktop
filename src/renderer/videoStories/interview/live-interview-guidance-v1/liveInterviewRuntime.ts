// E04 版本化运行时适配：正式视频只从本集入口取得共享面试舱与基础快照契约。
// 共享的是产品展示层，不是 E04 的阶段枚举、Interactive 或 Story 文件。
export { MainScreenJourneyView } from '../journey-v1/MainScreenJourneyView';
export {
  CAPTURED_AT,
  buildSegment,
} from './liveInterviewData';
export {
  buildJourneyViewState,
  buildPhaseState,
} from './liveInterviewData';
export type {
  JourneyActions,
  JourneyPhase,
  JourneyState,
} from './liveInterviewData';
