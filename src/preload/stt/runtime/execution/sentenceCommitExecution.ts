// Sentence-window commit execution module for STT scheduler requests.
import {
  createArtifactFromSnapshot,
  toSttAudioInputFromArtifact,
} from 'lib/audio-core/adapters/sttBatchSnapshotAdapter';
import {
  getAudioVadEngine,
  getAudioVadSileroInferenceTimeoutMs,
  getAudioVadSileroInitTimeoutMs,
  getAudioVadSileroMode,
  isAudioResampleForce16kEnabled,
  isAudioVadCompactEnabled,
  isAudioVadSileroShadowEnabled,
} from 'lib/audio-core/config/audioCoreFlags';
import {
  emitAudioArtifactTrace,
  emitAudioSegmentDecisionTrace,
} from 'lib/audio-core/observability/audioCoreTrace';
import { resolveSentencePayload } from 'lib/audio-core/policy/sentencePayloadPolicy';
import {
  createEnergyVadProvider,
  createVadProviderRegistry,
  runVadPipelineWithFallback,
} from 'lib/audio-core/vad';
import { preloadLogger } from 'preload/logger';
import type { AppError } from 'shared/appError';
import type { SttAudioInput } from 'shared/stt/types';
import { isTimeoutError } from '../../errors/errorMapper';
import type { SttBatchBuffer } from '../../orchestration/batch/infra/buffer';
import type { SttBatchTranscribeOptions } from '../../orchestration/batch/infra/client';
import { resolveSileroVadAssetPaths } from '../silero/assets';
import { createSttSileroVadProvider } from '../silero/provider';
import type { StreamingExecutionRequestContext } from './streamingExecution';
import { toAudioDurationMs, toBase64ByteLength } from './sttAudioMetrics';
import { dumpSentenceCommitAudio } from './sttDebugAudioDump';

const SILERO_VAD_PADDING_MS = 80;
const SILERO_SHORT_SEGMENT_MS = 120;
const SILERO_MAX_FRAGMENTATION_RATIO = 0.7;
const SILERO_MIN_SEGMENTS_FOR_FRAGMENTATION_CHECK = 6;

export type CommitOptions = {
  windowSeconds?: number;
  trimLeadingSilence?: boolean;
  minSpeechMs?: number;
  preferredInput?: SttAudioInput | null;
  audioCoreMetrics?: {
    inputSampleRate: number | null;
    normalizedSampleRate: number | null;
    resampledFrames: number;
    droppedFrames: number;
  };
};

type SentenceCommitExecutionDeps = {
  /** 中文：当前句窗请求冻结的 Provider 标识，仅用于策略观测。 */
  getProviderId: () => string;
  /** 中文：当前 Provider 声明的单次音频最大字节数。 */
  getMaxAudioBytes: () => number | undefined;
  buffer: SttBatchBuffer;
  /** 中文：通过当前 STT 会话执行边界提交一次句窗音频操作。 */
  executeTranscription: (
    /** 中文：VAD 和句窗策略处理后的音频。 */
    input: SttAudioInput,
    /** 中文：本次操作的模式、阶段和请求身份。 */
    options: SttBatchTranscribeOptions,
    /** 中文：调度器生成的请求上下文，由会话执行器继续冻结和取消。 */
    requestContext: StreamingExecutionRequestContext
  ) => Promise<{ text: string }>;
  /** 中文：把句窗结果交给当前 STT 会话执行器的统一事件出口。 */
  publishEvent: (event: {
    /** 中文：句窗策略错误、成功和 Provider 失败的统一阶段。 */
    phase: 'error' | 'final' | 'failed' | 'cancelled' | 'timeout';
    /** 中文：成功时交付文本；策略错误和失败时为空字符串。 */
    text: string;
    /** 中文：策略或 Provider 错误的统一应用错误。 */
    error?: AppError;
  }) => boolean;
  isAbortError: (error: unknown) => boolean;
  mapProviderError: (error: unknown) => AppError;
  nextCommitRequestId: () => number;
  acquireRequestContext: () => StreamingExecutionRequestContext;
};

