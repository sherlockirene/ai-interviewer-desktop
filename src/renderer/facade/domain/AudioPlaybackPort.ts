// 通用音频字节播放 IO，不携带题目、Provider 或计费状态。
import type { SpeechAudio } from 'shared/tts/types';

/** 播放器只报告媒体终态；业务取消通过 stop 静默释放。 */
export type AudioPlaybackEvent = 'ended' | 'error';

/** 每个实例拥有一段活动音频及对象 URL，play 只等待开始播放。 */
export interface AudioPlaybackPort {
  play(
    audio: SpeechAudio,
    onEvent: (event: AudioPlaybackEvent) => void
  ): Promise<void>;
  stop(): void;
}
