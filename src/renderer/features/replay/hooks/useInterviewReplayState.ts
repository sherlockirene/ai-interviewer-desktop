// useInterviewReplayState wires replay service state for the main screen.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';

import {
  createInterviewAiPersistencePort,
  createInterviewAiReplayCardWriter,
} from 'renderer/application/domain/coordinator/core/interviewAiPersistence';
import { isInterviewModeLocked as resolveInterviewModeLocked } from 'renderer/application/domain/interviewMode/interviewModeLock';
import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { SESSION_REVIEW_REALTIME_STT_CONFLICT_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
import { ReplayInterviewCardRepository } from 'renderer/application/domain/replay/core/read/ReplayInterviewCardRepository';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { createInterviewAnswerApplicationService } from 'renderer/application/runtime/factories/createInterviewAnswerApplicationService';
import { getWindowLogger } from 'renderer/application/runtime/factories/runtimeHelpers';
import type {
  InterviewProductStatus,
  InterviewUserAction,
  InterviewViewState,
  PendingQuestion,
  SttState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  InterviewReplayViewState,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import {
  type ReplayAudioPlaybackSnapshot,
  subscribeReplayAudioPlayback,
} from 'renderer/facade/preload/audioPlaybackFacade';
import type { InterviewSessionUpdate } from 'shared/interview-replay/types';
import type { ReplayConfirmationDialogState } from '../model/replayConfirmationDialog';
import { createReplayOverlayViewModelBuilder } from '../model/replayOverlayViewModel';
import { useReplayStateEffects } from './replayState.effects';
import { useReplayCardDetailLoader } from './useReplayCardDetailLoader';
import { useMockQuestionEvidence } from './useMockQuestionEvidence';
import {
  type ReplayOverlaySttBillingDeps,
  useReplayOverlayActions,
} from './useReplayOverlayActions';
import {
  captureActiveReplayAnswers,
  getReplayAnswerControllers,
  isReplayAnswerSnapshotCurrent,
  useReplayOverlayTaskState,
} from './useReplayOverlayTaskState';
import { useReplayReviewActions } from './useReplayReviewActions';
import { useReplaySessionActions } from './useReplaySessionActions';

import type { Logger } from 'lib/logger/Logger';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';

export type { ReplayOverlaySttBillingDeps } from './useReplayOverlayActions';

export type ReplayReviewRealtimeConflictDeps = {
  /** 实时 STT 与整轮任务冲突时，通过现有消息中心解释并提示稍后重试。 */
  notifyRealtimeSttConflict: () => void;
};

const DEFAULT_REPLAY_REVIEW_REALTIME_CONFLICT_DEPS: ReplayReviewRealtimeConflictDeps =
  {
    notifyRealtimeSttConflict: () =>
      getNotificationRuntime().center.notify(
        SESSION_REVIEW_REALTIME_STT_CONFLICT_NOTIFICATION
      ),
  };

/**
 * File Size and Split Recommendation
 * useInterviewReplayState 保持唯一公开入口并负责组合 ViewState；会话操作、
 * 复盘动作和浮层诊断已分别由 useReplaySessionActions、useReplayReviewActions
 * 与 useReplayOverlayActions 承担，避免把状态管理与动作编排继续耦合在一起。
 */

const createNoopLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});