export const runSentenceCommitTranscription = async (
  deps: SentenceCommitExecutionDeps,
  options: CommitOptions
): Promise<string | undefined> => {
  const providerId = deps.getProviderId();
  const emitErrorWithSession = (error: AppError) => {
    deps.publishEvent({ phase: 'error', text: '', error });
  };
  const maxAudioBytes = deps.getMaxAudioBytes();
  const fitsAudioLimit = (byteLength: number): boolean =>
    maxAudioBytes === undefined || byteLength <= maxAudioBytes;
  const commitRequestId = deps.nextCommitRequestId();
  const beforeTrimInput =
    options.preferredInput ?? deps.buffer.getSnapshot(options.windowSeconds);
  const policyResult =
    options.preferredInput === null || options.preferredInput === undefined
      ? resolveSentencePayload({
          windowSeconds: options.windowSeconds,
          trimLeadingSilence: options.trimLeadingSilence,
          minSpeechMs: options.minSpeechMs,
          maxAudioBytes,
          getCommitSnapshot: policyOptions =>
            deps.buffer.getCommitSnapshot(policyOptions),
        })
      : {
          decision: 'OK' as const,
          input: options.preferredInput,
          effectiveWindowSeconds: options.windowSeconds,
          triggerReason: null,
        };
  const effectiveWindowSeconds = policyResult.effectiveWindowSeconds;
  let input = policyResult.input;
  const commitVadStats = deps.buffer.getLastCommitVadStats?.() ?? null;
  let vadStats = commitVadStats;

  if (beforeTrimInput && !options.preferredInput) {
    const vadEngine = getAudioVadEngine();
    const sileroMode = getAudioVadSileroMode();
    const shouldRunSileroShadow =
      vadEngine === 'silero' || isAudioVadSileroShadowEnabled();

    if (shouldRunSileroShadow) {
      const assets = resolveSileroVadAssetPaths();
      const sileroProvider = createSttSileroVadProvider({
        modelUrl: assets.modelUrl,
        onnxWASMBasePath: assets.onnxWASMBasePath,
        onnxWasmUrl: assets.onnxWasmUrl,
        onnxMjsUrl: assets.onnxMjsUrl,
        initTimeoutMs: getAudioVadSileroInitTimeoutMs(),
        inferenceTimeoutMs: getAudioVadSileroInferenceTimeoutMs(),
      });
      const energyProvider = createEnergyVadProvider();
      const analyzeInput = {
        snapshot: beforeTrimInput,
        trimLeadingSilence: Boolean(options.trimLeadingSilence),
        compactEnabled: isAudioVadCompactEnabled(),
        minSpeechMs: options.minSpeechMs,
        paddingMs: SILERO_VAD_PADDING_MS,
        shortSegmentMs: SILERO_SHORT_SEGMENT_MS,
        maxFragmentationRatio: SILERO_MAX_FRAGMENTATION_RATIO,
        minSegmentsForFragmentationCheck:
          SILERO_MIN_SEGMENTS_FOR_FRAGMENTATION_CHECK,
      };
      const registry = createVadProviderRegistry({
        silero: sileroProvider,
        energy: energyProvider,
      });
      const pipelineResult = await runVadPipelineWithFallback({
        config: {
          engine: 'silero',
          mode: sileroMode,
          shadowEnabled: isAudioVadSileroShadowEnabled(),
        },
        registry,
        analyzeInput,
        fallbackEngine: 'energy',
      });
      const sileroShadow = pipelineResult.primaryResult;
      const shouldReplaceWithSilero =
        vadEngine === 'silero' && sileroMode === 'replace';

      if (!sileroShadow) {
        preloadLogger.warn('[audio-core] silero vad unavailable', {
          requestId: commitRequestId,
          providerId,
          mode: sileroMode,
          enabledEngine: vadEngine,
        });

        if (shouldReplaceWithSilero) {
          const energyFallback = pipelineResult.fallbackResult;

          if (energyFallback?.ok && energyFallback.output) {
            if (fitsAudioLimit(energyFallback.output.audio.byteLength)) {
              input = energyFallback.output;
              vadStats = {
                speechSegmentsCount: energyFallback.metrics.segmentCount,
                totalSpeechMs: energyFallback.metrics.speechMs,
                removedSilenceMs: energyFallback.metrics.removedSilenceMs,
                paddingMs: SILERO_VAD_PADDING_MS,
              };
              preloadLogger.info('[audio-core] energy vad fallback applied', {
                requestId: commitRequestId,
                providerId,
                fallbackFrom: 'silero_unavailable',
                speechMs: energyFallback.metrics.speechMs,
                removedSilenceMs: energyFallback.metrics.removedSilenceMs,
                segmentCount: energyFallback.metrics.segmentCount,
              });
            } else {
              preloadLogger.warn('[audio-core] silero replace fallback', {
                requestId: commitRequestId,
                providerId,
                reason: 'energy_audio_payload_too_large',
                energyBytes: energyFallback.output.audio.byteLength,
                maxPayloadBytes: maxAudioBytes ?? null,
              });
            }
          }
        }
      } else {
        preloadLogger.info('[audio-core] silero vad shadow', {
          requestId: commitRequestId,
          providerId,
          mode: sileroMode,
          enabledEngine: vadEngine,
          ok: sileroShadow.ok,
          fallbackReason: sileroShadow.fallbackReason ?? null,
          errorMessage: sileroShadow.errorMessage ?? null,
          initMs: sileroShadow.metrics.initMs,
          assetCheckMs: sileroShadow.metrics.assetCheckMs,
          inferenceMs: sileroShadow.metrics.inferenceMs,
          segmentCount: sileroShadow.metrics.segmentCount,
          speechMs: sileroShadow.metrics.speechMs,
          removedSilenceMs: sileroShadow.metrics.removedSilenceMs,
          shortSegmentCount: sileroShadow.metrics.shortSegmentCount,
          fragmentationRatio: sileroShadow.metrics.fragmentationRatio,
          baseAssetPath: assets.baseAssetPath,
          onnxWASMBasePath: assets.onnxWASMBasePath,
          onnxMjsUrl: assets.onnxMjsUrl,
          assetResolutionSource: assets.source,
        });

        if (shouldReplaceWithSilero) {
          const selectedResult = pipelineResult.selectedResult;

          if (
            selectedResult &&
            !pipelineResult.usedFallback &&
            selectedResult.ok &&
            selectedResult.output
          ) {
            if (fitsAudioLimit(selectedResult.output.audio.byteLength)) {
              input = selectedResult.output;
              vadStats = {
                speechSegmentsCount: selectedResult.metrics.segmentCount,
                totalSpeechMs: selectedResult.metrics.speechMs,
                removedSilenceMs: selectedResult.metrics.removedSilenceMs,
                paddingMs: SILERO_VAD_PADDING_MS,
              };
            } else {
              preloadLogger.warn('[audio-core] silero replace fallback', {
                requestId: commitRequestId,
                providerId,
                reason: 'audio_payload_too_large',
                sileroBytes: selectedResult.output.audio.byteLength,
                maxPayloadBytes: maxAudioBytes ?? null,
              });
            }
          } else if (pipelineResult.usedFallback) {
            const energyFallback = pipelineResult.fallbackResult;

            if (energyFallback?.ok && energyFallback.output) {
              if (fitsAudioLimit(energyFallback.output.audio.byteLength)) {
                input = energyFallback.output;
                vadStats = {
                  speechSegmentsCount: energyFallback.metrics.segmentCount,
                  totalSpeechMs: energyFallback.metrics.speechMs,
                  removedSilenceMs: energyFallback.metrics.removedSilenceMs,
                  paddingMs: SILERO_VAD_PADDING_MS,
                };
                preloadLogger.info('[audio-core] energy vad fallback applied', {
                  requestId: commitRequestId,
                  providerId,
                  fallbackFrom: 'silero',
                  speechMs: energyFallback.metrics.speechMs,
                  removedSilenceMs: energyFallback.metrics.removedSilenceMs,
                  segmentCount: energyFallback.metrics.segmentCount,
                });
              } else {
                preloadLogger.warn('[audio-core] silero replace fallback', {
                  requestId: commitRequestId,
                  providerId,
                  reason: 'energy_audio_payload_too_large',
                  energyBytes: energyFallback.output.audio.byteLength,
                  maxPayloadBytes: maxAudioBytes ?? null,
                });
              }
            } else {
              preloadLogger.warn('[audio-core] silero replace fallback', {
                requestId: commitRequestId,
                providerId,
                reason: selectedResult?.fallbackReason ?? 'unknown',
                errorMessage: selectedResult?.errorMessage ?? null,
                energyFallbackReason: energyFallback?.fallbackReason ?? null,
                energyFallbackError: energyFallback?.errorMessage ?? null,
              });
            }
          } else {
            preloadLogger.warn('[audio-core] silero replace fallback', {
              requestId: commitRequestId,
              providerId,
              reason: sileroShadow.fallbackReason ?? 'unknown',
              errorMessage: sileroShadow.errorMessage ?? null,
            });
          }
        }
      }
    }
  }

  preloadLogger.info('[audio-core] sentence policy decision', {
    requestId: commitRequestId,
    providerId,
    decision: policyResult.decision,
    triggerReason: policyResult.triggerReason,
    maxPayloadBytes: maxAudioBytes ?? null,
    audioBytes: input?.audio.byteLength ?? 0,
    windowSeconds: effectiveWindowSeconds ?? null,
  });

  emitAudioSegmentDecisionTrace(preloadLogger, {
    providerId,
    sessionMode: 'sentence_window_commit',
    segmentKind: 'commit',
    decision: policyResult.decision,
    triggerReason: policyResult.triggerReason,
    windowSeconds: effectiveWindowSeconds ?? null,
    durationMs: toAudioDurationMs(input),
    dataLen: input?.audio.byteLength ?? 0,
    base64Bytes: toBase64ByteLength(input?.audio.byteLength ?? 0),
    inputSampleRate: options.audioCoreMetrics?.inputSampleRate ?? null,
    normalizedSampleRate:
      options.audioCoreMetrics?.normalizedSampleRate ??
      input?.format.sampleRate ??
      null,
    speechSegmentsCount: commitVadStats?.speechSegmentsCount ?? null,
    totalSpeechMs: commitVadStats?.totalSpeechMs ?? null,
    removedSilenceMs: commitVadStats?.removedSilenceMs ?? null,
  });

  if (
    (policyResult.decision === 'TOO_LARGE' ||
      policyResult.decision === 'TOO_LONG') &&
    input
  ) {
    preloadLogger.warn('[stt] sentence commit payload too large', {
      requestId: commitRequestId,
      providerId,
      decision: policyResult.decision,
      maxBytes: maxAudioBytes ?? null,
      audioBytes: input.audio.byteLength,
      windowSeconds: effectiveWindowSeconds ?? null,
    });
    emitErrorWithSession({
      code: 'retryable',
      reason:
        policyResult.decision === 'TOO_LONG'
          ? 'audio_too_long'
          : 'audio_payload_too_large',
    });
    return;
  }

  await dumpSentenceCommitAudio({
    requestId: commitRequestId,
    providerId,
    postResample: isAudioResampleForce16kEnabled() ? beforeTrimInput : null,
    beforeTrim: beforeTrimInput,
    afterTrim: input,
    metrics: {
      inputSampleRate: options.audioCoreMetrics?.inputSampleRate ?? null,
      normalizedSampleRate:
        options.audioCoreMetrics?.normalizedSampleRate ?? null,
      resampledFrames: options.audioCoreMetrics?.resampledFrames ?? null,
      droppedFrames: options.audioCoreMetrics?.droppedFrames ?? null,
      speechSegmentsCount: vadStats?.speechSegmentsCount ?? null,
      totalSpeechMs: vadStats?.totalSpeechMs ?? null,
      removedSilenceMs: vadStats?.removedSilenceMs ?? null,
      vadPaddingMs: vadStats?.paddingMs ?? null,
    },
  });

  const beforeTrimArtifact = createArtifactFromSnapshot(beforeTrimInput, {
    stage: 'before_trim',
    trimEnabled: Boolean(options.trimLeadingSilence),
    minSpeechMs: options.minSpeechMs ?? null,
    windowSeconds: effectiveWindowSeconds ?? null,
  });
  const afterTrimArtifact = createArtifactFromSnapshot(input, {
    stage: 'after_trim',
    trimEnabled: Boolean(options.trimLeadingSilence),
    minSpeechMs: options.minSpeechMs ?? null,
    windowSeconds: effectiveWindowSeconds ?? null,
  });

  if (beforeTrimArtifact) {
    emitAudioArtifactTrace(preloadLogger, {
      providerId,
      trimEnabled: Boolean(options.trimLeadingSilence),
      artifact: beforeTrimArtifact,
    });
  }
  if (afterTrimArtifact) {
    emitAudioArtifactTrace(preloadLogger, {
      providerId,
      trimEnabled: Boolean(options.trimLeadingSilence),
      artifact: afterTrimArtifact,
    });
    input = toSttAudioInputFromArtifact(afterTrimArtifact);
  }

  if (!input) {
    emitErrorWithSession({
      code: 'retryable',
      reason: 'empty_audio',
    });
    return undefined;
  }
  preloadLogger.info('[stt] sentence commit trim stats', {
    requestId: commitRequestId,
    providerId,
    beforeTrimBytes: beforeTrimInput?.audio.byteLength ?? 0,
    afterTrimBytes: input.audio.byteLength,
    beforeTrimDurationMs: toAudioDurationMs(beforeTrimInput),
    afterTrimDurationMs: toAudioDurationMs(input),
    trimEnabled: Boolean(options.trimLeadingSilence),
    minSpeechMs: options.minSpeechMs ?? null,
    effectiveWindowSeconds: effectiveWindowSeconds ?? null,
    maxPayloadBytes: maxAudioBytes ?? null,
    sentToProviderBytes: input.audio.byteLength,
    sentToProviderBase64Bytes: toBase64ByteLength(input.audio.byteLength),
    sentToProviderDurationMs: toAudioDurationMs(input),
    inputSampleRate: options.audioCoreMetrics?.inputSampleRate ?? null,
    normalizedSampleRate:
      options.audioCoreMetrics?.normalizedSampleRate ?? input.format.sampleRate,
    resampledFrames: options.audioCoreMetrics?.resampledFrames ?? null,
    droppedFrames: options.audioCoreMetrics?.droppedFrames ?? null,
    speechSegmentsCount: vadStats?.speechSegmentsCount ?? null,
    totalSpeechMs: vadStats?.totalSpeechMs ?? null,
    removedSilenceMs: vadStats?.removedSilenceMs ?? null,
    vadPaddingMs: vadStats?.paddingMs ?? null,
  });

  const requestContext = deps.acquireRequestContext();
  try {
    const transcript = await deps.executeTranscription(
      input,
      {
        requestId: requestContext.requestId,
        mode: 'sentence_window_commit',
        operation: 'commit',
      },
      requestContext
    );
    if (!requestContext.isCurrent()) {
      return undefined;
    }
    deps.publishEvent({ phase: 'final', text: transcript.text });
    return transcript.text;
  } catch (error) {
    if (isTimeoutError(error)) {
      // 中文：Provider 专用超时错误也必须交付 timeout，不得按普通失败或取消处理。
      if (requestContext.isCurrent()) {
        deps.publishEvent({ phase: 'timeout', text: '' });
      }
    } else if (deps.isAbortError(error)) {
      // 中文：正常 stop 会让请求代次失效，不制造噪声；独立取消或超时仍交付终态。
      if (requestContext.isCurrent()) {
        deps.publishEvent({
          phase: 'cancelled',
          text: '',
        });
      }
    } else {
      const mappedError = deps.mapProviderError(error);
      preloadLogger.warn('[stt] sentence commit error diagnosis', {
        requestId: commitRequestId,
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
    return undefined;
  } finally {
    requestContext.release();
  }
};
