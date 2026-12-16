// useReplayOverlayActions owns overlay dispatch, submit guards and diagnostics.

import { useCallback, useEffect, useRef, useState } from 'react';

import type { Logger } from 'lib/logger/Logger';
import type { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
import { getWindowLogger } from 'renderer/application/runtime/factories/runtimeHelpers';
import type {
  InterviewProductStatus,
  InterviewUserAction,
  PendingQuestion,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import {
  deleteReplayAudioBindingFile,
  pauseReplayAudioBinding,
  playReplayAudioBinding,
} from 'renderer/facade/preload/audioPlaybackFacade';
import { deleteGeneratedQuestionSpeechAsset } from 'renderer/facade/preload/cardQuestionSpeechStorage';
import type { ReplayOverlaySttCoordinator } from '../actions/replayOverlayAiRequest';
import { createReplayCpuTraceDiagnostic } from '../diagnostics/replayCpuTraceDiagnostic';
import { createReplayInteractionDiagnostic } from '../diagnostics/replayInteractionDiagnostics';
import { createReplayPerformanceDiagnostic } from '../diagnostics/replayPerformanceDiagnostic';
import { createReplayOverlayActionRunner } from './replayState.overlayAction';

export type ReplayOverlaySttBillingDeps = {
  /** 中文：读取当前活动 STT 会话的固定模式，不读取设置策略对象。 */
  getSttSessionMode?: () => string;
  /** 中文：读取当前活动 STT 生命周期身份，用于失败录音隔离。 */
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
};

type ReplayCpuTraceTarget = {
  cardId: string;
  mode: 'interviewee' | 'interviewer';
};

export type UseReplayOverlayActionsInput = {
  viewState: InterviewReplayViewState;
  activeCardId: string | null;
  setActiveCardId: (value: string | null) => void;
  setPendingQuestion: (value: PendingQuestion | undefined) => void;
  setCaptureDraft: (value: CaptureDraft | undefined) => void;
  clearSttAppendContext: () => void;
  resetTaskStateForCard: (cardId: string) => void;
  setErrorStatus: (value: InterviewProductStatus | null) => void;
  setErrorStatusForCard: (
    cardId: string,
    value: InterviewProductStatus | null
  ) => void;
  runtimeService: InterviewReplayService;
  pendingQuestion: PendingQuestion | undefined;
  captureDraft?: CaptureDraft;
  interviewMode: InterviewMode;
  activeTaskController: AiTaskRequestController | null;
  getTaskControllerForCard: (cardId: string) => AiTaskRequestController;
  interviewAnswerApplicationService: InterviewAnswerApplicationService;
  sttBillingDeps?: ReplayOverlaySttBillingDeps;
  blockSessionReviewForRealtimeStt: () => boolean;
  viewModelBuildMs: number;
};

const createNoopLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});

/** 将脱敏性能诊断交给 preload 的既有开发文件通道，写入失败不影响复盘流程。 */
const writeReplayPerformanceDiagnosticFile = async (
  payload: unknown
): Promise<void> => {
  const app = (
    window as unknown as {
      App?: {
        ai?: { writeAiTaskDebugFile?: (data: unknown) => Promise<void> };
      };
    }
  ).App;
  await app?.ai?.writeAiTaskDebugFile?.(payload);
};

const isReplayInteractionDiagnosticEnabled = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean(window.App?.dev?.isReplayInteractionDiagnosticEnabled());

const isReplayPerformanceDiagnosticEnabled = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean(window.App?.dev?.isReplayPerformanceDiagnosticEnabled());

const isReplayCpuTraceEnabled = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean(window.App?.dev?.isReplayCpuTraceEnabled());

const REPLAY_AUDIO_CONFIRM_TEXT = {
  delete: '删除这段音频证据？此操作会同时删除本地录音文件。',
} as const;