export type UseInterviewReplayStateResult = {
  viewState: InterviewReplayViewState;
  overlayViewState: InterviewViewState;
  isBulkMode: boolean;
  selectedSessionIds: string[];
  pendingDeleteIds: string[];
  openMenuSessionId: string | null;
  /** 当前复盘悬浮层面试模式；默认面试者模式。 */
  interviewMode: InterviewMode;
  /** STT 运行或启停过程中禁止切换面试模式。 */
  isInterviewModeLocked: boolean;
  /** 当前 remote STT 捕获草稿；提交时由模式决定写入问题或候选人回答。 */
  captureDraft?: CaptureDraft;
  /** 中文：当前卡片的通用 AI 请求控制器。 */
  activeTaskController: AiTaskRequestController | null;
  /** 中文：取得指定卡片的通用 AI 请求控制器。 */
  getTaskControllerForCard: (cardId: string) => AiTaskRequestController;
  onResetTranscript: () => void;
  onUndoSttAppend: () => void;
  /** 切换面试模式；STT 运行中保持现有模式和 Pending 不变。 */
  onSetInterviewMode: (mode: InterviewMode) => void;
  /** 设置或清空当前捕获草稿。 */
  onSetCaptureDraft: (draft: CaptureDraft | undefined) => void;
  onExportSession: () => void;
  onCreateSession: () => Promise<string | null>;
  /** 创建模拟面试会话。 */
  onCreateMockSession: () => Promise<string | null>;
  /** 返回首页并取消会话选择。 */
  onReturnHome: () => void;
  onSelectSession: (sessionId: string) => void;
  onSessionQueryChange: (value: string) => void;
  onCardQueryChange: (value: string) => void;
  /** 更新当前会话，并在持久化与 ViewState 同步完成后结束。 */
  onUpdateSession: (patch: InterviewSessionUpdate) => Promise<void>;
  /** 按会话 ID 更新，并在持久化与 ViewState 同步完成后结束。 */
  onUpdateSessionById: (
    sessionId: string,
    patch: InterviewSessionUpdate
  ) => Promise<void>;
  onToggleBulkMode: () => void;
  onToggleSessionSelection: (sessionId: string) => void;
  onSelectAllSessions: () => void;
  onClearSelection: () => void;
  onOpenMenu: (sessionId: string) => void;
  onCloseMenu: () => void;
  onRequestDelete: (sessionIds: string[]) => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  /** 保存某张卡的候选人实际回答；没有选中 session 时调用会被跳过。 */
  onUpdateCandidateAnswer: (cardId: string, text: string) => Promise<void>;
  /** 将回答保存到明确指定的会话和题卡。 */
  onUpdateCandidateAnswerForSession: (
    /** 题卡所属会话。 */ sessionId: string,
    /** 作答题卡。 */ cardId: string,
    /** 待保存回答。 */ text: string
  ) => Promise<void>;
  /** 触发某张卡的独立复盘；结果写回该卡 metadata.review。 */
  onGenerateCardReview: (cardId: string, options?: { force: boolean }) => void;
  /** 恢复单卡失败尝试；有旧结果时保留旧结果，没有时回到空态。 */
  onRestoreCardReview: (cardId: string) => void;
  /** 触发本轮整场复盘；只聚合已经 ready 的单卡复盘结果。 */
  onGenerateSessionReview: () => void;
  /** 仅重试面试者整轮 AI 解读，不补齐音频或单卡复盘。 */
  onRetrySessionNarrative: () => void;
  /** 从失败阶段恢复整轮复盘，并继续执行后续阶段。 */
  onRetrySessionReview: (
    /** 上一次失败所在阶段。 */ phase: SessionReviewProgressPhase
  ) => void;
  /** 恢复整轮失败尝试；有旧报告时保留旧报告，没有时回到空态。 */
  onRestoreSessionReview: () => void;
  /** 为空会话生成第一道面试题卡片。 */
  onGenerateFirstQuestion: (
    /** 用户自由输入的可选出题方向。 */ direction: string
  ) => void;
  /** 保存本题回答并生成下一道模拟面试题。 */
  onSubmitMockAnswer: (
    /** 当前题卡。 */ cardId: string,
    /** 最终回答。 */ text: string,
    /** 发起作答的会话。 */ expectedSessionId?: string
  ) => Promise<void>;
  /** 中文：停止指定模拟会话和题卡的请求。 */
  onCancelMockAnswer: (sessionId: string, cardId: string) => void;
  /** 先补齐缺失单卡复盘/评分，再自动触发整轮复盘/评分。 */
  onCompleteMissingSessionReviewCards: (cardIds: string[]) => void;
  /** 当前全局复盘确认框的数据。 */
  replayConfirmationDialog: ReplayConfirmationDialogState | null;
  /** 请求展示整轮复盘覆盖率确认框。 */
  onRequestSessionReviewCoverage: () => void;
  /** 请求展示卡片删除确认框。 */
  onRequestCardDelete: (input: {
    /** 待删除卡片 ID。 */
    cardId: string;
    /** 待删除卡片的问题摘要。 */
    questionText: string;
  }) => void;
  /** 关闭当前全局复盘确认框。 */
  onCloseReplayConfirmationDialog: () => void;
  /** 确认当前全局复盘确认框的主要动作。 */
  onConfirmReplayConfirmationDialog: () => void;
  /** 确认忽略缺失单卡结果，直接生成整轮复盘/评分。 */
  onGenerateReplayConfirmationDirectly: () => void;
  /** 取消当前复盘生成流程；没有进行中流程时保持幂等。 */
  onCancelReviewGeneration: () => void;
  /** 当前音频证据播放快照；按 segmentId 驱动复盘音频按钮进度。 */
  replayAudioPlayback: ReplayAudioPlaybackSnapshot;
  /** 中文：一次性 Pending 草稿提交是否仍在运行；不代表 QA 流式请求占用。 */
  isPendingSubmitInFlight: boolean;
  /** 中文：派发复盘动作；false 表示请求未受理，其余结果由桥接层忽略。 */
  onOverlayAction: (action: InterviewUserAction) => Promise<unknown>;
  onLoadMoreCards: () => void;
  onLoadMoreSessions: () => void;
  /** 中文：重新读取会话列表；用于从首屏读取异常中恢复。 */
  onRetryLoadSessions: () => void;
};

