import { createI18nTextProxy } from 'i18n/proxyText';
import { MessageSquareText } from 'lucide-react';
import { useMemo, useRef } from 'react';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { ReplayLoadStatus } from 'renderer/application/types/InterviewReplayTypes';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import { buildQaTelemetryGroupId } from 'renderer/domain/ai/qaTelemetryGroup';
import { LocalModelDownloadStatus } from 'renderer/features/localModels/LocalModelDownloadStatus.container';
import { StatusBar } from 'renderer/shared/ui';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { SttServiceExecutionKind } from 'shared/stt/providerCapabilities';
import { toAiAnswerStateView } from '../../../application/flows/ai/aiTaskAnswerView';
import type { AiTaskRequestController } from '../../../application/flows/ai/aiTaskRequestController';
import type { AiAnswerState } from '../../../domain/ai/contracts';
import { useAiTaskRequestState } from '../../../hooks/useAiTaskRequestState';
import { AiTaskAnswerArea } from './AnswerArea';
import { PendingQuestionPanel } from './PendingQuestionPanel';
import type { TeleprompterViewMode } from './answerArea/teleprompter/TeleprompterViewToggle';
import { CardViewport } from './interviewOverlay/CardViewport';
import { InterviewOverlayQuestionRegion } from './interviewOverlay/InterviewOverlayQuestionRegion';
import {
  buildOverlayModel,
  toAnswerPayload,
} from './interviewOverlay/InterviewOverlayStates';
import type { ReplayCardCopyAnswer } from './interviewOverlay/cardActions';
import { useInterviewOverlayCards } from './interviewOverlay/useInterviewOverlayCards';
import { useInterviewOverlayHandlers } from './interviewOverlay/useInterviewOverlayHandlers';
import type { InterviewSurfaceVariant } from './interviewSurface';
import { PENDING_QUESTION_PANEL_TEXT } from './pendingQuestionPanel/pendingQuestionPanelText';
import { STT_CAPTURE_PANEL_TEXT } from './pendingQuestionPanel/sttCapturePanelText';

export type MicState = 'idle' | 'capturing' | 'error';
export type STTState = 'idle' | 'capturing' | 'error';

export interface InterviewOverlayProps {
  viewState: InterviewViewState;
  selectedSessionId?: string | null;
  isAlwaysOnTop: boolean;
  sttAudioLevel?: number;
  sttSpeechActive?: boolean;
  cardViewportAutoFocus?: boolean;
  showStatusBar?: boolean;
  showMissingAnswerError?: boolean;
  showPendingQuestionPanel?: boolean;
  viewMode?: TeleprompterViewMode;
  /** 内容自然排版交给所属 QA 容器滚动，或填满独立覆盖层内部滚动。 */
  contentScrollMode?: 'contained' | 'page';
  /** 中文：当前冻结 STT Service 执行形态，决定待提交面板展示方式。 */
  sttExecutionKind?: SttServiceExecutionKind | null;
  /** 本机音频采集是否开启；透传给待提交面板工具栏展示。 */
  localAudioCaptureEnabled?: boolean;
  /** 采集中是否检测到本机音频输入；驱动工具栏状态标签。 */
  localAudioInputDetected?: boolean;
  /** 中文：统一 action 入口；待提问提交可用 false 表示可恢复失败。 */
  onUserAction: (action: InterviewUserAction) => unknown;
  onLoadMoreCards?: () => void;
  /** 中文：当前 QA 请求的通用生命周期控制器；结果正文由同作用域 Store 提供。 */
  taskController?: AiTaskRequestController;
  cardsStatus?: ReplayLoadStatus;
  /** 问题文本上方的可选辅助内容；复盘详情用于放置问题音频证据。 */
  questionAudioEvidence?: React.ReactNode;
  /** 无卡片时嵌入现有空态卡片的可选操作内容。 */
  emptyStateContent?: React.ReactNode;
  /** 中文：当前 QA 内容使用的视觉表面；默认保留独立覆盖层外观。 */
  surfaceVariant?: InterviewSurfaceVariant;
  /** 请求主屏幕展示当前卡片的删除确认框。 */
  onRequestCardDelete?: (input: {
    cardId: string;
    questionText: string;
  }) => void;
}

