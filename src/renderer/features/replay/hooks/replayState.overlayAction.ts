import type { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import type { ReplayAudioSegment } from 'renderer/application/domain/replay/audioBindings';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
// replayState.overlayAction centralizes overlay action callback creation.
import type {
  InterviewProductStatus,
  InterviewUserAction,
  PendingQuestion,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';

import type { ReplayOverlaySttCoordinator } from '../actions/replayOverlayAiRequest';
import { runReplayOverlayAction } from './replayCommands';

type CreateReplayOverlayActionInput = {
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
  // STT/billing dependencies (optional — live interview mode provides these)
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
  /** 同步删除 AI 朗读的持久资产。 */
  deleteGeneratedSpeech?: (cardId: string, assetId: string) => Promise<void>;
  confirmAudioBindingDelete?: (segment: ReplayAudioSegment) => boolean;
};

export const createReplayOverlayActionRunner = (
  input: CreateReplayOverlayActionInput
) => {
  const {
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
  } = input;

  return (action: InterviewUserAction) => {
    return runReplayOverlayAction({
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
    });
  };
};