export const useInterviewReplayState = (
  /** STT 最新确认文本；用于同步复盘 Pending。 */
  sttFinalText: string | null,
  /** 主界面已有 Pending；存在时优先同步到复盘视图。 */
  runtimePendingQuestion?: PendingQuestion,
  /** STT 计费和窗口提交依赖。 */
  sttBillingDeps?: ReplayOverlaySttBillingDeps,
  /** 当前 STT 状态；用于锁定运行期间的模式选择。 */
  sttState: Pick<SttState, 'status' | 'operation'> = { status: 'idle' },
  /** 测试可替换的实时 STT 冲突通知依赖。 */
  realtimeConflictDeps: ReplayReviewRealtimeConflictDeps = DEFAULT_REPLAY_REVIEW_REALTIME_CONFLICT_DEPS
): UseInterviewReplayStateResult => {
  const runtime = getInterviewReplayRuntime();
  const [viewState, setViewState] = useState(runtime.service.getViewState());
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  /** 中文：动作层的目标卡片身份；避免卡片快照与 React 状态分批到达时被回退。 */
  const requestedActiveCardIdRef = useRef<string | null | undefined>(undefined);
  const setActiveCardIdFromAction = useCallback((value: string | null) => {
    requestedActiveCardIdRef.current = value;
    setActiveCardId(value);
  }, []);
  const [pendingQuestion, setPendingQuestion] = useState<
    PendingQuestion | undefined
  >(undefined);
  const [interviewMode, setInterviewMode] =
    useState<InterviewMode>('interviewee');
  const isInterviewModeLocked = resolveInterviewModeLocked(sttState);
  const blockSessionReviewForRealtimeStt = useCallback(() => {
    const realtimeSttActive =
      sttState.status === 'listening' ||
      (sttState.operation !== undefined && sttState.operation !== 'idle');
    if (!realtimeSttActive) return false;
    realtimeConflictDeps.notifyRealtimeSttConflict();
    return true;
  }, [realtimeConflictDeps, sttState.operation, sttState.status]);
  const [captureDraft, setCaptureDraft] = useState<CaptureDraft | undefined>(
    undefined
  );
  const lastFinalTextRef = useRef<string | null>(null);
  const lastSttAppendSnapshotRef = useRef<PendingQuestion | undefined>(
    undefined
  );
  const setGlobalErrorStatus = useCallback(
    (_value: InterviewProductStatus | null) => undefined,
    []
  );
  const [replayAudioPlayback, setReplayAudioPlayback] =
    useState<ReplayAudioPlaybackSnapshot>({
      segmentId: null,
      status: 'idle',
      progress: 0,
    });

  const sessionActions = useReplaySessionActions({
    runtimeService: runtime.service,
    viewState,
    interviewMode,
  });

  const {
    taskState,
    taskStateByCardId,
    activeErrorStatus,
    resetTaskStateForCard,
    setErrorStatusForCard,
    activeTaskController,
    getTaskControllerForCard,
  } = useReplayOverlayTaskState(
    activeCardId,
    viewState.cards.map(c => c.cardId),
    viewState.selectedSessionId
  );
  const loadReplayCardDetail = useCallback(
    (sessionId: string, cardId: string, signal?: AbortSignal) =>
      typeof runtime.service.getCardDetail === 'function'
        ? runtime.service.getCardDetail(sessionId, cardId, { signal })
        : Promise.resolve(null),
    [runtime.service]
  );
  const {
    activeDetail,
    status: activeDetailStatus,
    load: loadCardDetail,
    clearActiveDetail,
  } = useReplayCardDetailLoader({
    loadDetail: loadReplayCardDetail,
  });
  useMockQuestionEvidence({
    session: viewState.selectedSession,
    card: activeDetail,
    activeCardId,
    service: runtime.service,
    reload: loadCardDetail,
  });
  useReplayStateEffects({
    runtimeService: runtime.service,
    setViewState,
    viewState,
    activeCardId,
    interviewMode,
    setActiveCardId,
    requestedActiveCardIdRef,
    pendingQuestionRuntime: runtimePendingQuestion,
    setPendingQuestion,
    setErrorStatus: setGlobalErrorStatus,
    isBulkMode: sessionActions.isBulkMode,
    setSelectedSessionIds: sessionActions.setSelectedSessionIds,
    sttFinalText,
    lastFinalTextRef,
    lastSttAppendSnapshotRef,
  });

  useEffect(() => subscribeReplayAudioPlayback(setReplayAudioPlayback), []);

  useEffect(() => {
    const sessionId = viewState.selectedSessionId;
    if (!sessionId) {
      return;
    }
    return () => {
      clearActiveDetail();
    };
  }, [clearActiveDetail, viewState.selectedSessionId]);

  useEffect(() => {
    const sessionId = viewState.selectedSessionId;
    if (
      !sessionId ||
      !activeCardId ||
      viewState.cardsStatus !== 'ready' ||
      viewState.selectedSession?.id !== sessionId ||
      !viewState.cards.some(
        card => card.cardId === activeCardId && card.interviewId === sessionId
      )
    ) {
      return;
    }
    void loadCardDetail(sessionId, activeCardId);
  }, [
    activeCardId,
    loadCardDetail,
    viewState.selectedSessionId,
    viewState.selectedSession?.id,
    viewState.cardsStatus,
    viewState.cards,
  ]);

  const replayViewStateWithDetail = useMemo(
    () => ({
      ...viewState,
      activeCardDetail: activeDetail,
      activeCardDetailStatus: activeDetailStatus,
    }),
    [activeDetail, activeDetailStatus, viewState]
  );

  const replayInterviewAnswerApplicationService = useMemo(() => {
    const ai = runtime.ai;
    const logger = getWindowLogger() ?? createNoopLogger();
    const replayCardRepository = new ReplayInterviewCardRepository(
      () => runtime.service.getViewState(),
      {
        /** 中文：使用请求固定的会话和卡片查询持久化上下文。 */
        readBefore: (sessionId, cardId, limit) =>
          runtime.service.listContextCardsBefore(sessionId, cardId, limit),
        /** 中文：同步冻结该会话正在生成的问答，不创建新控制器。 */
        captureActiveAnswers: sessionId =>
          captureActiveReplayAnswers(getReplayAnswerControllers(), sessionId),
        /** 中文：异步读取期间拒绝被替换或中止的旧请求。 */
        isActiveAnswer: snapshot =>
          isReplayAnswerSnapshotCurrent(getReplayAnswerControllers(), snapshot),
      }
    );
    const replayCardWriter = createInterviewAiReplayCardWriter({
      resolveSessionId: () => runtime.service.getViewState().selectedSessionId,
      updateCard: (sessionId, cardId, patch, commitContext) =>
        runtime.service.updateCard(sessionId, cardId, patch, commitContext),
      onMissingSession: (cardId, answerStatus) =>
        logger.warn(
          answerStatus === 'partial'
            ? 'replay.savePartial.skipped'
            : 'replay.saveAnswer.skipped',
          {
            reason: 'missing_session_id',
            cardId,
          }
        ),
      onPersistenceError: (cardId, error, answerStatus) =>
        logger.error(
          answerStatus === 'partial'
            ? 'replay.savePartial.failed'
            : 'replay.saveAnswer.failed',
          { cardId, error }
        ),
    });
    const persistencePort = {
      ...createInterviewAiPersistencePort({
        sessionCardSource: replayCardRepository,
        // 中文：结果阶段按请求会话读取，页面切换后不再从当前卡片猜目标。
        getCardBySessionId: (sessionId, cardId) =>
          runtime.service.getCardSnapshot(sessionId, cardId),
        replayRecorder: replayCardWriter,
      }),
      updateCard: async () => {},
      createCard: async () => '',
      loadAnswer: async () => null,
    };
    return createInterviewAnswerApplicationService({
      aiFacade: ai.aiFacade,
      logger,
      contextAssembler: ai.contextAssembler,
      memoryProvider: ai.memoryProvider,
      interviewCardRepository: replayCardRepository,
      getMemoryConfig: ai.getMemoryConfig,
      getAiRequestTimeoutMs: ai.getAiRequestTimeoutMs,
      getInterviewContext: ai.getInterviewContext,
      persistencePort,
    });
  }, [runtime.ai, runtime.service]);

  const onResetTranscript = useCallback(() => {
    lastFinalTextRef.current = null;
    lastSttAppendSnapshotRef.current = undefined;
    setPendingQuestion(undefined);
  }, []);

  const onUndoSttAppend = useCallback(() => {
    const snapshot = lastSttAppendSnapshotRef.current;
    if (snapshot) {
      setPendingQuestion(snapshot);
    } else {
      setPendingQuestion(undefined);
    }
    lastSttAppendSnapshotRef.current = undefined;
  }, []);

  const onSetInterviewMode = useCallback(
    (mode: InterviewMode) => {
      if (isInterviewModeLocked) return;
      if (mode !== interviewMode) {
        sessionActions.onClearSelection();
        if (
          mode === 'interviewer' &&
          viewState.selectedSession &&
          getInterviewSessionKind(viewState.selectedSession.metadata) === 'mock'
        ) {
          sessionActions.onReturnHome();
        }
      }
      setInterviewMode(mode);
      setCaptureDraft(undefined);
    },
    [
      isInterviewModeLocked,
      interviewMode,
      sessionActions.onClearSelection,
      sessionActions.onReturnHome,
      viewState.selectedSession,
    ]
  );

  const onSetCaptureDraft = useCallback((draft: CaptureDraft | undefined) => {
    setCaptureDraft(draft);
  }, []);

  const overlayViewModelBuilder = useMemo(
    () => createReplayOverlayViewModelBuilder(),
    []
  );
  const overlayViewBuild = useMemo(() => {
    const startedAt = performance.now();
    const value = overlayViewModelBuilder.build({
      replayViewState: replayViewStateWithDetail,
      activeCardId,
      pendingQuestion,
      captureDraft,
      interviewMode,
      aiState: taskState,
      taskStateByCardId,
      errorStatus: activeErrorStatus,
    });
    return {
      value,
      durationMs: Math.round(performance.now() - startedAt),
    };
  }, [
    activeCardId,
    activeErrorStatus,
    taskState,
    taskStateByCardId,
    captureDraft,
    interviewMode,
    pendingQuestion,
    replayViewStateWithDetail,
    overlayViewModelBuilder,
  ]);
  const overlayViewState = overlayViewBuild.value;

  const overlayActions = useReplayOverlayActions({
    viewState,
    activeCardId,
    setActiveCardId: setActiveCardIdFromAction,
    setPendingQuestion,
    setCaptureDraft,
    clearSttAppendContext: onResetTranscript,
    resetTaskStateForCard,
    setErrorStatus: setGlobalErrorStatus,
    setErrorStatusForCard,
    runtimeService: runtime.service,
    pendingQuestion,
    captureDraft,
    interviewMode,
    activeTaskController,
    getTaskControllerForCard,
    interviewAnswerApplicationService: replayInterviewAnswerApplicationService,
    sttBillingDeps,
    blockSessionReviewForRealtimeStt,
    viewModelBuildMs: overlayViewBuild.durationMs,
  });
  const reviewActions = useReplayReviewActions({
    runtimeService: runtime.service,
    interviewMode,
    blockSessionReviewForRealtimeStt,
    onOverlayAction: overlayActions.onOverlayAction,
  });

  return {
    viewState,
    overlayViewState,
    isBulkMode: sessionActions.isBulkMode,
    selectedSessionIds: sessionActions.selectedSessionIds,
    pendingDeleteIds: sessionActions.pendingDeleteIds,
    openMenuSessionId: sessionActions.openMenuSessionId,
    interviewMode,
    isInterviewModeLocked,
    captureDraft,
    activeTaskController,
    getTaskControllerForCard,
    onResetTranscript,
    onUndoSttAppend,
    onSetInterviewMode,
    onSetCaptureDraft,
    onExportSession: sessionActions.onExportSession,
    onCreateSession: sessionActions.onCreateSession,
    onCreateMockSession: sessionActions.onCreateMockSession,
    onReturnHome: sessionActions.onReturnHome,
    onSelectSession: sessionActions.onSelectSession,
    onSessionQueryChange: sessionActions.onSessionQueryChange,
    onCardQueryChange: sessionActions.onCardQueryChange,
    onUpdateSession: sessionActions.onUpdateSession,
    onUpdateSessionById: sessionActions.onUpdateSessionById,
    onToggleBulkMode: sessionActions.onToggleBulkMode,
    onToggleSessionSelection: sessionActions.onToggleSessionSelection,
    onSelectAllSessions: sessionActions.onSelectAllSessions,
    onClearSelection: sessionActions.onClearSelection,
    onOpenMenu: sessionActions.onOpenMenu,
    onCloseMenu: sessionActions.onCloseMenu,
    onRequestDelete: sessionActions.onRequestDelete,
    onConfirmDelete: sessionActions.onConfirmDelete,
    onCancelDelete: sessionActions.onCancelDelete,
    onUpdateCandidateAnswer: sessionActions.onUpdateCandidateAnswer,
    onUpdateCandidateAnswerForSession:
      sessionActions.onUpdateCandidateAnswerForSession,
    onGenerateCardReview: reviewActions.onGenerateCardReview,
    onRestoreCardReview: reviewActions.onRestoreCardReview,
    onGenerateSessionReview: reviewActions.onGenerateSessionReview,
    onRetrySessionNarrative: reviewActions.onGenerateSessionReviewDirectly,
    onRetrySessionReview: reviewActions.onRetrySessionReview,
    onRestoreSessionReview: reviewActions.onRestoreSessionReview,
    onGenerateFirstQuestion: reviewActions.onGenerateFirstQuestion,
    onSubmitMockAnswer: reviewActions.onSubmitMockAnswer,
    onCancelMockAnswer: reviewActions.onCancelMockAnswer,
    onCompleteMissingSessionReviewCards:
      reviewActions.onCompleteMissingSessionReviewCards,
    replayConfirmationDialog: reviewActions.replayConfirmationDialog,
    onRequestSessionReviewCoverage:
      reviewActions.onRequestSessionReviewCoverage,
    onRequestCardDelete: reviewActions.onRequestCardDelete,
    onCloseReplayConfirmationDialog:
      reviewActions.onCloseReplayConfirmationDialog,
    onConfirmReplayConfirmationDialog:
      reviewActions.onConfirmReplayConfirmationDialog,
    onGenerateReplayConfirmationDirectly:
      reviewActions.onGenerateReplayConfirmationDirectly,
    onCancelReviewGeneration: reviewActions.onCancelReviewGeneration,
    replayAudioPlayback,
    isPendingSubmitInFlight: overlayActions.isPendingSubmitInFlight,
    onOverlayAction: overlayActions.onOverlayAction,
    onLoadMoreCards: sessionActions.onLoadMoreCards,
    onLoadMoreSessions: sessionActions.onLoadMoreSessions,
    onRetryLoadSessions: sessionActions.onRetryLoadSessions,
  };
};
