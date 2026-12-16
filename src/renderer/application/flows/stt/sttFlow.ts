// STT flow helpers for InterviewApplicationService.
// This file re-exports from sttEventHandlers.ts for backward compatibility.
export type { SttFlowDeps } from './sttEventHandlers';
export {
  resolveSttRouteForStart,
  handleSttStart,
  handleSttStop,
  handleSttCommitWindow,
  handleSttDebugRefineWindow,
  handleSttPreviewWindow,
  handleReset,
  handleResetStt,
  handleClearSttTranscript,
  handleSttError,
  finalizeLocalAudioSegmentForSend,
  finalizeReplayAudioSegmentsForSend,
} from './sttEventHandlers';
