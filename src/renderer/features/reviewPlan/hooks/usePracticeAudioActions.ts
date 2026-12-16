// 将复习卡音频 UI 动作桥接到既有播放、文件转写和 Replay 服务。
import * as React from 'react';
import type { BoundAudioTranscriptionState } from 'renderer/application/domain/replay/audioBindings';
import { applyPracticeSegmentTranscription } from 'renderer/application/domain/reviewPlan/practiceTranscription';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import {
  createRuntimeInterviewFacade,
  getSelectedSttRouteSnapshot,
} from 'renderer/application/runtime/factories/runtimeHelpers';
import {
  deleteReplayAudioBindingFile,
  pauseReplayAudioBinding,
  playReplayAudioBinding,
  subscribeReplayAudioPlayback,
} from 'renderer/facade/preload/audioPlaybackFacade';
import { deleteGeneratedQuestionSpeechAsset } from 'renderer/facade/preload/cardQuestionSpeechStorage';
import type { CardAudioBindingPlaybackState } from 'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary';
import type {
  PracticeAttempt,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import { STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT } from 'shared/stt/capabilityRoute';
import type { PracticeAudioAction } from '../model/reviewPlanDisplayModels';

const IDLE_TRANSCRIPTION_STATE: BoundAudioTranscriptionState = {
  status: 'idle',
  completedSegments: 0,
  totalSegments: 0,
};

/** 复习音频动作 Hook 参数。 */
export interface UsePracticeAudioActionsInput {
  /** 当前原子复习卡；原卡音频动作需要来源面试标识。 */
  card?: ReviewPracticeCard;
  /** 当前卡片的只读历史 Attempt。 */
  attempts: PracticeAttempt[];
  /** 当前唯一可写的 Attempt。 */
  currentAttempt?: PracticeAttempt;
  /** 通过复习计划 Facade 持久化 Attempt。 */
  saveAttempt: (value: PracticeAttempt) => Promise<PracticeAttempt>;
  /** 当前 Attempt 保存后同步页面真相源。 */
  onAttemptUpdated: (value: PracticeAttempt) => void;
  /** 原卡音频变化后重新读取卡片。 */
  onCardUpdated?: () => void | Promise<void>;
}

/** 复习音频动作 Hook 返回值。 */
export interface UsePracticeAudioActionsResult {
  /** 执行一条带明确所有者的音频动作。 */
  handleAction: (action: PracticeAudioAction) => Promise<void>;
  /** 供生产音频组件显示的播放状态。 */
  playbackStateBySegmentId: Record<string, CardAudioBindingPlaybackState>;
  /** 供生产音频组件显示的文件转写状态。 */
  transcriptionState: BoundAudioTranscriptionState;
}

/** 为专注复习接通已有音频能力，并保护历史 Attempt 不被修改。 */
export const usePracticeAudioActions = (
  input: UsePracticeAudioActionsInput
): UsePracticeAudioActionsResult => {
  const replayService = React.useMemo(
    () => getInterviewReplayRuntime().service,
    []
  );
  const interviewFacade = React.useMemo(
    () => createRuntimeInterviewFacade(),
    []
  );
  const activeFileSessionRef = React.useRef<{ cancel: () => void } | undefined>(
    undefined
  );
  const [transcriptionState, setTranscriptionState] =
    React.useState<BoundAudioTranscriptionState>(IDLE_TRANSCRIPTION_STATE);
  const [playbackStateBySegmentId, setPlaybackStateBySegmentId] =
    React.useState<Record<string, CardAudioBindingPlaybackState>>({});

  React.useEffect(
    () =>
      subscribeReplayAudioPlayback(snapshot => {
        if (!snapshot.segmentId) {
          setPlaybackStateBySegmentId({});
          return;
        }
        setPlaybackStateBySegmentId({
          [snapshot.segmentId]: {
            status: snapshot.status,
            progress: snapshot.progress,
          },
        });
      }),
    []
  );

  const persistAttempt = React.useCallback(
    async (attempt: PracticeAttempt) => {
      const saved = await input.saveAttempt(attempt);
      input.onAttemptUpdated(saved);
    },
    [input]
  );

  const transcribeAttemptSegment = React.useCallback(
    async (
      /** 当前唯一可写的 Attempt。 */ attempt: PracticeAttempt,
      /** 需要转写的音频片段标识。 */ segmentId: string,
      /** 是否忽略既有转写结果。 */ force: boolean
    ) => {
      const binding = attempt.audioBindings.find(
        item => item.segmentId === segmentId
      );
      if (!binding) return;
      if (!force && binding.transcriptionText) {
        await persistAttempt(
          applyPracticeSegmentTranscription(attempt, {
            segmentId,
            text: binding.transcriptionText,
            appliedAt: Date.now(),
          })
        );
        return;
      }
      const selectedRoute = getSelectedSttRouteSnapshot(
        STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT
      );
      if (!selectedRoute) {
        setTranscriptionState({
          status: 'error',
          operation: force ? 'retranscribe' : 'transcribe',
          cardId: attempt.cardId,
          slot: 'candidateAnswerSource',
          segmentId,
          completedSegments: 0,
          totalSegments: 1,
          errorCode: 'provider_not_configured',
        });
        return;
      }
      setTranscriptionState({
        status: 'transcribing',
        operation: force ? 'retranscribe' : 'transcribe',
        cardId: attempt.cardId,
        slot: 'candidateAnswerSource',
        segmentId,
        completedSegments: 0,
        totalSegments: 1,
      });
      const session = interviewFacade.sttFacade.transcribeBoundAudio({
        requestId: `practice-audio:${attempt.id}:${segmentId}:${Date.now()}`,
        storageRef: binding.storageRef,
        route: selectedRoute,
      });
      activeFileSessionRef.current = session;
      try {
        const result = await session.result;
        await persistAttempt(
          applyPracticeSegmentTranscription(attempt, {
            segmentId,
            text: result.text,
            appliedAt: Date.now(),
          })
        );
        setTranscriptionState(IDLE_TRANSCRIPTION_STATE);
      } catch {
        setTranscriptionState({
          status: 'error',
          operation: force ? 'retranscribe' : 'transcribe',
          cardId: attempt.cardId,
          slot: 'candidateAnswerSource',
          segmentId,
          completedSegments: 0,
          totalSegments: 1,
          errorCode: 'practice_audio_transcription_failed',
        });
      } finally {
        activeFileSessionRef.current = undefined;
      }
    },
    [interviewFacade.sttFacade, persistAttempt]
  );

  const handleCardAction = React.useCallback(
    async (action: PracticeAudioAction) => {
      const sessionId = input.card?.sourceSessionId;
      if (!sessionId) return;
      const owner = action.owner;
      if (owner.kind !== 'card') return;
      switch (action.type) {
        case 'TRANSCRIBE_BOUND_AUDIO_SEGMENT':
          await replayService.transcribeBoundAudioSegment({
            sessionId,
            cardId: owner.cardId,
            slot: action.slot,
            segmentId: action.segmentId,
          });
          break;
        case 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT':
          await replayService.retranscribeBoundAudioSegment({
            sessionId,
            cardId: owner.cardId,
            slot: action.slot,
            segmentId: action.segmentId,
          });
          break;
        case 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT':
          await replayService.transcribePendingBoundAudioInSlot({
            sessionId,
            cardId: owner.cardId,
            slot: action.slot,
          });
          break;
        case 'CANCEL_BOUND_AUDIO_TRANSCRIPTION':
          replayService.cancelBoundAudioTranscription();
          break;
        case 'DELETE_AUDIO_BINDING':
          if (action.segment.captureConfig.source === 'generated_tts')
            await deleteGeneratedQuestionSpeechAsset(
              owner.cardId,
              action.segment.segmentId
            );
          await replayService.deleteAudioBindingSegment({
            sessionId,
            cardId: owner.cardId,
            slot: action.slot,
            segmentId: action.segment.segmentId,
          });
          await deleteReplayAudioBindingFile(action.segment);
          break;
        default:
          return;
      }
      await input.onCardUpdated?.();
    },
    [input, replayService]
  );

  const handleAction = React.useCallback(
    async (action: PracticeAudioAction) => {
      if (action.type === 'PLAY_AUDIO_BINDING') {
        await playReplayAudioBinding(action.segment);
        return;
      }
      if (action.type === 'PAUSE_AUDIO_BINDING') {
        pauseReplayAudioBinding(action.segment.segmentId);
        return;
      }
      if (action.owner.kind === 'card') {
        await handleCardAction(action);
        return;
      }
      const owner = action.owner;
      const attempt =
        owner.attemptId === input.currentAttempt?.id
          ? input.currentAttempt
          : input.attempts.find(item => item.id === owner.attemptId);
      if (!attempt || attempt.id !== input.currentAttempt?.id) return;

      switch (action.type) {
        case 'TRANSCRIBE_BOUND_AUDIO_SEGMENT':
          await transcribeAttemptSegment(attempt, action.segmentId, false);
          return;
        case 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT':
          await transcribeAttemptSegment(attempt, action.segmentId, true);
          return;
        case 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT':
          for (const binding of attempt.audioBindings) {
            if (!binding.transcriptionText) {
              await transcribeAttemptSegment(attempt, binding.segmentId, false);
            }
          }
          return;
        case 'CANCEL_BOUND_AUDIO_TRANSCRIPTION':
          activeFileSessionRef.current?.cancel();
          activeFileSessionRef.current = undefined;
          setTranscriptionState(IDLE_TRANSCRIPTION_STATE);
          return;
        case 'DELETE_AUDIO_BINDING': {
          await deleteReplayAudioBindingFile(action.segment);
          await persistAttempt({
            ...attempt,
            audioBindings: attempt.audioBindings.filter(
              item => item.segmentId !== action.segment.segmentId
            ),
          });
          return;
        }
        default:
          return;
      }
    },
    [
      handleCardAction,
      input.attempts,
      input.currentAttempt,
      persistAttempt,
      transcribeAttemptSegment,
    ]
  );

  return {
    handleAction,
    playbackStateBySegmentId,
    transcriptionState,
  };
};
