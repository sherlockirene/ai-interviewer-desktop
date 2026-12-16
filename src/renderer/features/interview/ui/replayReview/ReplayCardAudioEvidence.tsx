// ReplayCardAudioEvidence places one semantic audio slot inside its owning card.

import type {
  AudioBindingSlot,
  BoundAudioTranscriptionState,
  CardAudioBindings,
} from 'renderer/application/domain/replay/audioBindings';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';

import {
  type CardAudioBindingPlaybackState,
  CardAudioBindingsSummary,
} from './CardAudioBindingsSummary';

export interface ReplayCardAudioEvidenceProps {
  /** 当前复盘卡片 ID；删除音频证据时必须写回同一张卡。 */
  cardId: string;
  /** 当前卡片全部音频绑定；组件只渲染指定槽位。 */
  bindings?: CardAudioBindings;
  /** 此挂载点所属的音频业务槽位。 */
  slot: AudioBindingSlot;
  /** 是否使用适合问题文本上方的紧凑密度。 */
  compact?: boolean;
  /** 是否默认折叠明细。 */
  collapsedByDefault?: boolean;
  /** 按音频片段 ID 索引的播放状态。 */
  playbackStateBySegmentId?: Record<string, CardAudioBindingPlaybackState>;
  /** 实时 STT 生命周期；非 idle 时禁用文件转写。 */
  sttStatus?: 'idle' | 'starting' | 'listening' | 'stopping';
  /** 全局绑定音频转写任务；用于跨卡片、跨槽位禁止重入。 */
  transcriptionState?: BoundAudioTranscriptionState;
  /** 复盘动作入口；由上层负责执行播放、暂停与删除。 */
  onOverlayAction: (action: InterviewUserAction) => void;
}

export const ReplayCardAudioEvidence = ({
  cardId,
  bindings,
  slot,
  compact = false,
  collapsedByDefault = true,
  playbackStateBySegmentId,
  sttStatus = 'idle',
  transcriptionState,
  onOverlayAction,
}: ReplayCardAudioEvidenceProps) => (
  <CardAudioBindingsSummary
    bindings={bindings}
    slot={slot}
    compact={compact}
    collapsedByDefault={collapsedByDefault}
    playbackStateBySegmentId={playbackStateBySegmentId}
    sttStatus={sttStatus}
    transcriptionState={transcriptionState}
    onPlayAudioBinding={segment =>
      onOverlayAction({ type: 'PLAY_AUDIO_BINDING', segment })
    }
    onPauseAudioBinding={segment =>
      onOverlayAction({ type: 'PAUSE_AUDIO_BINDING', segment })
    }
    onDeleteAudioBinding={(targetSlot, segment) =>
      onOverlayAction({
        type: 'DELETE_AUDIO_BINDING',
        cardId,
        slot: targetSlot,
        segment,
      })
    }
    onTranscribeAudioBinding={(targetSlot, segment) =>
      onOverlayAction({
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        cardId,
        slot: targetSlot,
        segmentId: segment.segmentId,
      })
    }
    onRetranscribeAudioBinding={(targetSlot, segment) =>
      onOverlayAction({
        type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT',
        cardId,
        slot: targetSlot,
        segmentId: segment.segmentId,
      })
    }
    onTranscribePendingAudioBindings={targetSlot =>
      onOverlayAction({
        type: 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT',
        cardId,
        slot: targetSlot,
      })
    }
    onCancelTranscription={() =>
      onOverlayAction({ type: 'CANCEL_BOUND_AUDIO_TRANSCRIPTION' })
    }
  />
);
