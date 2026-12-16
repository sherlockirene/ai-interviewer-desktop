import { useMemo } from 'react';
import type {
  CardViewModel,
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  InterviewerFirstQuestionStatus,
  ReplayLoadStatus,
  SessionReviewProgress,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import { InterviewReplayCardSearch } from 'renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayCardSearch';
import { InterviewReplayEmptyState } from 'renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayEmptyState';
import { InterviewReplayMetaEditor } from 'renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type {
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import type { AiTaskRequestController } from '../../../application/flows/ai/aiTaskRequestController';
import { InterviewReplayOverlaySection } from './InterviewReplayOverlaySection';
import {
  type AudioPlaybackStateBySegmentId,
  InterviewReplayReviewSections,
  type ReviewCardHeaderContext,
} from './InterviewReplayReviewSections';
import { SttBillingDisplay, type SttBillingSummary } from './SttBillingDisplay';
import type { TeleprompterScrollDriver } from './answerArea/teleprompter/TeleprompterPanel';
import {
  type TeleprompterViewMode,
  TeleprompterViewToggle,
} from './answerArea/teleprompter/TeleprompterViewToggle';
import { TEXT } from './interviewReplayDetailText';
import { InterviewerFirstQuestionComposer } from './interviewerReview/InterviewerFirstQuestionComposer';
import { isEmptyQaSessionLayout } from './isEmptyQaSessionLayout';
import { ReplayCardAudioEvidence } from './replayReview/ReplayCardAudioEvidence';

const DETAIL_CONTENT_CARD_CLASS = [
  'rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-3 py-3',
  'shadow-sm shadow-[var(--ui-panel-shadow)]',
].join(' ');

export interface InterviewReplayDetailViewProps {
  session: InterviewSession | null;
  overlayViewState: InterviewViewState;
  /** 中文：当前卡片的 AI 状态编排器；仅交给问答叶子订阅。 */
  /** 中文：当前卡片的通用 AI 请求控制器。 */
  taskController?: AiTaskRequestController;
  isAlwaysOnTop: boolean;
  showOverlayWhenEmpty: boolean;
  interviewContextEnabled: boolean;
  cardQuery: string;
  sttBillingSummary: SttBillingSummary;
  cardsStatus?: ReplayLoadStatus;
  viewMode: TeleprompterViewMode;
  onViewModeChange: (mode: TeleprompterViewMode) => void;
  onCardQueryChange: (value: string) => void;
  onOverlayAction: (action: InterviewUserAction) => void;
  onLoadMoreCards?: () => void;
  onExportSession?: () => void;
  onUpdateSession: (patch: InterviewSessionUpdate) => void;
  onUpdateCandidateAnswer?: (
    cardId: string,
    text: string
  ) => void | Promise<void>;
  onRequestCardDelete?: (input: {
    cardId: string;
    questionText: string;
  }) => void;
  onCancelReviewGeneration?: () => void;
  onGenerateFirstQuestion?: (direction: string) => void;
  firstQuestionStatus: InterviewerFirstQuestionStatus;
  firstQuestionErrorMessage?: string;
  teleprompterScrollDriver?: TeleprompterScrollDriver;
  activeCard?: CardViewModel;
  activeCardHeaderContext?: ReviewCardHeaderContext;
  unboundAudioSegments: NonNullable<InterviewViewState['unboundAudioSegments']>;
  audioPlaybackStateBySegmentId?: AudioPlaybackStateBySegmentId;
  isInterviewerMode: boolean;
  showReviewPanel: boolean;
  showCandidateAnswerCard: boolean;
  showCardReviewCard: boolean;
  showSessionReviewCard: boolean;
  sessionReviewButtonText: string;
  showCancelReview: boolean;
  isSessionReviewGenerating: boolean;
  visibleReviewProgress?: SessionReviewProgress;
  sessionReviewOutcome: 'ready' | 'error' | null;
  sessionReviewElapsedSeconds: number;
  reviewErrorMessage?: string;
  sessionReview: InterviewViewState['sessionReview'];
  interviewerSessionReview: InterviewViewState['interviewerSessionReview'];
  cardReviewAction: {
    visible: boolean;
    isGenerating: boolean;
    onGenerate: () => void;
    onCancel: () => void;
  };
  sessionReviewAction: {
    visible: boolean;
    isGenerating: boolean;
    isCandidateNarrativeError: boolean;
    canGeneratePrimary: boolean;
    canGenerateSecondary: boolean;
    onGenerate: () => void;
  };
  onCloseReviewOutcome: () => void;
  onRetryReview: (phase?: SessionReviewProgressPhase) => void;
  /** 恢复单卡失败尝试；有旧结果时保留旧结果，没有时返回空态。 */
  onRestoreCardReview?: (cardId: string) => void;
  /** 恢复整轮失败尝试；有旧报告时保留旧报告，没有时返回空态。 */
  onRestoreSessionReview?: () => void;
}

/** 复盘详情无状态页面：只消费 ViewState 和稳定回调。 */
export const InterviewReplayDetailView = ({
  session,
  overlayViewState,
  taskController,
  isAlwaysOnTop,
  showOverlayWhenEmpty,
  interviewContextEnabled,
  cardQuery,
  sttBillingSummary,
  cardsStatus,
  viewMode,
  onViewModeChange,
  onCardQueryChange,
  onOverlayAction,
  onLoadMoreCards,
  onExportSession,
  onUpdateSession,
  onUpdateCandidateAnswer,
  onRequestCardDelete,
  onCancelReviewGeneration,
  onGenerateFirstQuestion,
  firstQuestionStatus,
  firstQuestionErrorMessage,
  teleprompterScrollDriver,
  activeCard,
  activeCardHeaderContext,
  unboundAudioSegments,
  audioPlaybackStateBySegmentId,
  isInterviewerMode,
  showReviewPanel,
  showCandidateAnswerCard,
  showCardReviewCard,
  showSessionReviewCard,
  sessionReviewButtonText,
  showCancelReview,
  isSessionReviewGenerating,
  visibleReviewProgress,
  sessionReviewOutcome,
  sessionReviewElapsedSeconds,
  reviewErrorMessage,
  sessionReview,
  interviewerSessionReview,
  cardReviewAction,
  sessionReviewAction,
  onCloseReviewOutcome,
  onRetryReview,
  onRestoreCardReview,
  onRestoreSessionReview,
}: InterviewReplayDetailViewProps) => {
  useAiRenderLifecycleDiagnostics('interview-replay-detail-view');
  const hasQaCards =
    (overlayViewState.cards?.all.length ?? 0) > 0 ||
    (overlayViewState.cards?.totalCount ?? 0) > 0;
  const hasReviewArtifacts = Boolean(
    activeCard?.review ||
      activeCard?.interviewerAssessment ||
      sessionReview ||
      interviewerSessionReview ||
      isSessionReviewGenerating ||
      visibleReviewProgress ||
      sessionReviewOutcome ||
      reviewErrorMessage
  );
  const showReviewSections = hasQaCards || hasReviewArtifacts;
  const showReplayControls =
    showReviewSections ||
    Boolean(cardQuery.trim()) ||
    cardsStatus === 'loading' ||
    cardsStatus === 'error';
  const isEmptyQaState = Boolean(
    session &&
      isEmptyQaSessionLayout({
        cards: overlayViewState.cards,
        cardQuery,
        cardsStatus,
        hasReviewArtifacts,
      })
  );
  /** 中文：问题音频证据只依赖两个槽位数组；避免卡片外层快照重建时击穿下游 memo。 */
  const stableQuestionAudioBindings = useMemo(() => {
    if (!activeCard?.audioBindings) {
      return undefined;
    }
    return {
      questionSource: activeCard.audioBindings.questionSource,
      candidateAnswerSource: activeCard.audioBindings.candidateAnswerSource,
    };
  }, [
    activeCard?.audioBindings?.candidateAnswerSource,
    activeCard?.audioBindings?.questionSource,
  ]);
  const activeCardIdForAudio = activeCard?.cardId;
  /** 中文：复用问题音频证据节点；QA 增量只更新答案区，不重建该节点。 */
  const questionAudioEvidence = useMemo(() => {
    if (!activeCardIdForAudio) {
      return null;
    }
    return (
      <ReplayCardAudioEvidence
        key={activeCardIdForAudio}
        cardId={activeCardIdForAudio}
        bindings={stableQuestionAudioBindings}
        slot="questionSource"
        compact
        playbackStateBySegmentId={audioPlaybackStateBySegmentId}
        sttStatus={overlayViewState.stt.status}
        transcriptionState={overlayViewState.boundAudioTranscription}
        onOverlayAction={onOverlayAction}
      />
    );
  }, [
    activeCardIdForAudio,
    audioPlaybackStateBySegmentId,
    onOverlayAction,
    overlayViewState.boundAudioTranscription,
    overlayViewState.stt.status,
    stableQuestionAudioBindings,
  ]);

  if (!session && !showOverlayWhenEmpty) {
    return (
      <InterviewReplayEmptyState
        title={TEXT.placeholder.title}
        detail={TEXT.placeholder.detail}
      />
    );
  }

  return (
    <section
      className={[
        'relative flex w-full flex-col px-3 pt-3',
        isEmptyQaState ? 'min-h-0 flex-1' : '',
      ].join(' ')}
    >
      <div
        data-testid="replay-scroll-area"
        className={[
          'flex min-h-0 flex-col px-1 pb-3',
          isEmptyQaState ? 'flex-1' : '',
        ].join(' ')}
        style={{ overscrollBehavior: 'contain' }}
      >
        {session ? (
          <div
            className={[
              'flex flex-col gap-3',
              isEmptyQaState ? 'min-h-0 flex-1' : '',
            ].join(' ')}
          >
            {!interviewContextEnabled && (
              <InterviewReplayMetaEditor
                session={session}
                text={{ header: TEXT.header, form: TEXT.form }}
                onExportSession={onExportSession}
                onUpdateSession={onUpdateSession}
              />
            )}
            <div
              data-testid="replay-qa-scroll-scope"
              className={[
                'flex min-w-0 flex-col gap-3',
                isEmptyQaState ? 'min-h-0 flex-1' : '',
              ].join(' ')}
            >
              {showReplayControls ? (
                <div
                  data-testid="replay-action-bar"
                  className={[
                    'sticky top-0 z-10 -mx-1 flex items-center gap-2 px-1 py-1',
                    'bg-[color-mix(in_srgb,var(--ui-surface-base)_94%,transparent)] backdrop-blur-sm',
                  ].join(' ')}
                >
                  <div
                    data-testid="replay-search-slot"
                    className="replay-toolbar-search-slot min-w-0 flex-1 max-w-[min(58vw,52rem)]"
                  >
                    <InterviewReplayCardSearch
                      query={cardQuery}
                      label={TEXT.search.label}
                      placeholder={TEXT.search.placeholder}
                      onChange={onCardQueryChange}
                    />
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    <SttBillingDisplay summary={sttBillingSummary} />
                    <TeleprompterViewToggle
                      viewMode={viewMode}
                      onViewModeChange={onViewModeChange}
                    />
                    <button
                      type="button"
                      data-replay-export-action
                      onClick={onExportSession}
                      disabled={!onExportSession}
                      className={[
                        'h-8 rounded-lg px-3 text-xs font-medium transition-colors',
                        UI_SURFACE.textSecondary,
                        'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
                        'disabled:opacity-50',
                      ].join(' ')}
                    >
                      {TEXT.header.export}
                    </button>
                    <button
                      type="button"
                      data-session-review-primary-action
                      onClick={sessionReviewAction.onGenerate}
                      disabled={!sessionReviewAction.canGeneratePrimary}
                      className={[
                        'h-8 rounded-lg px-3 text-xs font-semibold transition-colors',
                        'bg-[var(--ui-action)] text-[var(--ui-action-foreground)]',
                        'hover:bg-[var(--ui-action-hover)]',
                        'disabled:opacity-50',
                      ].join(' ')}
                    >
                      {sessionReviewButtonText}
                    </button>
                    {showCancelReview ? (
                      <button
                        type="button"
                        data-session-review-cancel-action
                        onClick={onCancelReviewGeneration}
                        disabled={!onCancelReviewGeneration}
                        className={[
                          'h-8 rounded-lg px-3 text-xs font-medium transition-colors',
                          UI_SURFACE.textSecondary,
                          'hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
                          'disabled:opacity-50',
                        ].join(' ')}
                      >
                        {TEXT.header.cancelReview}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <section
                data-replay-answer-card
                data-replay-empty-canvas={isEmptyQaState ? 'true' : undefined}
                className={[
                  isEmptyQaState
                    ? 'flex min-h-0 flex-1 flex-col'
                    : DETAIL_CONTENT_CARD_CLASS,
                ].join(' ')}
              >
                <div
                  data-replay-overlay-viewport
                  className={[
                    isEmptyQaState
                      ? 'min-h-0 flex-1 overflow-hidden'
                      : viewMode === 'standard'
                        ? 'h-auto max-h-[min(44rem,calc(100vh-10rem))] overflow-y-auto custom-scrollbar minimal'
                        : 'h-auto max-h-[min(48rem,calc(100vh-7rem))] overflow-hidden',
                  ].join(' ')}
                >
                  <InterviewReplayOverlaySection
                    overlayViewState={overlayViewState}
                    selectedSessionId={session?.id ?? null}
                    taskController={taskController}
                    isAlwaysOnTop={isAlwaysOnTop}
                    onOverlayAction={onOverlayAction}
                    onRequestCardDelete={onRequestCardDelete}
                    onLoadMoreCards={onLoadMoreCards}
                    viewMode={viewMode}
                    contentScrollMode={
                      viewMode === 'standard' && !isEmptyQaState
                        ? 'page'
                        : 'contained'
                    }
                    adaptiveHeight={viewMode !== 'standard' && !isEmptyQaState}
                    onViewModeChange={onViewModeChange}
                    showViewToggle={false}
                    cardsStatus={cardsStatus}
                    teleprompterScrollDriver={teleprompterScrollDriver}
                    emptyStateContent={
                      isInterviewerMode &&
                      (overlayViewState.cards?.totalCount ?? 0) === 0 &&
                      (overlayViewState.cards?.all.length ?? 0) === 0 &&
                      onGenerateFirstQuestion ? (
                        <InterviewerFirstQuestionComposer
                          status={firstQuestionStatus}
                          errorMessage={firstQuestionErrorMessage}
                          text={TEXT.firstQuestion}
                          onGenerate={onGenerateFirstQuestion}
                        />
                      ) : undefined
                    }
                    questionAudioEvidence={questionAudioEvidence}
                  />
                </div>
              </section>
            </div>
            {showReviewSections ? (
              <InterviewReplayReviewSections
                session={session}
                activeCardId={activeCard?.cardId}
                activeCardAudioBindings={activeCard?.audioBindings}
                candidateAnswerText={activeCard?.candidateAnswerText}
                cardReview={activeCard?.review}
                interviewerAssessment={activeCard?.interviewerAssessment}
                nextQuestionDraft={activeCard?.nextQuestionDraft}
                activeCardHeaderContext={activeCardHeaderContext}
                unboundAudioSegments={unboundAudioSegments}
                audioPlaybackStateBySegmentId={audioPlaybackStateBySegmentId}
                sttStatus={overlayViewState.stt.status}
                boundAudioTranscription={
                  overlayViewState.boundAudioTranscription
                }
                isInterviewerMode={isInterviewerMode}
                showReviewPanel={showReviewPanel}
                showCandidateAnswerCard={showCandidateAnswerCard}
                showCardReviewCard={showCardReviewCard}
                showSessionReviewCard={showSessionReviewCard}
                showCancelReview={showCancelReview}
                isSessionReviewGenerating={isSessionReviewGenerating}
                visibleReviewProgress={visibleReviewProgress}
                sessionReviewOutcome={sessionReviewOutcome}
                sessionReviewElapsedSeconds={sessionReviewElapsedSeconds}
                fallbackReviewProgress={{
                  phase: 'generating_session',
                  completed: overlayViewState.cards?.all.length ?? 0,
                  total: overlayViewState.cards?.all.length ?? 0,
                }}
                reviewErrorMessage={reviewErrorMessage}
                sessionReview={sessionReview}
                interviewerSessionReview={interviewerSessionReview}
                cardReviewAction={cardReviewAction}
                sessionReviewAction={sessionReviewAction}
                onOverlayAction={onOverlayAction}
                onUpdateCandidateAnswer={onUpdateCandidateAnswer}
                onCancelReviewGeneration={onCancelReviewGeneration}
                onCloseReviewOutcome={onCloseReviewOutcome}
                onRetryReview={onRetryReview}
                onRestoreCardReview={
                  activeCard?.cardId && onRestoreCardReview
                    ? () => onRestoreCardReview(activeCard.cardId)
                    : undefined
                }
                onRestoreSessionReview={onRestoreSessionReview}
              />
            ) : null}
          </div>
        ) : (
          <InterviewReplayEmptyState
            title={TEXT.placeholder.title}
            detail={TEXT.placeholder.detail}
          />
        )}
      </div>
    </section>
  );
};

InterviewReplayDetailView.displayName = 'InterviewReplayDetailView';
