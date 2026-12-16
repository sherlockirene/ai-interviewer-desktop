// 专注复习复用生产音频 UI 时发出的 Attempt 归属动作。
import type {
  AudioBindingSegment,
  AudioBindingSlot,
} from 'renderer/application/domain/replay/audioBindings';

/** 复习音频动作的真实业务归属。 */
export type PracticeAudioActionOwner =
  | {
      /** 问题音频仍属于原子卡片。 */
      kind: 'card';
      /** 需要读写音频绑定的原子卡片标识。 */
      cardId: string;
    }
  | {
      /** 回答音频属于 Attempt，不能写回原面试卡的 metadata。 */
      kind: 'practice-attempt';
      /** 当前原子卡片标识，用于核对内容版本与归属。 */
      cardId: string;
      /** 当前练习标识，删除和转写结果必须写回这里。 */
      attemptId: string;
    };

/** 专注复习音频证据支持的完整用户动作。 */
export type PracticeAudioAction =
  | {
      /** 播放选中的音频证据。 */
      type: 'PLAY_AUDIO_BINDING';
      /** 当前音频的 Attempt 归属。 */
      owner: PracticeAudioActionOwner;
      /** 只携带持久化音频引用，不携带原始音频。 */
      segment: AudioBindingSegment;
    }
  | {
      /** 暂停选中的音频证据。 */
      type: 'PAUSE_AUDIO_BINDING';
      /** 当前音频的 Attempt 归属。 */
      owner: PracticeAudioActionOwner;
      /** 需要暂停的音频片段。 */
      segment: AudioBindingSegment;
    }
  | {
      /** 删除 Attempt 下的指定音频证据。 */
      type: 'DELETE_AUDIO_BINDING';
      /** 当前音频的 Attempt 归属。 */
      owner: PracticeAudioActionOwner;
      /** 音频所属的问题或回答槽位。 */
      slot: AudioBindingSlot;
      /** 需要删除的音频片段。 */
      segment: AudioBindingSegment;
    }
  | {
      /** 转写或重新转写 Attempt 下的指定片段。 */
      type:
        | 'TRANSCRIBE_BOUND_AUDIO_SEGMENT'
        | 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT';
      /** 当前音频的 Attempt 归属。 */
      owner: PracticeAudioActionOwner;
      /** 音频所属的问题或回答槽位。 */
      slot: AudioBindingSlot;
      /** 需要处理的音频片段标识。 */
      segmentId: string;
    }
  | {
      /** 串行转写 Attempt 指定槽位内尚未完成的音频。 */
      type: 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT';
      /** 当前音频的 Attempt 归属。 */
      owner: PracticeAudioActionOwner;
      /** 需要批量处理的音频槽位。 */
      slot: AudioBindingSlot;
    }
  | {
      /** 取消当前复习音频转写任务。 */
      type: 'CANCEL_BOUND_AUDIO_TRANSCRIPTION';
      /** 当前音频的 Attempt 归属。 */
      owner: PracticeAudioActionOwner;
    };
