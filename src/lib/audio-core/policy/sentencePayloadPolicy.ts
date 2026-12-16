// 句窗音频输入的通用裁剪和大小保护策略；不绑定具体 Provider。
import type { SttAudioInput } from 'shared/stt/types';

/** 中文：句窗策略重新读取音频快照时使用的参数。 */
export type SentenceSnapshotOptions = {
  /** 中文：本次快照最多覆盖的音频时长，单位为秒。 */
  seconds?: number;
  /** 中文：是否在快照中移除前置静音。 */
  trimLeadingSilence?: boolean;
  /** 中文：保留语音片段的最短时长，单位为毫秒。 */
  minSpeechMs?: number;
};

/** 中文：句窗输入准备策略的依赖和 Provider 能力上限。 */
export type SentencePayloadPolicyInput = {
  /** 中文：调用方要求的原始窗口时长，单位为秒。 */
  windowSeconds?: number;
  /** 中文：是否在音频快照中移除前置静音。 */
  trimLeadingSilence?: boolean;
  /** 中文：最短语音片段时长，单位为毫秒。 */
  minSpeechMs?: number;
  /** 中文：Provider 单次音频请求的最大字节数。 */
  maxAudioBytes?: number;
  /** 中文：按指定窗口和 VAD 参数获取音频快照。 */
  getCommitSnapshot: (
    /** 中文：本次读取快照所使用的窗口和静音裁剪参数。 */
    options: SentenceSnapshotOptions
  ) => SttAudioInput | null;
};

/** 中文：句窗输入准备结果，供公共执行器决定是否发起 Provider 请求。 */
export type SentencePayloadPolicyDecision =
  | 'OK'
  | 'TRUNCATED'
  | 'EMPTY'
  | 'TOO_LARGE'
  | 'TOO_LONG';

/** 中文：句窗输入准备的结果和最终采用的窗口信息。 */
export type SentencePayloadPolicyResult = {
  /** 中文：本次快照是否可提交以及是否经过裁剪。 */
  decision: SentencePayloadPolicyDecision;
  /** 中文：经过窗口裁剪后的音频快照；空音频时为 null。 */
  input: SttAudioInput | null;
  /** 中文：实际采用的窗口时长，单位为秒。 */
  effectiveWindowSeconds: number | undefined;
  /** 中文：策略决策的可观测原因。 */
  triggerReason: string | null;
};

/**
 * 按 Provider 能力上限解析句窗音频输入。
 * 未声明大小上限的 Provider 只执行快照读取，不执行大小裁剪。
 */
export const resolveSentencePayload = (
  /** 中文：窗口参数、Provider 上限和快照读取函数。 */
  input: SentencePayloadPolicyInput
): SentencePayloadPolicyResult => {
  let effectiveWindowSeconds = input.windowSeconds;
  let hasTriedWindowShrink = false;
  let snapshot = input.getCommitSnapshot({
    seconds: effectiveWindowSeconds,
    trimLeadingSilence: input.trimLeadingSilence,
    minSpeechMs: input.minSpeechMs,
  });

  if (!snapshot) {
    return {
      decision: 'EMPTY',
      input: null,
      effectiveWindowSeconds,
      triggerReason: 'empty_audio',
    };
  }

  const maxAudioBytes = input.maxAudioBytes;
  const hasAudioLimit = typeof maxAudioBytes === 'number' && maxAudioBytes > 0;
  if (
    hasAudioLimit &&
    snapshot.audio.byteLength > maxAudioBytes &&
    typeof effectiveWindowSeconds === 'number' &&
    effectiveWindowSeconds > 1
  ) {
    const reducedWindowSeconds = Math.max(
      1,
      Math.floor(
        (effectiveWindowSeconds * maxAudioBytes) / snapshot.audio.byteLength
      )
    );

    if (reducedWindowSeconds < effectiveWindowSeconds) {
      hasTriedWindowShrink = true;
      effectiveWindowSeconds = reducedWindowSeconds;
      snapshot = input.getCommitSnapshot({
        seconds: effectiveWindowSeconds,
        trimLeadingSilence: input.trimLeadingSilence,
        minSpeechMs: input.minSpeechMs,
      });
      if (!snapshot) {
        return {
          decision: 'EMPTY',
          input: null,
          effectiveWindowSeconds,
          triggerReason: 'empty_after_truncate',
        };
      }
      if (snapshot.audio.byteLength <= maxAudioBytes) {
        return {
          decision: 'TRUNCATED',
          input: snapshot,
          effectiveWindowSeconds,
          triggerReason: 'max_payload_guard',
        };
      }
      return {
        decision: 'TOO_LONG',
        input: snapshot,
        effectiveWindowSeconds,
        triggerReason: 'max_payload_guard',
      };
    }
  }

  if (hasAudioLimit && snapshot.audio.byteLength > maxAudioBytes) {
    return {
      decision: hasTriedWindowShrink ? 'TOO_LONG' : 'TOO_LARGE',
      input: snapshot,
      effectiveWindowSeconds,
      triggerReason: 'max_payload_guard',
    };
  }

  return {
    decision: 'OK',
    input: snapshot,
    effectiveWindowSeconds,
    triggerReason: null,
  };
};
