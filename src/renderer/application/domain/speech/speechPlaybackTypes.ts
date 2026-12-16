// 共享朗读目标和状态；不包含考试 Attempt、答案或评分字段。
import type { SpeechIntent } from 'shared/tts/types';

/** 场景入口只传入已确认的当前题干，身份用于导航隔离。 */
export interface SpeechPlaybackTarget {
  scopeKey: string;
  questionKey: string;
  intent: SpeechIntent;
}

/** 只反映朗读自身状态，媒体终态不代表业务题目终态。 */
export interface SpeechPlaybackSnapshot {
  readonly questionKey: string | null;
  readonly status: 'idle' | 'synthesizing' | 'playing' | 'stopped' | 'error';
  readonly errorPhase?: 'synthesis' | 'playback';
  readonly error?: unknown;
}
