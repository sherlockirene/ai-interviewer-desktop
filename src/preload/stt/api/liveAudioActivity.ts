import {
  getAudioChunkDurationSec,
  isAudioChunkSpeechActive,
  normalizeAudioChunkLevel,
} from 'lib/audio/speech/audioSpeechActivity';
import type { AudioChunk } from 'shared/audio/types';
import type { SttLevelPayload } from './sttEventHandlers';

/** 中文：将长会话输入音频按现有共同规则投影为语音活动，不依赖 Provider。 */
export const createLiveAudioActivity = (
  /** 中文：向现有 STT 遥测出口交付归一化音量与语音状态。 */
  emit: (payload: SttLevelPayload) => void
) => {
  let bufferedSeconds = 0;
  return {
    /** 中文：仅观察实际采集到的音频；不修改音频或识别请求。 */
    accept: (chunk: AudioChunk) => {
      bufferedSeconds += getAudioChunkDurationSec(chunk);
      const level = normalizeAudioChunkLevel(chunk);
      emit({
        level,
        speechActive: isAudioChunkSpeechActive(level),
        bufferedSeconds,
        captureActivity: true,
      });
    },
    /** 中文：会话结束时清除活动状态，避免下一轮沿用旧电平。 */
    reset: () => {
      bufferedSeconds = 0;
      emit({ level: 0, speechActive: false, bufferedSeconds });
    },
  };
};
