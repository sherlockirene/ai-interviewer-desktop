// sttStateSync wires STT event handlers to preload API listeners.
import type { AppError } from 'shared/appError';
import type {
  SttEventContext,
  SttEventProviderMeta,
  SttTextMode,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import { preloadLogger } from '../../logger';

import type {
  AudioEvidenceErrorListener,
  ErrorListener,
  LevelListener,
  SttLevelPayload,
  TextListener,
} from './sttEventHandlers';

export type ReturnTypeOfCreateSttEventHandlers = {
  emitPartial: (
    /** 中文：Provider 产生的 partial 文本。 */
    text: string,
    /** 中文：产生该事件的 STT 会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：结果所属的稳定识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity,
    /** 中文：当前文本是追加增量还是替换快照。 */
    textMode?: SttTextMode
  ) => void;
  emitFinal: (
    /** 中文：Provider 产生的 final 文本。 */
    text: string,
    /** 中文：产生该事件的 STT 会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：结果所属的稳定识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity,
    /** 中文：当前文本是追加增量还是替换快照。 */
    textMode?: SttTextMode
  ) => void;
  emitError: (
    /** 中文：已经归一化的 STT 错误。 */
    error: AppError,
    /** 中文：产生该错误的 STT 会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：错误关联的可选识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity
  ) => void;
  emitAudioEvidenceError?: (
    /** 中文：已经归一化的公共音频证据错误。 */
    error: AppError,
    /** 中文：产生该错误的活动 STT 会话身份。 */
    context?: SttEventContext
  ) => void;
  emitLevel?: (payload: SttLevelPayload) => void;
  handlePartial: (listener: TextListener) => () => void;
  handleFinal: (listener: TextListener) => () => void;
  handleError: (listener: ErrorListener) => () => void;
  handleAudioEvidenceError?: (
    listener: AudioEvidenceErrorListener
  ) => () => void;
  handleLevel?: (listener: LevelListener) => () => void;
};

export const createSttStateSync = (
  /** 中文：只提供统一 STT 事件输入的事件处理器。 */
  eventHandlers: ReturnTypeOfCreateSttEventHandlers
) => {
  let stopPartial: (() => void) | null = null;
  let stopFinal: (() => void) | null = null;
  let stopError: (() => void) | null = null;
  let stopAudioEvidenceError: (() => void) | null = null;
  let stopLevel: (() => void) | null = null;
  const partialListeners = new Set<TextListener>();
  const finalListeners = new Set<TextListener>();
  const errorListeners = new Set<ErrorListener>();
  const audioEvidenceErrorListeners = new Set<AudioEvidenceErrorListener>();
  const levelListeners = new Set<LevelListener>();

  const emitPartial = (
    /** 中文：统一 STT partial 文本。 */
    text: string,
    /** 中文：产生文本的 STT 会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：可选的识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity,
    /** 中文：Preload 已确定的临时文本语义。 */
    textMode?: SttTextMode
  ) => {
    for (const listener of partialListeners) {
      if (textMode) {
        listener(text, context, providerMeta, segmentIdentity, textMode);
      } else if (segmentIdentity) {
        listener(text, context, providerMeta, segmentIdentity);
      } else if (context || providerMeta) {
        listener(text, context, providerMeta);
      } else {
        listener(text);
      }
    }
  };

  const emitFinal = (
    /** 中文：统一 STT final 文本。 */
    text: string,
    /** 中文：产生文本的 STT 会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：可选的识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity,
    /** 中文：Preload 已确定的最终文本语义。 */
    textMode?: SttTextMode
  ) => {
    for (const listener of finalListeners) {
      if (textMode) {
        listener(text, context, providerMeta, segmentIdentity, textMode);
      } else if (segmentIdentity) {
        listener(text, context, providerMeta, segmentIdentity);
      } else if (context || providerMeta) {
        listener(text, context, providerMeta);
      } else {
        listener(text);
      }
    }
  };

  const emitError = (
    /** 中文：统一 STT 错误。 */
    error: AppError,
    /** 中文：产生错误的 STT 会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：错误关联的可选识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity
  ) => {
    if (typeof window !== 'undefined' && (window as any).__STT_DIAGNOSTIC__) {
      preloadLogger.debug('[stt-diagnostic] stateSync emitError', {
        code: error.code,
        reason: error.reason ?? null,
      });
    }
    for (const listener of errorListeners) {
      if (segmentIdentity) {
        listener(error, context, providerMeta, segmentIdentity);
      } else if (context || providerMeta) {
        listener(error, context, providerMeta);
      } else {
        listener(error);
      }
    }
  };

  const emitAudioEvidenceError = (
    /** 中文：已经归一化的公共音频证据错误。 */
    error: AppError,
    /** 中文：产生该错误的活动 STT 会话身份。 */
    context?: SttEventContext
  ) => {
    for (const listener of audioEvidenceErrorListeners) {
      listener(error, context);
    }
  };

  const emitLevel = (payload: SttLevelPayload) => {
    for (const listener of levelListeners) {
      listener(payload);
    }
  };

  const hasListeners = () =>
    partialListeners.size +
      finalListeners.size +
      errorListeners.size +
      audioEvidenceErrorListeners.size +
      levelListeners.size >
    0;

  const unbindEventListeners = () => {
    stopPartial?.();
    stopFinal?.();
    stopError?.();
    stopAudioEvidenceError?.();
    stopLevel?.();
    stopPartial = null;
    stopFinal = null;
    stopError = null;
    stopAudioEvidenceError = null;
    stopLevel = null;
  };

  const bindEventListeners = () => {
    unbindEventListeners();
    stopPartial = eventHandlers.handlePartial(emitPartial);
    stopFinal = eventHandlers.handleFinal(emitFinal);
    stopError = eventHandlers.handleError(emitError);
    stopAudioEvidenceError =
      eventHandlers.handleAudioEvidenceError?.(emitAudioEvidenceError) ?? null;
    if (eventHandlers.handleLevel) {
      stopLevel = eventHandlers.handleLevel(emitLevel);
    }
  };

  const ensureBound = () => {
    if (!hasListeners()) {
      return;
    }
    if (
      stopPartial ||
      stopFinal ||
      stopError ||
      stopAudioEvidenceError ||
      stopLevel
    ) {
      return;
    }
    bindEventListeners();
  };

  return {
    onPartial: (listener: TextListener) => {
      partialListeners.add(listener);
      ensureBound();
      return () => {
        partialListeners.delete(listener);
        if (!hasListeners()) {
          unbindEventListeners();
        }
      };
    },
    onFinal: (listener: TextListener) => {
      finalListeners.add(listener);
      ensureBound();
      return () => {
        finalListeners.delete(listener);
        if (!hasListeners()) {
          unbindEventListeners();
        }
      };
    },
    onError: (listener: ErrorListener) => {
      errorListeners.add(listener);
      ensureBound();
      return () => {
        errorListeners.delete(listener);
        if (!hasListeners()) {
          unbindEventListeners();
        }
      };
    },
    onAudioEvidenceError: (listener: AudioEvidenceErrorListener) => {
      audioEvidenceErrorListeners.add(listener);
      ensureBound();
      return () => {
        audioEvidenceErrorListeners.delete(listener);
        if (!hasListeners()) {
          unbindEventListeners();
        }
      };
    },
    onLevel: (listener: LevelListener) => {
      levelListeners.add(listener);
      ensureBound();
      return () => {
        levelListeners.delete(listener);
        if (!hasListeners()) {
          unbindEventListeners();
        }
      };
    },
  };
};