const INTERVIEW_OVERLAY_TEXT_FALLBACK = {
  cardSwitch: {
    timeline: 'Card timeline',
    timelinePosition: '{current} / {total}',
    timelinePreview: 'Preview {index}',
    viewport: 'Card viewport',
  },
  empty: {
    title: 'No cards yet.',
    detail: 'Start by entering a question and generating an answer.',
    hint: 'Click Generate Answer to create the first card.',
    qaTitle: '从第一个问题开始',
    qaDetail: '在下方输入或粘贴问题并发送，回答卡片会显示在这里。',
  },
  answerMissing: {
    label: 'Answer unavailable.',
    detail: 'This card has no saved answer yet.',
  },
};

const TEXT = createI18nTextProxy(
  'interview',
  'overlay',
  INTERVIEW_OVERLAY_TEXT_FALLBACK
);

export function InterviewOverlay({
  viewState,
  selectedSessionId = null,
  isAlwaysOnTop,
  sttAudioLevel = 0,
  sttSpeechActive = true,
  cardViewportAutoFocus = false,
  showStatusBar = true,
  showMissingAnswerError = false,
  showPendingQuestionPanel = true,
  viewMode = 'standard',
  contentScrollMode = 'contained',
  sttExecutionKind,
  localAudioCaptureEnabled = false,
  localAudioInputDetected = false,
  onUserAction,
  onLoadMoreCards,
  taskController,
  cardsStatus,
  questionAudioEvidence,
  emptyStateContent,
  onRequestCardDelete,
  surfaceVariant = 'default',
}: InterviewOverlayProps) {
  useAiRenderLifecycleDiagnostics('interview-overlay');
  // 中文：父级只订阅通用生命周期；流式正文由当前答案叶子订阅公共快照。
  const requestState = useAiTaskRequestState(taskController);
  const taskControllerAiState = toAiAnswerStateView(
    requestState,
    taskController?.getPresentationSnapshot()
  );
  const cards = viewState.cards?.all ?? [];
  const isQaCard = surfaceVariant === 'qa-card';
  /** 中文：在编排器暂未绑定的首帧，仅从当前卡片的低频生命周期表恢复状态。 */
  const activeCardIdHint =
    viewState.cards?.activeCardId ?? cards[cards.length - 1]?.cardId ?? null;
  const taskStateByCardId = viewState.taskStateByCardId;
  const currentCardTaskState = activeCardIdHint
    ? taskStateByCardId?.get(activeCardIdHint)
    : undefined;
  /** 中文：控制器有绑定请求时优先使用它，否则使用当前卡片的低频兼容投影。 */
  const aiState =
    taskController && requestState.status !== 'idle'
      ? taskControllerAiState
      : (currentCardTaskState ?? null);
  const aiRequestId = taskController?.getCurrentRequestId();
  const aiPresentationScope: AiTaskPresentationScope | null =
    taskController?.getCurrentPresentationScope() ?? null;
  const aiStateAnswer =
    aiState?.status === 'completed' || aiState?.status === 'stopped'
      ? aiState.answer
      : undefined;

  const overlayModel = buildOverlayModel(viewState, aiState);
  const {
    activeCardIndex,
    cardCount,
    totalCount,
    isSingleCard,
    activeQuestionText,
    activeCardId,
    activeAnswer,
    timelineItems,
    handleQuestionChange,
    handleSelectCardByIndex,
  } = useInterviewOverlayCards({
    viewState,
    onUserAction,
    aiState,
    taskStateByCardId,
  });
  const requestCardId =
    aiState?.status !== 'idle' ? aiState?.cardId : undefined;
  const hasActiveRequest = Boolean(requestCardId);
  const isRequestCard = requestCardId ? requestCardId === activeCardId : true;

  const aiStatus = aiState?.status ?? 'idle';
  const isAiAwaiting = aiStatus === 'requesting' || aiStatus === 'streaming';
  const qaTelemetryGroupId =
    requestCardId && aiRequestId
      ? buildQaTelemetryGroupId({
          cardId: requestCardId,
          sessionId: selectedSessionId,
          requestId: aiRequestId,
        })
      : undefined;

  const streamState =
    isAiAwaiting && isRequestCard
      ? aiState?.status === 'streaming'
        ? aiState.stream
        : undefined
      : undefined;
  const requestInputImages =
    aiState && aiState.status !== 'idle' ? aiState.inputImages : undefined;
  const streamAnswerPreview = toAnswerPayload(
    streamState?.partialAnswer
      ? {
          ...streamState.partialAnswer,
          ...(requestInputImages ? { inputImages: requestInputImages } : {}),
        }
      : undefined
  );
  const liveDoneAnswer =
    isRequestCard &&
    (aiState?.status === 'completed' || aiState?.status === 'stopped')
      ? toAnswerPayload(
          (() => {
            const doneAnswer = aiStateAnswer as
              | (typeof aiStateAnswer & { inputImages?: string[] })
              | undefined;
            if (!doneAnswer) {
              return undefined;
            }
            return requestInputImages && !doneAnswer.inputImages
              ? { ...doneAnswer, inputImages: requestInputImages }
              : doneAnswer;
          })()
        )
      : undefined;
  const resolvedAnswer =
    hasActiveRequest && isRequestCard
      ? (streamAnswerPreview ?? liveDoneAnswer)
      : activeAnswer;
  const activeCardForActions = activeCardId
    ? viewState.cards?.all.find(card => card.cardId === activeCardId)
    : undefined;
  const actionAnswerCandidate = resolvedAnswer ?? activeCardForActions?.answer;
  /**
   * 中文：保存本次请求开始前的卡片答案；QA 流式期间不跟随高频 ViewModel 重建，
   * 请求结束后再切换到最新答案，避免问题区被流式答案引用击穿。
   */
  const actionAnswerSnapshotRef = useRef<{
    /** 中文：快照所属卡片 ID。 */
    cardId: string | null;
    /** 中文：卡片菜单复制使用的答案，不承担实时答案展示。 */
    answer: ReplayCardCopyAnswer | null | undefined;
  }>({ cardId: null, answer: undefined });
  const actionCardId = activeCardForActions?.cardId ?? null;
  if (
    actionAnswerSnapshotRef.current.cardId !== actionCardId ||
    !isAiAwaiting
  ) {
    actionAnswerSnapshotRef.current = {
      cardId: actionCardId,
      answer: actionAnswerCandidate,
    };
  }
  const answerForActions = actionAnswerSnapshotRef.current.answer;
  const hasAnswer = Boolean(resolvedAnswer);

  // Determine AI status for display
  const isAiDone = aiState
    ? aiState.status === 'completed' || aiState.status === 'stopped'
    : false;
  const isAiError = aiState?.status === 'failed';

  const showMissingAnswer =
    showMissingAnswerError &&
    !hasAnswer &&
    !(isAiAwaiting && isRequestCard) &&
    !isAiDone;

  const cardAiState: AiAnswerState['status'] =
    isAiAwaiting && isRequestCard
      ? 'requesting'
      : isAiError && isRequestCard
        ? 'failed'
        : showMissingAnswer
          ? 'failed'
          : resolvedAnswer
            ? 'completed'
            : 'idle';
  const {
    handleGenerateAnswer,
    handleStopAnswer,
    handlePendingGetAnswer,
    handlePendingQuestionChange,
    handlePendingQuestionClear,
    handlePendingUndo,
    handlePendingResetTranscript,
  } = useInterviewOverlayHandlers({
    activeCardId,
    activeQuestionText,
    pendingSource: viewState.pendingQuestion?.source,
    pendingQuestionTimestamp: viewState.pendingQuestion?.timestamp,
    interviewMode: viewState.interviewMode ?? 'interviewee',
    onUserAction,
  });
  const handlePendingCommitWindow = () => {
    onUserAction({ type: 'STT_WINDOW_COMMIT' });
  };
  const handlePendingPreview = (input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => {
    if (input?.mode === undefined && input?.startSeconds === undefined) {
      onUserAction({ type: 'STT_WINDOW_PREVIEW' });
      return;
    }
    onUserAction({
      type: 'STT_WINDOW_PREVIEW',
      mode: input?.mode,
      startSeconds: input?.startSeconds,
    });
  };
  const handlePendingDebugRefine = () => {
    onUserAction({ type: 'STT_WINDOW_DEBUG_REFINE' });
  };
  const handlePendingToggleStt = () => {
    onUserAction({
      type: viewState.stt.status === 'listening' ? 'STT_STOP' : 'STT_START',
    });
  };
  const shouldShowEmptyState = cardCount === 0;
  const isFocusedEmptyState =
    shouldShowEmptyState && Boolean(emptyStateContent);
  const answerError = showMissingAnswer ? TEXT.answerMissing : null;
  const isInterviewerMode = viewState.interviewMode === 'interviewer';
  const isInterviewerMissingActiveCard = isInterviewerMode && !activeCardId;
  const timelineItemsWithPreview = useMemo(() => {
    const allCards = viewState.cards?.all ?? [];
    const questionByCardId = new Map<string, string>();
    for (const card of allCards) {
      const preview = card.questionText.trim();
      if (preview) {
        questionByCardId.set(card.cardId, preview);
      }
    }
    return timelineItems.map(item => ({
      ...item,
      questionPreview: questionByCardId.get(item.cardId),
    }));
  }, [timelineItems, viewState.cards]);

  return (
    <section
      data-interview-overlay-surface={surfaceVariant}
      className={[
        'flex w-full flex-col gap-2.5',
        contentScrollMode === 'contained' ? 'h-full' : '',
        isFocusedEmptyState || isQaCard ? '' : 'rounded-2xl backdrop-blur',
        isFocusedEmptyState || isQaCard ? '' : UI_SURFACE.surface1,
        isFocusedEmptyState || isQaCard
          ? ''
          : 'ring-1 ring-[var(--ui-border)] shadow-[var(--ui-panel-shadow)]',
      ].join(' ')}
    >
      {showPendingQuestionPanel ? (
        <PendingQuestionPanel
          pendingQuestion={viewState.pendingQuestion}
          selectedSessionId={selectedSessionId}
          sttState={overlayModel.sttState}
          sttExecutionKind={sttExecutionKind}
          localAudioCaptureEnabled={localAudioCaptureEnabled}
          localAudioInputDetected={localAudioInputDetected}
          partialTranscript={viewState.stt.partialText ?? null}
          finalTranscript={viewState.stt.finalText ?? null}
          sttAudioLevel={sttAudioLevel}
          sttSpeechActive={sttSpeechActive}
          sttWindowBufferedSec={viewState.stt.windowBufferedSec ?? 0}
          sttWindowDurationSec={viewState.stt.windowDurationSec ?? 60}
          sttCommitInFlight={viewState.stt.commitInFlight ?? false}
          sttCommitFailed={viewState.stt.commitFailed ?? false}
          sttPreviewError={
            viewState.stt.status === 'listening' &&
            viewState.status === 'retryable_error'
              ? STT_CAPTURE_PANEL_TEXT.previewErrorRetryable
              : null
          }
          onChange={handlePendingQuestionChange}
          onGetAnswer={handlePendingGetAnswer}
          modeLabel={
            isInterviewerMode
              ? PENDING_QUESTION_PANEL_TEXT.editor.candidateAnswerDraftLabel
              : undefined
          }
          helperText={
            isInterviewerMissingActiveCard
              ? PENDING_QUESTION_PANEL_TEXT.editor.missingActiveCardHint
              : undefined
          }
          sendLabel={
            isInterviewerMode
              ? PENDING_QUESTION_PANEL_TEXT.actions.submitForAssessment
              : undefined
          }
          submitDisabled={isInterviewerMissingActiveCard}
          onCommitWindow={handlePendingCommitWindow}
          onPreviewAudio={handlePendingPreview}
          onDebugRefineNow={handlePendingDebugRefine}
          onToggleStt={handlePendingToggleStt}
          onOverwrite={handlePendingQuestionChange}
          onMerge={handlePendingQuestionChange}
          onClear={handlePendingQuestionClear}
          onUndo={handlePendingUndo}
          onResetTranscript={handlePendingResetTranscript}
        />
      ) : null}
      <div
        className={[
          contentScrollMode === 'contained' ? 'flex-1' : '',
          isFocusedEmptyState || isQaCard
            ? ''
            : ['rounded-xl', UI_SURFACE.surface1].join(' '),
        ].join(' ')}
      >
        {shouldShowEmptyState ? (
          <div
            data-interview-empty-state
            className={[
              'flex h-full min-h-56 flex-col justify-center',
              isFocusedEmptyState
                ? 'px-5 py-12'
                : isQaCard
                  ? 'gap-3 px-5 py-10 text-center'
                  : 'gap-2 rounded-xl p-6 text-center',
              isFocusedEmptyState || isQaCard ? '' : UI_SURFACE.surface2,
              isFocusedEmptyState || isQaCard ? '' : UI_SURFACE.ring,
            ].join(' ')}
          >
            {emptyStateContent ? (
              <div className="w-full text-left">{emptyStateContent}</div>
            ) : isQaCard ? (
              <>
                <MessageSquareText
                  className="mx-auto h-9 w-9 text-[var(--ui-text-subtle)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p
                  className={`select-text text-base font-semibold ${UI_SURFACE.textPrimary}`}
                >
                  {TEXT.empty.qaTitle}
                </p>
                <p
                  className={`select-text text-sm leading-6 ${UI_SURFACE.textMuted}`}
                >
                  {TEXT.empty.qaDetail}
                </p>
              </>
            ) : (
              <>
                <p
                  className={`select-text text-sm font-semibold ${UI_SURFACE.textPrimary}`}
                >
                  {TEXT.empty.title}
                </p>
                <p className={`select-text text-xs ${UI_SURFACE.textMuted}`}>
                  {TEXT.empty.detail}
                </p>
                <p className={`select-text text-xs ${UI_SURFACE.textMuted}`}>
                  {TEXT.empty.hint}
                </p>
              </>
            )}
          </div>
        ) : (
          <CardViewport
            activeCardIndex={activeCardIndex}
            cardCount={cardCount}
            totalCount={totalCount}
            isSingleCard={isSingleCard}
            timelineItems={timelineItemsWithPreview}
            cardViewportAutoFocus={cardViewportAutoFocus}
            onSelectCardIndex={handleSelectCardByIndex}
            onLoadMoreCards={onLoadMoreCards}
            timelineLabel={TEXT.cardSwitch.timeline}
            timelinePositionLabel={TEXT.cardSwitch.timelinePosition}
            timelinePreviewLabel={TEXT.cardSwitch.timelinePreview}
            viewportLabel={TEXT.cardSwitch.viewport}
            viewMode={viewMode}
            contentScrollMode={contentScrollMode}
            cardsStatus={cardsStatus}
            surfaceVariant={surfaceVariant}
          >
            <InterviewOverlayQuestionRegion
              finalizedQuestion={activeQuestionText}
              onQuestionChange={handleQuestionChange}
              onGenerateAnswer={handleGenerateAnswer}
              onStopAnswer={handleStopAnswer}
              isAwaiting={overlayModel.isAwaiting}
              audioEvidence={questionAudioEvidence}
              viewMode={viewMode}
              cardId={activeCardForActions?.cardId}
              cardQuestionText={activeCardForActions?.questionText}
              answerForActions={answerForActions}
              reviewStatus={
                isInterviewerMode
                  ? activeCardForActions?.interviewerAssessment?.status
                  : activeCardForActions?.review?.status
              }
              reviewActionKind={isInterviewerMode ? 'assessment' : 'review'}
              onUserAction={onUserAction}
              onRequestCardDelete={onRequestCardDelete}
              surfaceVariant={surfaceVariant}
            />
            <AiTaskAnswerArea
              aiStatus={cardAiState}
              answer={resolvedAnswer}
              persistenceFailed={
                (aiState?.status === 'completed' ||
                  aiState?.status === 'stopped') &&
                aiState.persistenceStatus === 'failed'
              }
              streamState={streamState}
              presentationScope={aiPresentationScope}
              telemetryGroupId={qaTelemetryGroupId}
              errorLabel={answerError?.label}
              errorDetail={answerError?.detail}
              viewMode={viewMode}
              surfaceVariant={surfaceVariant}
            />
          </CardViewport>
        )}
      </div>
      {showStatusBar ? (
        <StatusBar
          micState={overlayModel.micState}
          sttState={overlayModel.sttState}
          micErrorMessage={overlayModel.micErrorMessage}
          sttErrorMessage={overlayModel.sttErrorMessage}
          afterLongTermMemoryStatus={<LocalModelDownloadStatus />}
        />
      ) : null}
    </section>
  );
}
