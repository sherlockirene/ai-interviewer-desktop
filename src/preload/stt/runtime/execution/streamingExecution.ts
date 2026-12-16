// Streaming execution module for partial/final STT scheduler requests.
import { emitAudioSegmentDecisionTrace } from 'lib/audio-core/observability/audioCoreTrace';
import { getStreamingSnapshot } from 'lib/audio-core/segmenter/streamingSegmenter';
import { preloadLogger } from 'preload/logger';
import type { AppError } from 'shared/appError';
import type { SttAudioInput } from 'shared/stt/types';
import { isTimeoutError } from '../../errors/errorMapper';
import type { SttBatchTranscribeOptions } from '../../orchestration/batch/infra/client';
import { toAudioDurationMs, toBase64ByteLength } from './sttAudioMetrics';

export type StreamingExecutionRequestContext = {
  /** 中文：公共 STT 请求稳定标识，用于 Debug 和 Provider 结果关联。 */
  requestId: string;
  signal: AbortSignal;
  isCurrent: () => boolean;
  release: () => void;
};

type StreamingExecutionDeps = {
  /** 中文：当前请求冻结的 Provider 标识，仅用于观测和错误上下文。 */
  getProviderId: () => string;
  /** 中文：通过当前 STT 会话执行边界提交一次音频操作。 */
  executeTranscription: (
    /** 中文：音频快照，不在该层重新选择 Provider。 */
    input: SttAudioInput,
    /** 中文：本次操作的模式、阶段和请求身份。 */
    options: SttBatchTranscribeOptions,
    /** 中文：调度器生成的请求上下文，由会话执行器继续冻结和取消。 */
    requestContext: StreamingExecutionRequestContext
  ) => Promise<{ text: string }>;
  getSnapshot: (seconds?: number) => SttAudioInput | null;
  /** 中文：把 Provider 结果交给当前 STT 会话执行器的统一事件出口。 */
  publishEvent: (event: {
    /** 中文：Provider 片段成功或失败的统一事件阶段。 */
    phase: 'partial' | 'final' | 'failed' | 'cancelled' | 'timeout';
    /** 中文：成功时交付的文本；失败时为空字符串。 */
    text: string;
    /** 中文：Provider 错误归一化后的应用错误。 */
    error?: AppError;
  }) => boolean;
  isAbortError: (error: unknown) => boolean;
  mapProviderError: (error: unknown) => AppError;
  acquireRequestContext: () => StreamingExecutionRequestContext;
};

export const runStreamingTranscription = async (
  deps: StreamingExecutionDeps,
  options: {
    segmentKind: 'partial' | 'final';
    partialWindowSeconds?: number;
  }
): Promise<void> => {
  const input = getStreamingSnapshot(deps.getSnapshot, {
    kind: options.segmentKind,
    partialWindowSeconds: options.partialWindowSeconds,
  });
  if (!input) {
    return;
  }

  emitAudioSegmentDecisionTrace(preloadLogger, {
    providerId: deps.getProviderId(),
    sessionMode: 'continuous_stream',
    segmentKind: options.segmentKind,
    decision: 'OK',
    triggerReason: null,
    windowSeconds: options.segmentKind === 'partial' ? 6 : null,
    durationMs: toAudioDurationMs(input),
    dataLen: input.audio.byteLength,
    base64Bytes: toBase64ByteLength(input.audio.byteLength),
    inputSampleRate: null,
    normalizedSampleRate: input.format.sampleRate,
  });

  const requestContext = deps.acquireRequestContext();
  try {
    const transcript = await deps.executeTranscription(
      input,
      {
        requestId: requestContext.requestId,
        mode: 'continuous_stream',
        operation: options.segmentKind,
      },
      requestContext
    );
    if (!requestContext.isCurrent()) {
      return;
    }
    deps.publishEvent({ phase: options.segmentKind, text: transcript.text });
  } catch (error) {
    if (isTimeoutError(error)) {
      // 中文：公共超时或 Provider 映射超时都必须交付 timeout，不能降级成取消。
      if (requestContext.isCurrent()) {
        deps.publishEvent({ phase: 'timeout', text: '' });
      }
    } else if (deps.isAbortError(error)) {
      // 中文：停止流程会先让 requestContext 失效，不向正常 stop 伪造取消错误；
      // 外部取消或公共超时仍必须交付可识别的单次终态。
      if (requestContext.isCurrent()) {
        deps.publishEvent({
          phase: 'cancelled',
          text: '',
        });
      }
    } else {
      const mappedError = deps.mapProviderError(error);
      preloadLogger.warn('[stt] streaming transcription error diagnosis', {
        segmentKind: options.segmentKind,
        rawErrorType: typeof error,
        rawErrorConstructor:
          (error as { constructor?: { name?: string } })?.constructor?.name ??
          null,
        rawErrorMessage: error instanceof Error ? error.message : null,
        rawErrorName: error instanceof Error ? error.name : null,
        rawErrorCode:
          typeof (error as { code?: unknown })?.code === 'string'
            ? (error as { code: string }).code
            : null,
        rawErrorReason:
          typeof (error as { reason?: unknown })?.reason === 'string'
            ? (error as { reason: string }).reason
            : null,
        rawErrorStatus:
          typeof (error as { status?: unknown })?.status === 'number'
            ? (error as { status: number }).status
            : null,
        mappedErrorCode: mappedError.code,
        mappedErrorMessage: mappedError.message ?? null,
        mappedErrorReason:
          (mappedError as { reason?: unknown })?.reason ?? null,
        rawErrorJson: (() => {
          try {
            return JSON.stringify(error);
          } catch {
            return String(error);
          }
        })(),
      });
      deps.publishEvent({ phase: 'failed', text: '', error: mappedError });
    }
  } finally {
    requestContext.release();
  }
};
