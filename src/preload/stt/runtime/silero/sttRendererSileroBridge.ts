import type {
  SileroVadAnalyzeInput,
  SileroVadAnalyzeResult,
} from 'lib/audio-core/vad/providers/silero/sileroVadEngine';
import {
  SILERO_BRIDGE_REQUEST_EVENT,
  SILERO_BRIDGE_RESPONSE_EVENT,
  type SileroBridgeRequest,
  type SileroBridgeResponse,
} from 'shared/stt/sileroBridge';

let nextRequestId = 0;

export const analyzeSileroVadSnapshotViaRenderer = async (input: {
  payload: Omit<SileroVadAnalyzeInput, 'validateAssets'>;
  timeoutMs: number;
}): Promise<SileroVadAnalyzeResult> => {
  if (typeof window === 'undefined') {
    return {
      ok: false,
      fallbackReason: 'init_failed',
      errorMessage: 'renderer_bridge_unavailable',
      output: null,
      segments: [],
      metrics: {
        initMs: null,
        assetCheckMs: null,
        inferenceMs: 0,
        segmentCount: 0,
        speechMs: 0,
        removedSilenceMs: 0,
        shortSegmentCount: 0,
        fragmentationRatio: 0,
      },
    };
  }

  const requestId = `${Date.now()}-${nextRequestId++}`;
  const request: SileroBridgeRequest = {
    requestId,
    payload: input.payload,
    assetCheckTimeoutMs: input.timeoutMs,
  };

  return new Promise<SileroVadAnalyzeResult>(resolve => {
    const timer = setTimeout(() => {
      window.removeEventListener(
        SILERO_BRIDGE_RESPONSE_EVENT,
        onResponse as EventListener
      );
      resolve({
        ok: false,
        fallbackReason: 'init_timeout',
        errorMessage: 'renderer_bridge_timeout',
        output: null,
        segments: [],
        metrics: {
          initMs: null,
          assetCheckMs: null,
          inferenceMs: 0,
          segmentCount: 0,
          speechMs: 0,
          removedSilenceMs: 0,
          shortSegmentCount: 0,
          fragmentationRatio: 0,
        },
      });
    }, input.timeoutMs + 200);

    const onResponse = (event: Event) => {
      const detail = (event as CustomEvent<SileroBridgeResponse>).detail;
      if (!detail || detail.requestId !== requestId) {
        return;
      }
      clearTimeout(timer);
      window.removeEventListener(
        SILERO_BRIDGE_RESPONSE_EVENT,
        onResponse as EventListener
      );
      resolve(detail.result);
    };

    window.addEventListener(
      SILERO_BRIDGE_RESPONSE_EVENT,
      onResponse as EventListener
    );
    window.dispatchEvent(
      new CustomEvent<SileroBridgeRequest>(SILERO_BRIDGE_REQUEST_EVENT, {
        detail: request,
      })
    );
  });
};
