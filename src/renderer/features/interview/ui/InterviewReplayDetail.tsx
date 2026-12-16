import * as React from 'react';
import { useShortcutActionWiring } from 'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring';

import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  InterviewerFirstQuestionStatus,
  ReplayLoadStatus,
  ReplayReviewStatus,
  SessionReviewProgress,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import type {
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import { InterviewReplayDetailView } from './InterviewReplayDetailView';
import type { PendingSttState } from './PendingQuestionPanel';
import type { SttBillingSummary } from './SttBillingDisplay';
import type { TeleprompterScrollDriver } from './answerArea/teleprompter/TeleprompterPanel';
import type { TeleprompterViewMode } from './answerArea/teleprompter/TeleprompterViewToggle';
import type { CardAudioBindingPlaybackState } from './replayReview/CardAudioBindingsSummary';

export {
  buildAutoTitle,
  shouldAutoUpdateTitle,
} from '../hooks/interviewContextSessionHelpers';

/**
 * File Size and Split Recommendation
 * 当前详情页组合头部、卡片、音频和复盘展示。建议后续拆为 ReplayDetailHeader、
 * ReplayDetailCardViewport 与 ReplayDetailReviewSections，仍由
 * InterviewReplayDetail 作为唯一公开组合入口。
 */

export interface InterviewReplayDetailProps {
  session: InterviewSession | null;
  overlayViewState: InterviewViewState;
  isAlwaysOnTop: boolean;
  showOverlayWhenEmpty?: boolean;
  pendingSttState?: PendingSttState;
  pendingPartialTranscript?: string | null;
  pendingFinalTranscript?: string | null;
  pendingSttAudioLevel?: number;
  pendingSttSpeechActive?: boolean;
  pendingSttWindowBufferedSec?: number;
  pendingSttWindowDurationSec?: number;
  pendingSttControlEnabled?: boolean;
  pendingSttControlHint?: string;
  sttBillingSummary?: SttBillingSummary;
  cardQuery: string;
  onCardQueryChange: (value: string) => void;
  onOverlayAction: (action: InterviewUserAction) => void;
  onLoadMoreCards?: () => void;
  onRuntimeAction?: (action: InterviewUserAction) => void;
  onTogglePendingStt?: () => void;
  onExportSession?: () => void;
  onEndInterview?: () => void;
  onGenerateSessionReview?: () => void;
  /** 仅重新请求面试者整轮 AI 解读，不补齐音频或重新生成单卡。 */
  onRetrySessionNarrative?: () => void;
  /** 从失败阶段恢复整轮任务，并继续后续阶段。 */
  onRetrySessionReview?: (
    /** 上一次失败所在阶段。 */ phase: SessionReviewProgressPhase
  ) => void;
  /** 恢复单卡失败尝试；有旧结果时保留旧结果，没有时返回空态。 */
  onRestoreCardReview?: (cardId: string) => void;
  /** 恢复整轮失败尝试；有旧报告时保留旧报告，没有时返回空态。 */
  onRestoreSessionReview?: () => void;
  /** 当前空会话的首题生成状态。 */
  firstQuestionStatus?: InterviewerFirstQuestionStatus;
  /** 首题生成失败时展示的脱敏错误。 */
  firstQuestionErrorMessage?: string;
  /** 提交用户可选方向并生成第一张题目卡片。 */
  onGenerateFirstQuestion?: (direction: string) => void;
  /** 请求主屏幕打开整轮复盘覆盖率确认框。 */
  onRequestSessionReviewCoverage?: () => void;
  /** 请求主屏幕打开当前卡片的删除确认框。 */
  onRequestCardDelete?: (input: {
    /** 待删除卡片 ID。 */
    cardId: string;
    /** 待删除卡片的问题摘要。 */
    questionText: string;
  }) => void;
  onCancelReviewGeneration?: () => void;
  audioPlaybackState?: {
    /** 当前正在播放或暂停的音频片段 ID。 */
    segmentId: string | null;
    /** 当前音频片段播放状态。 */
    status: CardAudioBindingPlaybackState['status'];
    /** 当前音频片段播放进度，取值范围 0 到 1。 */
    progress: number;
  };
  reviewStatus?: ReplayReviewStatus;
  reviewProgress?: SessionReviewProgress;
  /** 当前整轮任务失败时由应用层提供的安全错误信息。 */
  reviewErrorMessage?: string;
  /**
   * 受控整轮结果弹框：undefined 保持内部状态边沿自动弹出；null 抑制显示
   * （帧驱动等确定性渲染场景）；'ready' / 'error' 强制显示对应结果框。
   */
  reviewOutcome?: 'ready' | 'error' | null;
  onUpdateCandidateAnswer?: (
    cardId: string,
    text: string
  ) => void | Promise<void>;
  onResetTranscript?: () => void;
  onUndoSttAppend?: () => void;
  onUpdateSession: (patch: InterviewSessionUpdate) => void;
  onUpdateSessionById?: (
    sessionId: string,
    patch: InterviewSessionUpdate
  ) => void;
  /** Whether interview context panel is enabled - hides MetaEditor when true */
  interviewContextEnabled?: boolean;
  /** 中文：当前卡片的通用 AI 请求控制器。 */
  taskController?: AiTaskRequestController;
  cardsStatus?: ReplayLoadStatus;
  viewMode?: TeleprompterViewMode;
  onViewModeChange?: (mode: TeleprompterViewMode) => void;
  /** 视频 Program 可独占提词器滚动；未传时正常应用不变。 */
  teleprompterScrollDriver?: TeleprompterScrollDriver;
}

import { TEXT } from './interviewReplayDetailText';

export const InterviewReplayDetail = ({
  session,
  overlayViewState,
  isAlwaysOnTop,
  showOverlayWhenEmpty = false,
  pendingSttState = 'idle',
  pendingPartialTranscript = null,
  pendingFinalTranscript = null,
  pendingSttAudioLevel,
  pendingSttSpeechActive,
  pendingSttWindowBufferedSec = 0,
  pendingSttWindowDurationSec = 60,
  pendingSttControlEnabled = true,
  pendingSttControlHint,
  sttBillingSummary = {
    totalAttempts: 0,
    successfulCommits: 0,
    totalSeconds: 0,
  },
  cardQuery,
  onCardQueryChange,
  onOverlayAction,
  onLoadMoreCards,
  onRuntimeAction,
  onTogglePendingStt,
  onExportSession,
  onGenerateSessionReview,
  onRetrySessionNarrative,
  onRetrySessionReview,
  onRestoreCardReview,
  onRestoreSessionReview,
  firstQuestionStatus = 'idle',
  firstQuestionErrorMessage,
  onGenerateFirstQuestion,
  onRequestSessionReviewCoverage,
  onRequestCardDelete,
  onCancelReviewGeneration,
  audioPlaybackState,
  reviewStatus = 'idle',
  reviewProgress,
  reviewErrorMessage,
  reviewOutcome,
  onUpdateCandidateAnswer,
  onResetTranscript,
  onUndoSttAppend,
  onUpdateSession,
  onUpdateSessionById,
  interviewContextEnabled = false,
  taskController,
  cardsStatus,
  viewMode: controlledViewMode,
  onViewModeChange,
  teleprompterScrollDriver,
}: InterviewReplayDetailProps) => {
  useAiRenderLifecycleDiagnostics('interview-replay-detail');
  const [internalViewMode, setInternalViewMode] =
    React.useState<TeleprompterViewMode>('standard');
  /** 仅记录本组件观察到的当前任务结束态，关闭后不污染领域状态。 */
  const [sessionReviewOutcome, setSessionReviewOutcome] = React.useState<
    'ready' | 'error' | null
  >(null);
  /** 受控优先：外部传入 reviewOutcome 时忽略内部状态边沿结果。 */
  const effectiveSessionReviewOutcome =
    reviewOutcome === undefined ? sessionReviewOutcome : reviewOutcome;
  /** 用于识别同一会话从处理中进入成功或失败的状态边沿。 */
  const previousSessionReviewRef = React.useRef({
    sessionId: session?.id,
    status: reviewStatus,
  });
  /** 本组件实际观察到开始生成的会话 ID，用于隔离跨会话结束事件。 */
  const activeSessionReviewIdRef = React.useRef(
    reviewStatus === 'generating' ? session?.id : undefined
  );
  /** 当前会话本轮整轮任务的开始时间，用于跨结束弹框保留耗时。 */
  const sessionReviewStartedAtRef = React.useRef<number | null>(
    reviewStatus === 'generating' ? Date.now() : null
  );
  /** 当前会话最近一轮整轮任务结束时的总耗时秒数。 */
  const sessionReviewElapsedSecondsRef = React.useRef(0);
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;
  const isViewportCapped = viewMode !== 'standard';

  useShortcutActionWiring({
    onTogglePrompterMode: () => {
      const modes: TeleprompterViewMode[] = [
        'standard',
        'teleprompter',
        'focus',
      ];
      const idx = modes.indexOf(viewMode);
      setViewMode(modes[(idx + 1) % modes.length]);
    },
  });

  const showViewToggle = session != null;
  const activeCardId = overlayViewState.cards?.activeCardId ?? null;
  const activeCard = overlayViewState.cards?.all.find(
    card => card.cardId === activeCardId
  );
  /** 当前卡片在已加载列表中的一基序号，仅供复盘评分标题定位。 */
  const activeCardOrder = activeCard
    ? (overlayViewState.cards?.all.findIndex(
        card => card.cardId === activeCard.cardId
      ) ?? -1) + 1
    : 0;
  const activeCardRequestId = activeCard?.cardId;
  /** 单题标题使用的稳定 UI 上下文，不写回领域状态。 */
  const activeCardHeaderContext = React.useMemo(
    () =>
      activeCardRequestId && activeCardOrder > 0
        ? {
            order: activeCardOrder,
            questionTitle: activeCard?.questionText ?? '',
          }
        : undefined,
    [activeCard?.questionText, activeCardOrder, activeCardRequestId]
  );
  const unboundAudioSegments = overlayViewState.unboundAudioSegments ?? [];
  const audioPlaybackStateBySegmentId = React.useMemo(
    () =>
      audioPlaybackState?.segmentId && activeCardRequestId
        ? {
            [audioPlaybackState.segmentId]: {
              status: audioPlaybackState.status,
              progress: audioPlaybackState.progress,
            },
          }
        : undefined,
    [
      activeCardRequestId,
      audioPlaybackState?.progress,
      audioPlaybackState?.segmentId,
      audioPlaybackState?.status,
    ]
  );
  const sessionReview = overlayViewState.sessionReview;
  const interviewerSessionReview = overlayViewState.interviewerSessionReview;
  const isInterviewerMode = overlayViewState.interviewMode === 'interviewer';
  const candidateSessionResult = sessionReview?.result;
  const isCandidateNarrativeError = Boolean(
    !isInterviewerMode &&
      sessionReview?.version === 2 &&
      candidateSessionResult &&
      'contractVersion' in candidateSessionResult &&
      (candidateSessionResult as CandidateSessionReviewReadyContract).report
        .quality.narrativeStatus === 'error'
  );
  const isInterviewerSessionReviewGenerating =
    isInterviewerMode && interviewerSessionReview?.status === 'generating';
  const isSessionReviewGenerating =
    reviewStatus === 'generating' || isInterviewerSessionReviewGenerating;
  const activeCardReviewStatus = isInterviewerMode
    ? activeCard?.interviewerAssessment?.status
    : activeCard?.review?.status;
  const isActiveCardReviewGenerating =
    activeCardReviewStatus === 'generating' ||
    (!isInterviewerMode &&
      activeCard?.review?.attempt?.status === 'generating');
  const visibleReviewProgress = isInterviewerSessionReviewGenerating
    ? {
        phase: 'generating_session' as const,
        completed: overlayViewState.cards?.all.length ?? 0,
        total: overlayViewState.cards?.all.length ?? 0,
      }
    : reviewProgress;
  const sessionReviewButtonText =
    isSessionReviewGenerating && visibleReviewProgress
      ? `${TEXT.header.reviewingSession} ${visibleReviewProgress.completed} / ${visibleReviewProgress.total}`
      : isSessionReviewGenerating
        ? TEXT.header.reviewingSession
        : TEXT.header.reviewSession;
  const showCancelReview = isSessionReviewGenerating;
  const showReviewPanel = Boolean(
    activeCard || session || sessionReview || interviewerSessionReview
  );
  const showCandidateAnswerCard = Boolean(activeCard);
  const showCardReviewCard = Boolean(activeCard);
  const showSessionReviewCard = Boolean(session);

  React.useEffect(() => {
    const previous = previousSessionReviewRef.current;
    if (previous.sessionId !== session?.id) {
      setSessionReviewOutcome(null);
      activeSessionReviewIdRef.current = undefined;
      sessionReviewStartedAtRef.current = null;
      sessionReviewElapsedSecondsRef.current = 0;
    } else if (
      previous.status === 'generating' &&
      activeSessionReviewIdRef.current === session?.id &&
      (reviewStatus === 'ready' || reviewStatus === 'error')
    ) {
      const startedAt = sessionReviewStartedAtRef.current;
      sessionReviewElapsedSecondsRef.current =
        startedAt == null
          ? 0
          : Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      sessionReviewStartedAtRef.current = null;
      setSessionReviewOutcome(reviewStatus);
      activeSessionReviewIdRef.current = undefined;
    } else if (reviewStatus === 'generating') {
      setSessionReviewOutcome(null);
      activeSessionReviewIdRef.current = session?.id;
      if (sessionReviewStartedAtRef.current == null) {
        sessionReviewStartedAtRef.current = Date.now();
        sessionReviewElapsedSecondsRef.current = 0;
      }
    }
    previousSessionReviewRef.current = {
      sessionId: session?.id,
      status: reviewStatus,
    };
  }, [reviewStatus, session?.id]);
  const handleGenerateSessionReview = React.useCallback(() => {
    if (isCandidateNarrativeError && onRetrySessionNarrative) {
      onRetrySessionNarrative();
      return;
    }
    if (!onGenerateSessionReview || isSessionReviewGenerating) {
      return;
    }
    if (onRequestSessionReviewCoverage) {
      onRequestSessionReviewCoverage();
      return;
    }
    onGenerateSessionReview();
  }, [
    isSessionReviewGenerating,
    isCandidateNarrativeError,
    onGenerateSessionReview,
    onRequestSessionReviewCoverage,
    onRetrySessionNarrative,
  ]);

  const handleGenerateActiveCardReview = React.useCallback(() => {
    if (!activeCardRequestId || isActiveCardReviewGenerating) {
      return;
    }
    onOverlayAction({
      type: 'GENERATE_CARD_REVIEW',
      cardId: activeCardRequestId,
      force: true,
    });
  }, [activeCardRequestId, isActiveCardReviewGenerating, onOverlayAction]);

  const handleCancelActiveCardReview = React.useCallback(() => {
    if (!activeCardRequestId) return;
    onOverlayAction({
      type: 'CANCEL_CARD_REVIEW',
      cardId: activeCardRequestId,
    });
  }, [activeCardRequestId, onOverlayAction]);

  const handleCloseReviewOutcome = React.useCallback(() => {
    setSessionReviewOutcome(null);
  }, []);

  const handleRetryReview = React.useCallback(
    (failedPhase?: SessionReviewProgressPhase) => {
      setSessionReviewOutcome(null);
      if (failedPhase && onRetrySessionReview) {
        onRetrySessionReview(failedPhase);
        return;
      }
      onGenerateSessionReview?.();
    },
    [onGenerateSessionReview, onRetrySessionReview]
  );

  React.useEffect(() => {
    if (showViewToggle) {
      window.App.shortcut.setContext({ prompterVisible: true });
      console.debug(
        '[shortcut:context] prompterVisible: true source=view-toggle-mounted'
      );
    }
    return () => {
      window.App.shortcut.setContext({ prompterVisible: false });
      console.debug(
        '[shortcut:context] prompterVisible: false source=view-toggle-unmounted'
      );
    };
  }, [showViewToggle]);

  return (
    <InterviewReplayDetailView
      session={session}
      overlayViewState={overlayViewState}
      taskController={taskController}
      isAlwaysOnTop={isAlwaysOnTop}
      showOverlayWhenEmpty={showOverlayWhenEmpty}
      interviewContextEnabled={interviewContextEnabled}
      cardQuery={cardQuery}
      sttBillingSummary={sttBillingSummary}
      cardsStatus={cardsStatus}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      onCardQueryChange={onCardQueryChange}
      onOverlayAction={onOverlayAction}
      onLoadMoreCards={onLoadMoreCards}
      onExportSession={onExportSession}
      onUpdateSession={onUpdateSession}
      onUpdateCandidateAnswer={onUpdateCandidateAnswer}
      onRequestCardDelete={onRequestCardDelete}
      onCancelReviewGeneration={onCancelReviewGeneration}
      onGenerateFirstQuestion={onGenerateFirstQuestion}
      firstQuestionStatus={firstQuestionStatus}
      firstQuestionErrorMessage={firstQuestionErrorMessage}
      teleprompterScrollDriver={teleprompterScrollDriver}
      activeCard={activeCard}
      activeCardHeaderContext={activeCardHeaderContext}
      unboundAudioSegments={unboundAudioSegments}
      audioPlaybackStateBySegmentId={audioPlaybackStateBySegmentId}
      isInterviewerMode={isInterviewerMode}
      showReviewPanel={showReviewPanel}
      showCandidateAnswerCard={showCandidateAnswerCard}
      showCardReviewCard={showCardReviewCard}
      showSessionReviewCard={showSessionReviewCard}
      sessionReviewButtonText={sessionReviewButtonText}
      showCancelReview={showCancelReview}
      isSessionReviewGenerating={isSessionReviewGenerating}
      visibleReviewProgress={visibleReviewProgress}
      sessionReviewOutcome={effectiveSessionReviewOutcome}
      sessionReviewElapsedSeconds={sessionReviewElapsedSecondsRef.current}
      reviewErrorMessage={reviewErrorMessage}
      sessionReview={sessionReview}
      interviewerSessionReview={interviewerSessionReview}
      cardReviewAction={{
        visible: Boolean(activeCard),
        isGenerating: isActiveCardReviewGenerating,
        onGenerate: handleGenerateActiveCardReview,
        onCancel: handleCancelActiveCardReview,
      }}
      sessionReviewAction={{
        visible: Boolean(session),
        isGenerating: isSessionReviewGenerating,
        isCandidateNarrativeError,
        canGeneratePrimary:
          Boolean(onGenerateSessionReview) && !isSessionReviewGenerating,
        canGenerateSecondary:
          !isSessionReviewGenerating &&
          (isCandidateNarrativeError
            ? Boolean(onRetrySessionNarrative)
            : Boolean(onGenerateSessionReview)),
        onGenerate: handleGenerateSessionReview,
      }}
      onCloseReviewOutcome={handleCloseReviewOutcome}
      onRetryReview={handleRetryReview}
      onRestoreCardReview={onRestoreCardReview}
      onRestoreSessionReview={onRestoreSessionReview}
    />
  );
};