/** 复盘浮层动作、提交互斥和性能诊断的唯一组合边界。 */
export const useReplayOverlayActions = (
  /** 中文：当前渲染周期提供的动作上下文；执行时通过 ref 读取最新值。 */
  input: UseReplayOverlayActionsInput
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
    runtimeService,
    pendingQuestion,
    captureDraft,
    interviewMode,
    activeTaskController,
    getTaskControllerForCard,
    interviewAnswerApplicationService,
    sttBillingDeps,
    blockSessionReviewForRealtimeStt,
    viewModelBuildMs,
  } = input;
  const [isPendingSubmitInFlight, setIsPendingSubmitInFlight] = useState(false);
  const pendingSubmitInFlightRef = useRef(false);
  const replayInteractionDiagnosticRef = useRef(
    createReplayInteractionDiagnostic({
      enabled: isReplayInteractionDiagnosticEnabled(),
      logger: getWindowLogger() ?? createNoopLogger(),
    })
  );
  const replayPerformanceDiagnosticRef = useRef(
    createReplayPerformanceDiagnostic({
      enabled: isReplayPerformanceDiagnosticEnabled(),
      writeFile: writeReplayPerformanceDiagnosticFile,
    })
  );
  const replayCpuTraceDiagnosticRef = useRef(
    createReplayCpuTraceDiagnostic({
      enabled: isReplayCpuTraceEnabled(),
      startTrace: window.App?.dev?.startReplayCpuTrace,
      stopTrace: window.App?.dev?.stopReplayCpuTrace,
    })
  );
  const replayCpuTraceTargetRef = useRef<ReplayCpuTraceTarget | null>(null);
  /** 中文：保存最近一轮动作上下文；稳定命令入口执行时读取最新状态。 */
  const latestActionInputRef = useRef<UseReplayOverlayActionsInput>(input);
  latestActionInputRef.current = input;

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      replayInteractionDiagnosticRef.current.recordPointerDown(event);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () =>
      document.removeEventListener('pointerdown', handlePointerDown, true);
  }, []);

  const onOverlayAction = useCallback((action: InterviewUserAction) => {
    const currentInput = latestActionInputRef.current;
    if (
      action.type === 'GENERATE_SESSION_REVIEW' &&
      currentInput.blockSessionReviewForRealtimeStt()
    ) {
      return Promise.resolve();
    }
    const runner = createReplayOverlayActionRunner({
      viewState: currentInput.viewState,
      activeCardId: currentInput.activeCardId,
      setActiveCardId: currentInput.setActiveCardId,
      setPendingQuestion: currentInput.setPendingQuestion,
      setCaptureDraft: currentInput.setCaptureDraft,
      clearSttAppendContext: currentInput.clearSttAppendContext,
      resetTaskStateForCard: currentInput.resetTaskStateForCard,
      setErrorStatus: currentInput.setErrorStatus,
      setErrorStatusForCard: currentInput.setErrorStatusForCard,
      replayService: currentInput.runtimeService,
      pendingQuestion: currentInput.pendingQuestion,
      captureDraft: currentInput.captureDraft,
      interviewMode: currentInput.interviewMode,
      activeTaskController: currentInput.activeTaskController,
      getTaskControllerForCard: currentInput.getTaskControllerForCard,
      interviewAnswerApplicationService:
        currentInput.interviewAnswerApplicationService,
      getSttSessionMode: currentInput.sttBillingDeps?.getSttSessionMode,
      getSttSessionIdentity: currentInput.sttBillingDeps?.getSttSessionIdentity,
      sttController: currentInput.sttBillingDeps?.sttController,
      sttCoordinator: currentInput.sttBillingDeps?.sttCoordinator,
      billingSessionId: currentInput.sttBillingDeps?.billingSessionId,
      incrementAttemptOrPending:
        currentInput.sttBillingDeps?.incrementAttemptOrPending,
      incrementSuccessOrPending:
        currentInput.sttBillingDeps?.incrementSuccessOrPending,
      flushPendingBilling: currentInput.sttBillingDeps?.flushPendingBilling,
      onResetTranscript: currentInput.clearSttAppendContext,
      playAudioBinding: playReplayAudioBinding,
      pauseAudioBinding: segment => pauseReplayAudioBinding(segment.segmentId),
      deleteAudioBindingFile: deleteReplayAudioBindingFile,
      deleteGeneratedSpeech: deleteGeneratedQuestionSpeechAsset,
      confirmAudioBindingDelete: () =>
        typeof window === 'undefined'
          ? true
          : window.confirm(REPLAY_AUDIO_CONFIRM_TEXT.delete),
    });

    // 中文：全局互斥只保护一次性草稿提交；QA 请求按卡片并发，不得被彼此阻塞。
    const isOneShotPendingSubmitAction =
      action.type === 'SUBMIT_CAPTURE_DRAFT' ||
      action.type === 'CONFIRM_NEXT_QUESTION_DRAFT';
    const isSingleReviewAction = action.type === 'GENERATE_CARD_REVIEW';
    if (isSingleReviewAction) {
      const diagnosticMode =
        currentInput.interviewMode === 'interviewer'
          ? 'interviewer'
          : 'interviewee';
      replayInteractionDiagnosticRef.current.start({
        mode: diagnosticMode,
        cardId: action.cardId,
      });
      replayPerformanceDiagnosticRef.current.start({
        mode: diagnosticMode,
        cardId: action.cardId,
      });
      replayCpuTraceTargetRef.current = {
        cardId: action.cardId,
        mode: diagnosticMode,
      };
    }
    if (!isOneShotPendingSubmitAction) {
      const actionPromise = isSingleReviewAction
        ? replayCpuTraceDiagnosticRef.current.start().then(() => runner(action))
        : runner(action);
      const finishCpuTrace = (): Promise<void> => {
        if (!isSingleReviewAction) return Promise.resolve();
        return replayCpuTraceDiagnosticRef.current
          .finishAfterPaint()
          .finally(() => {
            if (replayCpuTraceTargetRef.current?.cardId === action.cardId) {
              replayCpuTraceTargetRef.current = null;
            }
          });
      };
      return actionPromise.then(
        result => {
          replayInteractionDiagnosticRef.current.mark('handler_settled');
          if (isSingleReviewAction) {
            replayCpuTraceDiagnosticRef.current.markResultReceived();
          }
          return Promise.all([
            replayPerformanceDiagnosticRef.current.finishAfterPaint('settled'),
            finishCpuTrace(),
          ]).then(() => result);
        },
        error => {
          replayInteractionDiagnosticRef.current.mark('handler_rejected');
          if (isSingleReviewAction) {
            replayCpuTraceDiagnosticRef.current.markResultReceived();
          }
          return Promise.all([
            replayPerformanceDiagnosticRef.current.finishAfterPaint('rejected'),
            finishCpuTrace(),
          ]).then(() => Promise.reject(error));
        }
      );
    }
    if (pendingSubmitInFlightRef.current) {
      return Promise.resolve();
    }
    pendingSubmitInFlightRef.current = true;
    setIsPendingSubmitInFlight(true);
    return runner(action).finally(() => {
      pendingSubmitInFlightRef.current = false;
      setIsPendingSubmitInFlight(false);
    });
  }, []);

  useEffect(() => {
    const reviewStateCounts = viewState.cards.reduce(
      (counts, card) => {
        const metadata = card.metadata as Record<string, unknown> | undefined;
        const review = metadata?.review as Record<string, unknown> | undefined;
        const assessment = metadata?.interviewerAssessment as
          | Record<string, unknown>
          | undefined;
        const status = review?.status ?? assessment?.status;
        if (status === 'generating') counts.generating += 1;
        if (status === 'ready') counts.ready += 1;
        if (status === 'error') counts.error += 1;
        return counts;
      },
      { generating: 0, ready: 0, error: 0 }
    );
    const cpuTraceTarget = replayCpuTraceTargetRef.current;
    const tracedCard = cpuTraceTarget
      ? viewState.cards.find(card => card.cardId === cpuTraceTarget.cardId)
      : undefined;
    const tracedMetadata = tracedCard?.metadata as
      | Record<string, unknown>
      | undefined;
    const tracedReview = tracedMetadata?.review as
      | Record<string, unknown>
      | undefined;
    const tracedAssessment = tracedMetadata?.interviewerAssessment as
      | Record<string, unknown>
      | undefined;
    const tracedStatus =
      cpuTraceTarget?.mode === 'interviewer'
        ? tracedAssessment?.status
        : tracedReview?.status;
    if (tracedStatus === 'generating') {
      replayCpuTraceDiagnosticRef.current.markGeneratingCommitted();
    }
    if (tracedStatus === 'ready' || tracedStatus === 'error') {
      replayCpuTraceDiagnosticRef.current.markResultCommitted();
    }
    replayPerformanceDiagnosticRef.current.mark('react_committed', {
      cardCount: viewState.cards.length,
      activeCardPresent: activeCardId ? 1 : 0,
      viewModelBuildMs: viewModelBuildMs,
      generatingReviewCount: reviewStateCounts.generating,
      readyReviewCount: reviewStateCounts.ready,
    });
    const frameId = window.requestAnimationFrame(() => {
      replayPerformanceDiagnosticRef.current.mark('next_frame_painted', {
        cardCount: viewState.cards.length,
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [activeCardId, viewModelBuildMs, viewState.cards]);

  return {
    isPendingSubmitInFlight,
    onOverlayAction,
  };
};
