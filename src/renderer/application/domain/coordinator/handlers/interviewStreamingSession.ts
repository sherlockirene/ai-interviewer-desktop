import type { SttEventSubscriptionFacade } from 'renderer/facade/domain/InterviewFacade';
// interviewStreamingSession manages the streaming STT session lifecycle.
import type { AppError } from 'shared/appError';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttEventSubscriptionSession,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import {
  cancelStreamingSession,
  startStreamingSession,
  stopStreamingSession,
} from '../../../flows/shared/streamingFlow';
import type { InterviewStrategyManager } from '../../strategy/interviewStrategyManager';

export type StreamingSessionDeps = {
  sttEventSubscriptionFacade?: SttEventSubscriptionFacade;
  strategyManager: InterviewStrategyManager;
  onPartial: (
    text: string,
    /** 中文：流式 partial 的公共展示语义和通用分段身份。 */
    options?: {
      /** 中文：改写快照需要替换当前临时文本。 */
      replace?: boolean;
      /** 中文：流式 partial 所属的通用分段身份。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
    }
  ) => void;
  onFinal: (
    text: string,
    /** 中文：流式 final 所属的通用分段身份。 */
    options?: { segmentIdentity?: SttTranscriptSegmentIdentity }
  ) => void;
  onError: (error: AppError) => void;
};

export type StreamingSessionManager = {
  /** 中文：启动绑定指定路由的 STT 流式订阅。 */
  start: (route: SttCapabilityRoute) => void;
  stop: () => Promise<void>;
  cancel: () => Promise<void>;
};

/**
 * Creates a streaming session manager with internal session state.
 */
export const createInterviewStreamingSession = (
  deps: StreamingSessionDeps
): StreamingSessionManager => {
  let session: SttEventSubscriptionSession | undefined;

  const getFlowDeps = () => ({
    sttEventSubscriptionFacade: deps.sttEventSubscriptionFacade,
    sttStreamingMode: deps.strategyManager.getSttStreamingMode(),
    getSession: () => session,
    setSession: (next?: SttEventSubscriptionSession) => {
      session = next;
    },
    onPartial: deps.onPartial,
    onFinal: deps.onFinal,
    onError: deps.onError,
  });

  return {
    start: (route: SttCapabilityRoute) =>
      startStreamingSession(getFlowDeps(), route),
    stop: () => stopStreamingSession(getFlowDeps()),
    cancel: () => cancelStreamingSession(getFlowDeps()),
  };
};
