import type { AppError } from 'shared/appError';
import type {
  SttEventContext,
  SttEventProviderMeta,
  SttTextMode,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import { preloadLogger } from '../../logger';

/** 中文：Preload 向上层转发的文本事件及其可选会话身份。 */
export type TextListener = (
  /** 中文：Provider 已产生的文本内容。 */
  text: string,
  /** 中文：产生文本的 STT 会话；本地原生兼容事件可以没有该元数据。 */
  context?: SttEventContext,
  /** 中文：Provider 诊断元数据；业务只把它当作可选展示/归一化信息。 */
  providerMeta?: SttEventProviderMeta,
  /** 中文：结果所属的稳定分段身份；业务据此隔离发送前后的文本。 */
  segmentIdentity?: SttTranscriptSegmentIdentity,
  /** 中文：当前文本是追加增量还是替换快照。 */
  textMode?: SttTextMode
) => void;
/** 中文：Preload 向上层转发的 STT 错误及其可选会话身份。 */
export type ErrorListener = (
  /** 中文：已经归一化的 STT 错误。 */
  error: AppError,
  /** 中文：产生错误的 STT 会话；本地原生兼容事件可以没有该元数据。 */
  context?: SttEventContext,
  /** 中文：Provider 诊断元数据；不参与 Provider 选择和业务状态判断。 */
  providerMeta?: SttEventProviderMeta,
  /** 中文：错误关联的可选识别分段身份；没有分段时保持为空。 */
  segmentIdentity?: SttTranscriptSegmentIdentity
) => void;
/** 中文：公共音频证据失败监听器；与 Provider 文本/终态错误分开。 */
export type AudioEvidenceErrorListener = (
  /** 中文：已经归一化的公共证据错误。 */
  error: AppError,
  /** 中文：产生证据错误的 STT 会话身份。 */
  context?: SttEventContext
) => void;
export type SttRefineLevelPayload = {
  state: 'idle' | 'running' | 'patched' | 'degraded';
  patch?: {
    kind: 'drop' | 'tighten' | 'unchanged';
    startMs: number;
    endMs: number;
    seq?: number;
  };
};

export type SttLevelPayload = {
  level: number;
  bufferedSeconds: number;
  cloudBufferedSeconds?: number;
  stableBufferedSeconds?: number;
  cloudTrackVersion?: number;
  waveformBins?: number[];
  speechActive?: boolean;
  /** 中文：标记该电平来自真实采集片段。 */
  captureActivity?: boolean;
  refine?: SttRefineLevelPayload;
};

export type LevelListener = (payload: SttLevelPayload) => void;

const notifyListeners = <TListener>(
  /** 中文：当前事件类型对应的订阅者集合。 */
  listeners: ReadonlySet<TListener>,
  /** 中文：公共事件名称，用于诊断单个订阅者的失败位置。 */
  eventName: string,
  /** 中文：向一个订阅者交付当前事件的函数。 */
  notify: (listener: TListener) => void
): void => {
  for (const listener of listeners) {
    try {
      notify(listener);
    } catch (error) {
      // 中文：单个页面订阅者异常不能阻断其他订阅者或 STT 公共状态机。
      try {
        preloadLogger.warn('[stt] event listener failed', {
          eventName,
          error: error instanceof Error ? error.message : String(error),
        });
      } catch {
        // 中文：诊断日志异常也不能重新影响公共事件交付。
      }
    }
  }
};

export const createSttEventHandlers = () => {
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
    notifyListeners(partialListeners, 'partial', listener => {
      if (textMode) {
        listener(text, context, providerMeta, segmentIdentity, textMode);
      } else if (context || providerMeta || segmentIdentity) {
        listener(text, context, providerMeta, segmentIdentity);
      } else {
        listener(text);
      }
    });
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
    notifyListeners(finalListeners, 'final', listener => {
      if (textMode) {
        listener(text, context, providerMeta, segmentIdentity, textMode);
      } else if (context || providerMeta || segmentIdentity) {
        listener(text, context, providerMeta, segmentIdentity);
      } else {
        listener(text);
      }
    });
  };

  const emitError = (
    /** 中文：统一 STT 错误。 */
    error: AppError,
    /** 中文：产生错误的会话身份。 */
    context?: SttEventContext,
    /** 中文：可选的 Provider 诊断元数据。 */
    providerMeta?: SttEventProviderMeta,
    /** 中文：错误关联的可选识别分段身份。 */
    segmentIdentity?: SttTranscriptSegmentIdentity
  ) => {
    if (typeof window !== 'undefined' && (window as any).__STT_DIAGNOSTIC__) {
      preloadLogger.debug('[stt-diagnostic] emitError called', {
        code: error.code,
        reason: error.reason ?? null,
      });
    }
    notifyListeners(errorListeners, 'error', listener => {
      if (context || providerMeta || segmentIdentity) {
        listener(error, context, providerMeta, segmentIdentity);
      } else {
        listener(error);
      }
    });
  };

  const emitAudioEvidenceError = (
    /** 中文：已经归一化的公共音频证据错误。 */
    error: AppError,
    /** 中文：产生该错误的活动 STT 会话身份。 */
    context?: SttEventContext
  ) => {
    notifyListeners(
      audioEvidenceErrorListeners,
      'audio_evidence_error',
      listener => {
        listener(error, context);
      }
    );
  };

  const emitLevel = (payload: SttLevelPayload) => {
    notifyListeners(levelListeners, 'level', listener => listener(payload));
  };

  const handlePartial = (listener: TextListener) => {
    partialListeners.add(listener);
    return () => {
      partialListeners.delete(listener);
    };
  };

  const handleFinal = (listener: TextListener) => {
    finalListeners.add(listener);
    return () => {
      finalListeners.delete(listener);
    };
  };

  const handleError = (listener: ErrorListener) => {
    errorListeners.add(listener);
    return () => {
      errorListeners.delete(listener);
    };
  };

  const handleAudioEvidenceError = (listener: AudioEvidenceErrorListener) => {
    audioEvidenceErrorListeners.add(listener);
    return () => {
      audioEvidenceErrorListeners.delete(listener);
    };
  };

  const handleLevel = (listener: LevelListener) => {
    levelListeners.add(listener);
    return () => {
      levelListeners.delete(listener);
    };
  };

  return {
    emitPartial,
    emitFinal,
    emitError,
    emitAudioEvidenceError,
    emitLevel,
    handlePartial,
    handleFinal,
    handleError,
    handleAudioEvidenceError,
    handleLevel,
  };
};
