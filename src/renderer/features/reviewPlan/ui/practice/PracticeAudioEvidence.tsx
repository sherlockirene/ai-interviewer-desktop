// 将生产音频证据组件适配到原卡或 PracticeAttempt 的真实归属。
import type {
  AudioBindingSlot,
  BoundAudioTranscriptionState,
  CardAudioBindings,
} from 'renderer/application/domain/replay/audioBindings';
import {
  type CardAudioBindingPlaybackState,
  CardAudioBindingsSummary,
} from 'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary';
import type {
  PracticeAudioAction,
  PracticeAudioActionOwner,
} from '../../model/reviewPlanDisplayModels';

/** 复习音频证据适配参数。 */
export interface PracticeAudioEvidenceProps {
  /** 原卡问题或当前 Attempt 的生产音频绑定。 */
  bindings: CardAudioBindings;
  /** 当前挂载点所属的问题或回答槽位。 */
  slot: AudioBindingSlot;
  /** 音频操作必须写回的卡片或 Attempt。 */
  owner: PracticeAudioActionOwner;
  /** 适合问题区域的紧凑展示密度。 */
  compact?: boolean;
  /** 问题音频是否默认折叠。 */
  collapsedByDefault?: boolean;
  /** 每段音频的生产播放状态。 */
  playbackStateBySegmentId?: Record<string, CardAudioBindingPlaybackState>;
  /** 实时 STT 生命周期；运行时文件转写保持禁用。 */
  sttStatus?: 'idle' | 'starting' | 'listening' | 'stopping';
  /** 当前复习音频转写任务状态。 */
  transcriptionState?: BoundAudioTranscriptionState;
  /** 把生产音频操作转交给 Practice 应用层。 */
  onAudioAction: (action: PracticeAudioAction) => void;
}

/** 复用完整生产音频 UI，并保留 PracticeAttempt 的业务归属。 */
export const PracticeAudioEvidence = ({
  bindings,
  slot,
  owner,
  compact = false,
  collapsedByDefault = false,
  playbackStateBySegmentId,
  sttStatus = 'idle',
  transcriptionState,
  onAudioAction,
}: PracticeAudioEvidenceProps) => (
  <CardAudioBindingsSummary
    bindings={bindings}
    collapsedByDefault={collapsedByDefault}
    compact={compact}
    onCancelTranscription={() =>
      onAudioAction({ type: 'CANCEL_BOUND_AUDIO_TRANSCRIPTION', owner })
    }
    onDeleteAudioBinding={(targetSlot, segment) =>
      onAudioAction({
        type: 'DELETE_AUDIO_BINDING',
        owner,
        segment,
        slot: targetSlot,
      })
    }
    onPauseAudioBinding={segment =>
      onAudioAction({ type: 'PAUSE_AUDIO_BINDING', owner, segment })
    }
    onPlayAudioBinding={segment =>
      onAudioAction({ type: 'PLAY_AUDIO_BINDING', owner, segment })
    }
    onRetranscribeAudioBinding={(targetSlot, segment) =>
      onAudioAction({
        type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner,
        segmentId: segment.segmentId,
        slot: targetSlot,
      })
    }
    onTranscribeAudioBinding={(targetSlot, segment) =>
      onAudioAction({
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner,
        segmentId: segment.segmentId,
        slot: targetSlot,
      })
    }
    onTranscribePendingAudioBindings={targetSlot =>
      onAudioAction({
        type: 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT',
        owner,
        slot: targetSlot,
      })
    }
    playbackStateBySegmentId={playbackStateBySegmentId}
    slot={slot}
    sttStatus={sttStatus}
    transcriptionState={transcriptionState}
  />
);
