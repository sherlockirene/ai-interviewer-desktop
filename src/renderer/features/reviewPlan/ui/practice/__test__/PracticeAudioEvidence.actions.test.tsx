// Practice 音频适配器必须完整保留生产组件的操作能力和 Attempt 归属。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AudioBindingSegment,
  AudioBindingSlot,
} from 'renderer/application/domain/replay/audioBindings';
import { PracticeAudioEvidence } from '../PracticeAudioEvidence';

const segment: AudioBindingSegment = {
  audioParty: 'local',
  boundAt: 2,
  captureConfig: {},
  capturedAt: 1,
  durationSec: 12,
  effectiveSpeechSec: 10,
  segmentId: 'attempt-audio-1',
  semanticRole: 'candidate_answer_source',
  storageRef: 'practice-audio://attempt-audio-1',
};

interface ProductionAudioCallbacks {
  /** 播放生产音频片段。 */
  onPlayAudioBinding?: (target: AudioBindingSegment) => void;
  /** 暂停生产音频片段。 */
  onPauseAudioBinding?: (target: AudioBindingSegment) => void;
  /** 删除指定槽位的生产音频片段。 */
  onDeleteAudioBinding?: (
    slot: AudioBindingSlot,
    target: AudioBindingSegment
  ) => void;
  /** 首次转写指定片段。 */
  onTranscribeAudioBinding?: (
    slot: AudioBindingSlot,
    target: AudioBindingSegment
  ) => void;
  /** 重新转写指定片段。 */
  onRetranscribeAudioBinding?: (
    slot: AudioBindingSlot,
    target: AudioBindingSegment
  ) => void;
  /** 批量转写指定槽位。 */
  onTranscribePendingAudioBindings?: (slot: AudioBindingSlot) => void;
}

vi.mock(
  'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary',
  () => ({
    CardAudioBindingsSummary: (props: ProductionAudioCallbacks) => (
      <div>
        <button
          data-audio-action="play"
          onClick={() => props.onPlayAudioBinding?.(segment)}
          type="button"
        />
        <button
          data-audio-action="pause"
          onClick={() => props.onPauseAudioBinding?.(segment)}
          type="button"
        />
        <button
          data-audio-action="delete"
          onClick={() =>
            props.onDeleteAudioBinding?.('candidateAnswerSource', segment)
          }
          type="button"
        />
        <button
          data-audio-action="transcribe"
          onClick={() =>
            props.onTranscribeAudioBinding?.('candidateAnswerSource', segment)
          }
          type="button"
        />
        <button
          data-audio-action="retranscribe"
          onClick={() =>
            props.onRetranscribeAudioBinding?.(
              'candidateAnswerSource',
              segment
            )
          }
          type="button"
        />
        <button
          data-audio-action="batch"
          onClick={() =>
            props.onTranscribePendingAudioBindings?.('candidateAnswerSource')
          }
          type="button"
        />
      </div>
    ),
  })
);

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PracticeAudioEvidence actions', () => {
  it('把播放、暂停和删除映射到同一 Attempt', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const onAudioAction = vi.fn();
    act(() =>
      root.render(
        <PracticeAudioEvidence
          bindings={{
            candidateAnswerSource: [segment],
            questionSource: [],
          }}
          onAudioAction={onAudioAction}
          owner={{
            attemptId: 'attempt-current',
            cardId: 'card-1',
            kind: 'practice-attempt',
          }}
          slot="candidateAnswerSource"
        />
      )
    );

    for (const action of ['play', 'pause', 'delete']) {
      act(() =>
        container
          .querySelector<HTMLButtonElement>(`[data-audio-action="${action}"]`)
          ?.click()
      );
    }

    expect(onAudioAction).toHaveBeenNthCalledWith(1, {
      owner: {
        attemptId: 'attempt-current',
        cardId: 'card-1',
        kind: 'practice-attempt',
      },
      segment,
      type: 'PLAY_AUDIO_BINDING',
    });
    expect(onAudioAction).toHaveBeenNthCalledWith(2, {
      owner: {
        attemptId: 'attempt-current',
        cardId: 'card-1',
        kind: 'practice-attempt',
      },
      segment,
      type: 'PAUSE_AUDIO_BINDING',
    });
    expect(onAudioAction).toHaveBeenNthCalledWith(3, {
      owner: {
        attemptId: 'attempt-current',
        cardId: 'card-1',
        kind: 'practice-attempt',
      },
      segment,
      slot: 'candidateAnswerSource',
      type: 'DELETE_AUDIO_BINDING',
    });
  });

  it('把首次、重新和批量转写映射到同一 Attempt', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const onAudioAction = vi.fn();
    act(() =>
      root.render(
        <PracticeAudioEvidence
          bindings={{
            candidateAnswerSource: [segment],
            questionSource: [],
          }}
          onAudioAction={onAudioAction}
          owner={{
            attemptId: 'attempt-current',
            cardId: 'card-1',
            kind: 'practice-attempt',
          }}
          slot="candidateAnswerSource"
        />
      )
    );

    for (const action of ['transcribe', 'retranscribe', 'batch']) {
      act(() =>
        container
          .querySelector<HTMLButtonElement>(`[data-audio-action="${action}"]`)
          ?.click()
      );
    }

    expect(onAudioAction).toHaveBeenNthCalledWith(1, {
      owner: {
        attemptId: 'attempt-current',
        cardId: 'card-1',
        kind: 'practice-attempt',
      },
      segmentId: segment.segmentId,
      slot: 'candidateAnswerSource',
      type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
    });
    expect(onAudioAction).toHaveBeenNthCalledWith(2, {
      owner: {
        attemptId: 'attempt-current',
        cardId: 'card-1',
        kind: 'practice-attempt',
      },
      segmentId: segment.segmentId,
      slot: 'candidateAnswerSource',
      type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT',
    });
    expect(onAudioAction).toHaveBeenNthCalledWith(3, {
      owner: {
        attemptId: 'attempt-current',
        cardId: 'card-1',
        kind: 'practice-attempt',
      },
      slot: 'candidateAnswerSource',
      type: 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT',
    });
  });
});
