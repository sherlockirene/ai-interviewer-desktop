import type { AiQuestionInput } from 'lib/ai/types';
import type { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import type { ReplayAudioSegment } from 'renderer/application/domain/replay/audioBindings';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
// replayOverlayActions handles replay-screen user actions.
import type {
  InterviewProductStatus,
  InterviewUserAction,
  PendingQuestion,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';

import { buildRemoteCaptureDraft } from 'renderer/application/domain/interviewMode/captureDraftInput';
import { resolveSafeInterviewMode } from 'renderer/application/domain/interviewMode/interviewModeRouting';
import { STT_COMMIT_WINDOW_FAILED_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { getWindowLogger } from 'renderer/application/runtime/factories/runtimeHelpers';
import { ensureReplaySessionId } from '../replayOverlayUtils';
import {
  executeReplayAcceptPendingQuestion,
  executeReplayCancelAnswer,
  executeReplayCreateCard,
  executeReplaySubmitCaptureDraft,
  executeReplayUpdateCard,
} from './actionExecutors';
import {
  type ReplayOverlaySttCoordinator,
  executeReplayAiRequest,
} from './replayOverlayAiRequest';
import { dispatchReplayOverlaySimpleAction } from './replayOverlayDispatcher';
import {
  acquireSentenceBoundary,
  discardRetainedReplayAudio,
  finalizeReplayAudioEvidence,
  getRetainedReplayAudio,
  releaseRetainedReplayAudio,
  retainReplayAudio,
} from './replayOverlayLocalAudio';
import { resolveReplayOverlayActionKind } from './replayOverlayParser';
import { commitReplaySttWindow } from './replayOverlaySttWindowCommit';
import { cancelReplayPendingAi } from './replayPendingAiCancellation';

export type ReplayOverlayActionContext = {
  action: InterviewUserAction;
  viewState: InterviewReplayViewState;
  activeCardId: string | null;
  setActiveCardId: (value: string | null) => void;
  setPendingQuestion: (value: PendingQuestion | undefined) => void;
  setCaptureDraft?: (value: CaptureDraft | undefined) => void;
  clearSttAppendContext: () => void;
  resetTaskStateForCard: (cardId: string) => void;
  setErrorStatus: (value: InterviewProductStatus | null) => void;
  setErrorStatusForCard: (
    cardId: string,
    value: InterviewProductStatus | null
  ) => void;
  replayService: InterviewReplayService;
  pendingQuestion: PendingQuestion | undefined;
  captureDraft?: CaptureDraft;
  interviewMode?: InterviewMode;
  activeTaskController?: AiTaskRequestController | null;
  getTaskControllerForCard?: (cardId: string) => AiTaskRequestController;
  interviewAnswerApplicationService: InterviewAnswerApplicationService;
  /** 中文：读取当前活动 STT 会话的固定模式。 */
  getSttSessionMode?: () => string;
  /** 中文：读取当前活动 STT 生命周期身份。 */
  getSttSessionIdentity?: () => string | null;
  sttController?: {
    getState: () => { status: string; windowBufferedSec?: number };
    setCommitInFlight?: (value: boolean) => boolean;
    setCommitFailed?: (value: boolean) => boolean;
    markWindowCommitCompleted?: (timestamp?: number) => boolean;
  };
  sttCoordinator?: ReplayOverlaySttCoordinator;
  billingSessionId?: () => string | null;
  incrementAttemptOrPending?: (sessionId: string) => void;
  incrementSuccessOrPending?: (sessionId: string, durationSec: number) => void;
  flushPendingBilling?: (sessionId: string) => void;
  onResetTranscript?: () => void;
  playAudioBinding?: (segment: ReplayAudioSegment) => Promise<void>;
  pauseAudioBinding?: (segment: ReplayAudioSegment) => void;
  deleteAudioBindingFile?: (segment: ReplayAudioSegment) => Promise<void>;
  /** 删除与问题证据关联的 AI 朗读资产。 */
  deleteGeneratedSpeech?: (cardId: string, assetId: string) => Promise<void>;
  confirmAudioBindingDelete?: (segment: ReplayAudioSegment) => boolean;
};

export const handleReplayOverlayAction = async ({
  action,
  viewState,
  activeCardId,
  setActiveCardId,
  setPendingQuestion,
  setCaptureDraft,
  clearSttAppendContext,
  resetTaskStateForCard,
  setErrorStatus,
  setErrorStatusForCard,
  replayService,
  pendingQuestion,
  captureDraft,
  interviewMode,
  activeTaskController,
  getTaskControllerForCard,
  interviewAnswerApplicationService,
  getSttSessionMode,
  getSttSessionIdentity,
  sttController,
  sttCoordinator,
  billingSessionId,
  incrementAttemptOrPending,
  incrementSuccessOrPending,
  flushPendingBilling,
  onResetTranscript,
  playAudioBinding,
  pauseAudioBinding,
  deleteAudioBindingFile,
  deleteGeneratedSpeech,
  confirmAudioBindingDelete,
  // biome-ignore lint/suspicious/noConfusingVoidType: successful actions intentionally resolve without a value.
}: ReplayOverlayActionContext): Promise<void | false> => {
  const buildAiInputFromImageRefs = (
    question: string,
    imageRefs: string[]
  ): AiQuestionInput | undefined => {
    if (!imageRefs.length) {
      return undefined;
    }
    return {
      question,
      inputEvidence: imageRefs.map(imageRef => ({
        kind: 'image' as const,
        mime: 'image/png' as const,
        source: 'upload' as const,
        imageRef,
      })),
    };
  };

  const resolveReplayAiInput = (
    question: string,
    cardId: string | undefined,
    aiInput: AiQuestionInput | undefined
  ): AiQuestionInput | undefined => {
    if (aiInput) {
      return aiInput;
    }
    const targetCard = cardId
      ? viewState.cards.find(card => card.cardId === cardId)
      : undefined;
    const refs =
      targetCard?.inputImages?.filter(imageRef => imageRef.trim().length > 0) ??
      [];
    return buildAiInputFromImageRefs(question, refs);
  };

  const logger = getWindowLogger();
  const sessionId = viewState.selectedSessionId;
  const actionKind = resolveReplayOverlayActionKind(action);

  const handledByDispatcher = dispatchReplayOverlaySimpleAction({
    action,
    viewState,
    activeCardId,
    pendingQuestion,
    setActiveCardId,
    setPendingQuestion,
    setCaptureDraft,
    clearSttAppendContext,
    resetTaskStateForCard,
    setErrorStatus,
    setErrorStatusForCard,
  });
  if (handledByDispatcher) {
    return;
  }
  switch (action.type) {
    case 'UPDATE_CARD': {
      if (!sessionId) {
        return;
      }
      await executeReplayUpdateCard({
        replayService,
        sessionId,
        cardId: action.cardId,
        questionText: action.questionText,
        answerText: action.answerText,
      });
      return;
    }
    case 'CREATE_CARD': {
      const resolvedSessionId = await ensureReplaySessionId({
        sessionId,
        replayService,
      });
      if (!resolvedSessionId) {
        return;
      }
      await executeReplayCreateCard({
        replayService,
        sessionId: resolvedSessionId,
        questionText: action.questionText,
        setActiveCardId,
      });
      return;
    }
    case 'DELETE_CARD': {
      if (!sessionId) {
        return;
      }
      cancelReplayPendingAi(sessionId, action.cardId);
      const deleted = await replayService.deleteCard(sessionId, action.cardId);
      if (deleted && activeCardId === action.cardId) {
        const currentIndex = viewState.cards.findIndex(
          card => card.cardId === action.cardId
        );
        const nextCard =
          viewState.cards[currentIndex + 1] ??
          viewState.cards[currentIndex - 1] ??
          null;
        setActiveCardId(nextCard?.cardId ?? null);
        resetTaskStateForCard(action.cardId);
        setErrorStatusForCard(action.cardId, null);
      }
      return;
    }
    case 'UPDATE_CANDIDATE_ANSWER': {
      if (!sessionId) {
        return;
      }
      await replayService.updateCandidateAnswer(
        sessionId,
        action.cardId,
        action.text
      );
      return;
    }
    case 'GENERATE_CARD_REVIEW': {
      if (!sessionId) {
        return;
      }
      if (resolveSafeInterviewMode(interviewMode) === 'interviewer') {
        await replayService.generateInterviewerAssessment(
          sessionId,
          action.cardId
        );
        return;
      }
      await replayService.generateCardReview(
        sessionId,
        action.cardId,
        action.force ? { force: true } : undefined
      );
      return;
    }
    case 'CANCEL_CARD_REVIEW': {
      const mode = resolveSafeInterviewMode(interviewMode);
      if (sessionId) {
        replayService.cancelCardReviewGeneration(
          action.cardId,
          mode,
          sessionId
        );
      } else {
        replayService.cancelCardReviewGeneration(action.cardId, mode);
      }
      return;
    }
    case 'GENERATE_SESSION_REVIEW': {
      if (!sessionId) {
        return;
      }
      if (resolveSafeInterviewMode(interviewMode) === 'interviewer') {
        await replayService.generateInterviewerSessionReview(sessionId);
        return;
      }
      await replayService.generateSessionReview(sessionId);
      return;
    }
    case 'CANCEL_REVIEW_GENERATION': {
      const mode = resolveSafeInterviewMode(interviewMode);
      if (sessionId) {
        replayService.cancelReviewGeneration(sessionId, mode);
      } else {
        replayService.cancelReviewGeneration(undefined, mode);
      }
      return;
    }
    case 'CONFIRM_NEXT_QUESTION_DRAFT': {
      if (!sessionId) {
        return;
      }
      const created = await replayService.confirmNextQuestionDraft(
        sessionId,
        activeCardId
      );
      if (created) {
        setActiveCardId(created.cardId);
      }
      return;
    }
    case 'REGENERATE_NEXT_QUESTION_DRAFT': {
      if (!sessionId || !activeCardId) {
        return;
      }
      await replayService.regenerateNextQuestionDraft(
        sessionId,
        activeCardId,
        action.nextQuestionIntent,
        ...(action.difficulty ? ([action.difficulty] as const) : [])
      );
      return;
    }
    case 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION': {
      if (!activeCardId) {
        return;
      }
      if (sessionId) {
        replayService.cancelNextQuestionDraftGeneration(
          activeCardId,
          sessionId
        );
      } else {
        replayService.cancelNextQuestionDraftGeneration(activeCardId);
      }
      return;
    }
    case 'SUBMIT_CAPTURE_DRAFT': {
      if (!sessionId || !setCaptureDraft) {
        return;
      }
      const mode = resolveSafeInterviewMode(interviewMode);
      if (mode === 'interviewer' && !activeCardId) {
        return;
      }
      const needsBoundary =
        getSttSessionMode?.() === 'sentence_window_commit' &&
        sttController?.getState().status === 'listening';
      const releaseBoundary = needsBoundary
        ? await acquireSentenceBoundary(sttCoordinator)
        : () => undefined;
      try {
        const evidenceKey = JSON.stringify([
          sessionId,
          mode,
          activeCardId,
          getSttSessionIdentity?.() ?? null,
        ]);
        const retainedAudio = getRetainedReplayAudio(
          sttCoordinator,
          evidenceKey
        );
        const audioSegments =
          retainedAudio ??
          (await finalizeReplayAudioEvidence({
            coordinator: sttCoordinator,
            logger,
          }));
        const committedStt = await commitReplaySttWindow({
          getSttSessionMode,
          sttController,
          sttCoordinator,
          sessionId,
          incrementAttemptOrPending,
          incrementSuccessOrPending,
          onResetTranscript,
          onFailure: () =>
            getNotificationRuntime().center.notify(
              STT_COMMIT_WINDOW_FAILED_NOTIFICATION
            ),
        });
        if (committedStt.failed) {
          retainReplayAudio(sttCoordinator, evidenceKey, audioSegments);
          setErrorStatus('retryable_error');
          return false;
        }
        releaseRetainedReplayAudio(sttCoordinator, evidenceKey);
        const submittedDraft =
          mode === 'interviewer'
            ? buildRemoteCaptureDraft({
                mode: 'interviewer',
                source: action.draft?.source ?? captureDraft?.source ?? 'stt',
                text: [
                  action.draft?.text ?? captureDraft?.text,
                  committedStt.text,
                ]
                  .filter((text): text is string => Boolean(text?.trim()))
                  .join('\n'),
              })
            : (action.draft ?? captureDraft);
        const result = await executeReplaySubmitCaptureDraft({
          mode,
          replayService,
          sessionId,
          activeCardId,
          draft: submittedDraft,
          setActiveCardId,
          setCaptureDraft,
        });
        if (result.kind === 'candidate_answer_saved') {
          if (audioSegments.local || audioSegments.remote) {
            await replayService.bindSubmittedAudioEvidence({
              snapshot: {
                sessionId,
                mode: 'interviewer',
                oldActiveCardId: activeCardId,
              },
              destination: { currentCardId: result.cardId },
              segments: audioSegments,
            });
          }
          await replayService.generateInterviewerAssessment(
            sessionId,
            result.cardId
          );
        }
        return;
      } finally {
        releaseBoundary();
      }
    }
    case 'BIND_LOCAL_AUDIO_SEGMENT': {
      if (!sessionId) {
        return;
      }
      await replayService.bindLocalAudioSegment({
        sessionId,
        activeCardId: action.cardId ?? activeCardId,
        mode: resolveSafeInterviewMode(interviewMode),
        segment: action.segment,
      });
      return;
    }
    case 'REBIND_UNBOUND_AUDIO_SEGMENT': {
      if (!sessionId) {
        return;
      }
      await replayService.rebindUnboundAudioSegment({
        sessionId,
        cardId: action.cardId,
        segmentId: action.segmentId,
      });
      return;
    }
    case 'PLAY_AUDIO_BINDING': {
      try {
        await playAudioBinding?.(action.segment);
        setErrorStatus(null);
      } catch (error) {
        logger?.warn('[replay] audio playback failed', {
          actionKind,
          segmentId: action.segment.segmentId,
          semanticRole: action.segment.semanticRole,
          reason: error instanceof Error ? error.message : String(error),
        });
        setErrorStatus('retryable_error');
      }
      return;
    }
    case 'PAUSE_AUDIO_BINDING': {
      pauseAudioBinding?.(action.segment);
      return;
    }
    case 'TRANSCRIBE_BOUND_AUDIO_SEGMENT': {
      if (!sessionId) return;
      await replayService.transcribeBoundAudioSegment({
        sessionId,
        cardId: action.cardId,
        slot: action.slot,
        segmentId: action.segmentId,
      });
      return;
    }
    case 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT': {
      if (!sessionId) return;
      await replayService.retranscribeBoundAudioSegment({
        sessionId,
        cardId: action.cardId,
        slot: action.slot,
        segmentId: action.segmentId,
      });
      return;
    }
    case 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT': {
      if (!sessionId) return;
      await replayService.transcribePendingBoundAudioInSlot({
        sessionId,
        cardId: action.cardId,
        slot: action.slot,
      });
      return;
    }
    case 'CANCEL_BOUND_AUDIO_TRANSCRIPTION': {
      replayService.cancelBoundAudioTranscription();
      return;
    }
    case 'DELETE_AUDIO_BINDING': {
      if (!sessionId) {
        return;
      }
      const confirmed = confirmAudioBindingDelete
        ? confirmAudioBindingDelete(action.segment)
        : true;
      if (!confirmed) {
        return;
      }
      try {
        if (action.segment.captureConfig.source === 'generated_tts') {
          if (!deleteGeneratedSpeech)
            throw new Error('card_speech_storage_unavailable');
          await deleteGeneratedSpeech(action.cardId, action.segment.segmentId);
        }
        await replayService.deleteAudioBindingSegment({
          sessionId,
          cardId: action.cardId,
          slot: action.slot,
          segmentId: action.segment.segmentId,
        });
        await deleteAudioBindingFile?.(action.segment);
        setErrorStatus(null);
      } catch (error) {
        logger?.warn('[replay] audio binding delete failed', {
          actionKind,
          cardId: action.cardId,
          segmentId: action.segment.segmentId,
          reason: error instanceof Error ? error.message : String(error),
        });
        setErrorStatus('retryable_error');
      }
      return;
    }
    case 'DELETE_UNBOUND_AUDIO_SEGMENT': {
      if (!sessionId) {
        return;
      }
      const confirmed = confirmAudioBindingDelete
        ? confirmAudioBindingDelete(action.segment)
        : true;
      if (!confirmed) {
        return;
      }
      try {
        await replayService.deleteUnboundAudioSegment({
          sessionId,
          segmentId: action.segment.segmentId,
        });
        await deleteAudioBindingFile?.(action.segment);
        setErrorStatus(null);
      } catch (error) {
        logger?.warn('[replay] unbound audio delete failed', {
          actionKind,
          segmentId: action.segment.segmentId,
          reason: error instanceof Error ? error.message : String(error),
        });
        setErrorStatus('retryable_error');
      }
      return;
    }
    case 'AI_REQUEST_ANSWER': {
      return await executeReplayAiRequest({
        action,
        sessionId,
        activeCardId,
        setActiveCardId,
        replayService,
        requestController: activeTaskController ?? undefined,
        getTaskControllerForCard,
        interviewAnswerApplicationService,
        getSttSessionMode,
        getSttSessionIdentity,
        sttController,
        sttCoordinator,
        incrementAttemptOrPending,
        incrementSuccessOrPending,
        flushPendingBilling,
        onResetTranscript,
        onSttCommitFailure: () => setErrorStatus('retryable_error'),
        resolveReplayAiInput,
        logger,
      });
    }
    case 'DISCARD_REPLAY_AUDIO_EVIDENCE': {
      discardRetainedReplayAudio(sttCoordinator, action.recoveryId);
      return;
    }
    case 'AI_CANCEL_ANSWER': {
      if (sessionId && activeCardId)
        cancelReplayPendingAi(sessionId, activeCardId);
      // 中文：只取得当前卡片的通用控制器；真实 transport 取消仍由公共 facade 执行。
      const activeTaskControllerForCancel =
        activeCardId && getTaskControllerForCard
          ? getTaskControllerForCard(activeCardId)
          : null;
      await executeReplayCancelAnswer({
        replayService,
        cardId: activeCardId ?? undefined,
        requestController: activeTaskControllerForCancel,
        setErrorStatus,
      });
      return;
    }
    case 'ACCEPT_PENDING_QUESTION': {
      if (
        action.expectedTimestamp !== undefined &&
        pendingQuestion?.timestamp !== action.expectedTimestamp
      ) {
        return;
      }
      const resolvedSessionId = await ensureReplaySessionId({
        sessionId,
        replayService,
      });
      if (!resolvedSessionId) {
        return;
      }
      await executeReplayAcceptPendingQuestion({
        replayService,
        sessionId: resolvedSessionId,
        mode: action.mode,
        activeCardId,
        pendingQuestion,
        setPendingQuestion,
        setActiveCardId,
      });
      return;
    }
    default: {
      if (actionKind === 'unknown') {
        return;
      }
      return;
    }
  }
};
