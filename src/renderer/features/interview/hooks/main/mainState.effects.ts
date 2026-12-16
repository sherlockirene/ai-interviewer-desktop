// Runtime side-effect helpers for main screen state machine.
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import {
  bindSttLevelTelemetrySource,
  resetSttLevelTelemetryBridgeForTests,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryBridge';

export const __resetSttLevelListenerStateForTests = () => {
  resetSttLevelTelemetryBridgeForTests();
};

export const subscribeMainRuntimeState = (input: {
  /** 中文：提供面试页面公共运行时订阅和 STT 事件桥接能力。 */
  runtime: ReturnType<
    typeof import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    ).getInterviewRuntime
  >;
  /** 中文：接收应用层已经投影的主屏低频视图状态。 */
  setViewState: (state: InterviewViewState) => void;
}) => {
  const handleViewState = (
    /** 中文：应用层生成的主屏低频视图状态。 */
    nextViewState: InterviewViewState
  ) => {
    input.setViewState(nextViewState);
  };
  const unsubscribe =
    input.runtime.service.subscribeMainScreenState(handleViewState);
  const noop = () => undefined;
  const shouldBridgeLegacyEvents =
    input.runtime.sttStreamingMode === 'batch_only';
  const stopEvents = shouldBridgeLegacyEvents
    ? input.runtime.sttEvents.onEvent(event => {
        if (event.kind === 'partial') {
          input.runtime.service.handleSttPartial(event.text ?? '', {
            /** 中文：是否替换临时文本由统一事件语义决定，不看 Provider。 */
            replace: event.textMode === 'replace',
            ...(event.segmentIdentity
              ? { segmentIdentity: event.segmentIdentity }
              : {}),
          });
          return;
        }
        if (event.kind === 'final') {
          input.runtime.service.handleSttFinal(event.text ?? '', {
            /** 中文：分段幂等身份由统一事件桥提供，不暴露 Provider 原始事件。 */
            segmentIdentity: event.segmentIdentity,
          });
          return;
        }
        if (event.kind === 'error') {
          input.runtime.service.handleSttError(event.error);
        }
      })
    : noop;
  return () => {
    stopEvents();
    unsubscribe();
  };
};

export const bindSttLevelListener = (input: {
  app: typeof window.App;
  runtime: ReturnType<
    typeof import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    ).getInterviewRuntime
  >;
  setSttAudioLevel?: (level: number) => void;
  setSttSpeechActive?: (active: boolean) => void;
}) => {
  return bindSttLevelTelemetrySource({
    subscribe: input.app?.stt?.onLevel,
    isActive: () => {
      const viewState = input.runtime.service.getViewState?.();
      return !viewState?.stt?.status || viewState.stt.status === 'listening';
    },
    onLevel: input.setSttAudioLevel,
    onSpeechActive: input.setSttSpeechActive,
    onBufferedSeconds: seconds =>
      input.runtime.service.handleSttWindowBufferedSec(seconds),
  });
};
