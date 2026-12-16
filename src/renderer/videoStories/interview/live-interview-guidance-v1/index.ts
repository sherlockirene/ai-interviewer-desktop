// E04 Story 公共导出：正式生产只通过本集自己的版本化入口读取。
export { LiveInterviewGuidanceBaseline } from './LiveInterviewGuidanceBaseline';
export { LiveInterviewGuidanceInteractive } from './LiveInterviewGuidanceInteractive';
export {
  CAPTURED_AT,
  buildPhaseState,
  buildSegment,
  buildJourneyViewState,
  MainScreenJourneyView,
} from './liveInterviewRuntime';
export type {
  JourneyActions,
  JourneyPhase,
  JourneyState,
} from './liveInterviewRuntime';
export { liveInterviewGuidanceV1Manifest } from './manifest';
export {
  LIVE_INTERVIEW_GUIDANCE_STAGE_LABELS,
  LIVE_INTERVIEW_GUIDANCE_STAGES,
} from './liveInterviewGuidanceStages';
export type { LiveInterviewGuidanceStage } from './liveInterviewGuidanceStages';
export {
  buildLiveInterviewGuidanceState,
  buildLiveInterviewGuidanceViewState,
} from './liveInterviewGuidanceFixtures';
