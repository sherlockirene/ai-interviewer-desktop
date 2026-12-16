import type { SttEventSubscriptionFacade } from 'renderer/facade/domain/InterviewFacade';
// Streaming session helpers for InterviewApplicationService.
import type { AppError } from 'shared/appError';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttEventSubscriptionSession,
  SttStreamingError,
  SttStreamingEvent,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';

export type SttStreamingMode =
  | 'batch_only'
  | 'streaming_only'
  | 'streaming_with_batch_fallback';

/** 中文：应用层收到的 STT 文本展示语义；文本内容本身已由 Preload 投影。 */
type StreamingTextOptions = {
  /** 中文：当前文本所属的稳定识别分段。 */
  segmentIdentity?: SttTranscriptSegmentIdentity;
  /** 中文：Provider 改写快照需要替换当前临时文本。 */
  replace?: boolean;
};

type StreamingFlowDeps = {
  sttEventSubscriptionFacade?: SttEventSubscriptionFacade;
  sttStreamingMode: SttStreamingMode;
  getSession: () => SttEventSubscriptionSession | undefined;
  setSession: (session?: SttEventSubscriptionSession) => void;
  onPartial: (
    text: string,
    /** 中文：流式文本的公共展示语义和稳定分段身份。 */
    options?: StreamingTextOptions
  ) => void;
  onFinal: (
    text: string,
    /** 中文：最终文本所属的稳定分段身份；用于发送边界隔离迟到结果。 */
    options?: { segmentIdentity?: SttTranscriptSegmentIdentity }
  ) => void;
  onError: (error: AppError) => void;
};

export const startStreamingSession = (
  /** 中文：当前面试 STT 流程依赖。 */
  deps: StreamingFlowDeps,
  /** 中文：本次 STT 会话启动时冻结的路由。 */
  route: SttCapabilityRoute
): void => {
  if (!deps.sttEventSubscriptionFacade) {
    return;
  }
  if (deps.getSession()) {
    return;
  }
  if (deps.sttStreamingMode === 'batch_only') {
    return;
  }
  // Observability: log streaming session start and selected strategy.
  // TODO: Implement fallback from streaming to batch when enabled.
  const session = deps.sttEventSubscriptionFacade.subscribe(event => {
    if (deps.getSession() !== session) {
      return;
    }
    handleStreamingEvent(deps, event);
  }, route);
  deps.setSession(session);
};

export const stopStreamingSession = async (
  deps: StreamingFlowDeps
): Promise<void> => {
  const session = detachStreamingSession(deps);
  if (!session) {
    return;
  }
  await session.stop();
};

export const cancelStreamingSession = async (
  deps: StreamingFlowDeps
): Promise<void> => {
  const session = detachStreamingSession(deps);
  if (!session) {
    return;
  }
  await session.cancel();
};

const handleStreamingEvent = (
  deps: StreamingFlowDeps,
  event: SttStreamingEvent
): void => {
  switch (event.type) {
    case 'partial':
      {
        const options: StreamingTextOptions = {
          ...(event.segmentIdentity
            ? { segmentIdentity: event.segmentIdentity }
            : {}),
          ...(event.textMode === 'replace' ? { replace: true } : {}),
        };
        if (Object.keys(options).length > 0) {
          deps.onPartial(event.text, options);
        } else {
          deps.onPartial(event.text);
        }
      }
      return;
    case 'final':
      if (event.segmentIdentity) {
        deps.onFinal(event.text, { segmentIdentity: event.segmentIdentity });
      } else {
        deps.onFinal(event.text);
      }
      return;
    case 'error':
      // Observability: record streaming errors for troubleshooting.
      void stopStreamingSession(deps);
      deps.onError(toStreamingAppError(event.error));
      return;
    default: {
      const exhaustiveCheck: never = event;
      void exhaustiveCheck;
    }
  }
};

const toStreamingAppError = (error: SttStreamingError): AppError => {
  if (error.appCode) {
    return { code: error.appCode, message: error.message };
  }
  return {
    code: error.retryable ? 'retryable' : 'fatal',
    message: error.message,
  };
};

const detachStreamingSession = (
  deps: StreamingFlowDeps
): SttEventSubscriptionSession | undefined => {
  const session = deps.getSession();
  if (!session) {
    return undefined;
  }
  deps.setSession(undefined);
  session.unsubscribe();
  return session;
};
