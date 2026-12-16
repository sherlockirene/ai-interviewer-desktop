import * as React from 'react';
import './reviewInsights/reviewInsightHierarchy.css';
import type {
  CardViewModel,
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  SessionReviewProgress,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewSession } from 'shared/interview-replay/types';
import { InterviewerReviewPanel } from './interviewerReview/InterviewerReviewPanel';
import { CandidateAnswerEditor } from './replayReview/CandidateAnswerEditor';
import type { CardAudioBindingPlaybackState } from './replayReview/CardAudioBindingsSummary';
import { ReplayCardAudioEvidence } from './replayReview/ReplayCardAudioEvidence';
import { ReplayReviewPanel } from './replayReview/ReplayReviewPanel';
import { SessionReviewProgressOverlay } from './replayReview/SessionReviewProgressOverlay';
import { UnboundAudioRecoveryPanel } from './replayReview/UnboundAudioRecoveryPanel';
import { REPLAY_REVIEW_TEXT } from './replayReview/replayReviewText';
import {
  REVIEW_ACTION_BUTTON_CLASS,
  type ReviewRecoveryActionSet,
} from './reviewInsights';

export type AudioPlaybackStateBySegmentId = Record<
  string,
  {
    /** 中文：对应音频片段当前的播放状态。 */
    status: CardAudioBindingPlaybackState['status'];
    /** 中文：对应音频片段的播放进度，范围为 0 到 1。 */
    progress: number;
  }
>;

export type ReviewCardHeaderContext = {
  /** 当前卡片在已加载列表中的一基序号。 */
  order: number;
  /** 当前卡片的问题标题。 */
  questionTitle: string;
};

type CardReviewAction = {
  /** 当前卡片是否显示生成或取消动作。 */
  visible: boolean;
  /** 当前卡片复盘是否正在生成。 */
  isGenerating: boolean;
  /** 触发当前卡片复盘。 */
  onGenerate: () => void;
  /** 取消当前卡片复盘。 */
  onCancel: () => void;
};

type SessionReviewAction = {
  /** 当前会话是否显示整轮复盘动作。 */
  visible: boolean;
  /** 当前整轮复盘是否正在生成。 */
  isGenerating: boolean;
  /** 候选人整轮叙事是否需要重试。 */
  isCandidateNarrativeError: boolean;
  /** 是否允许触发主整轮复盘动作。 */
  canGeneratePrimary: boolean;
  /** 是否允许触发次级整轮复盘动作。 */
  canGenerateSecondary: boolean;
  /** 触发整轮复盘或重试。 */
  onGenerate: () => void;
};

export type InterviewReplayReviewSectionsProps = {
  /** 当前复盘会话；仅用于整轮计划关联和空态判断。 */
  session: InterviewSession | null;
  /** 当前活动卡片 ID；缺失时不展示卡片级结果。 */
  activeCardId?: string;
  /** 当前卡片的音频绑定；来源保持为卡片 ViewModel 的稳定子引用。 */
  activeCardAudioBindings?: CardViewModel['audioBindings'];
  /** 当前卡片候选人手动回答文本。 */
  candidateAnswerText?: string;
  /** 当前卡片候选人复盘结果。 */
  cardReview?: CardViewModel['review'];
  /** 当前卡片面试官评分结果。 */
  interviewerAssessment?: CardViewModel['interviewerAssessment'];
  /** 当前卡片的下一题草稿。 */
  nextQuestionDraft?: CardViewModel['nextQuestionDraft'];
  /** 当前卡片标题上下文。 */
  activeCardHeaderContext?: ReviewCardHeaderContext;
  /** 当前会话尚未绑定到卡片的音频片段。 */
  unboundAudioSegments: NonNullable<InterviewViewState['unboundAudioSegments']>;
  /** 按音频片段 ID 索引的播放状态。 */
  audioPlaybackStateBySegmentId?: AudioPlaybackStateBySegmentId;
  /** 当前实时 STT 状态。 */
  sttStatus: InterviewViewState['stt']['status'];
  /** 当前音频绑定转写任务状态。 */
  boundAudioTranscription?: InterviewViewState['boundAudioTranscription'];
  /** 是否使用面试官模式结果组件。 */
  isInterviewerMode: boolean;
  /** 是否展示下方复盘区域。 */
  showReviewPanel: boolean;
  /** 是否展示候选人回答卡片。 */
  showCandidateAnswerCard: boolean;
  /** 是否展示单卡复盘卡片。 */
  showCardReviewCard: boolean;
  /** 是否展示整轮复盘卡片。 */
  showSessionReviewCard: boolean;
  /** 是否允许取消整轮复盘。 */
  showCancelReview: boolean;
  /** 整轮复盘是否正在生成。 */
  isSessionReviewGenerating: boolean;
  /** 当前整轮复盘进度。 */
  visibleReviewProgress?: SessionReviewProgress;
  /** 整轮复盘结果弹框状态。 */
  sessionReviewOutcome: 'ready' | 'error' | null;
  /** 整轮复盘已经消耗的秒数。 */
  sessionReviewElapsedSeconds: number;
  /** 没有明确进度时用于结果弹框的卡片总量。 */
  fallbackReviewProgress: SessionReviewProgress;
  /** 整轮复盘安全错误文案。 */
  reviewErrorMessage?: string;
  /** 候选人整轮复盘结果。 */
  sessionReview: InterviewViewState['sessionReview'];
  /** 面试官整轮评价结果。 */
  interviewerSessionReview: InterviewViewState['interviewerSessionReview'];
  /** 当前卡片复盘动作。 */
  cardReviewAction: CardReviewAction;
  /** 当前整轮复盘动作。 */
  sessionReviewAction: SessionReviewAction;
  /** 中文：恢复当前单卡失败尝试的业务回调。 */
  onRestoreCardReview?: () => void;
  /** 中文：恢复当前整轮失败尝试的业务回调。 */
  onRestoreSessionReview?: () => void;
  /** 复盘音频和卡片动作入口。 */
  onOverlayAction: (action: InterviewUserAction) => void;
  /** 保存候选人回答。 */
  onUpdateCandidateAnswer?: (
    cardId: string,
    text: string
  ) => void | Promise<void>;
  /** 取消整轮复盘生成。 */
  onCancelReviewGeneration?: () => void;
  /** 关闭整轮复盘结果弹框。 */
  onCloseReviewOutcome: () => void;
  /** 从指定阶段重试整轮复盘。 */
  onRetryReview: (phase?: SessionReviewProgressPhase) => void;
};

const DETAIL_CONTENT_CARD_CLASS = [
  'rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-3 py-3',
  'shadow-sm shadow-[var(--ui-panel-shadow)]',
].join(' ');

/** 中文：单题和整轮复盘一级容器使用各自的主题表面，不影响回答内容卡。 */
const REVIEW_AREA_CARD_CLASS = {
  card: [
    'rounded-lg border border-[var(--ui-review-area-single-border)] bg-[var(--ui-review-area-single-surface)] px-3 py-3',
    'shadow-sm shadow-[var(--ui-panel-shadow)]',
  ].join(' '),
  session: [
    'rounded-lg border border-[var(--ui-review-area-session-border)] bg-[var(--ui-review-area-session-surface)] px-3 py-3',
    'shadow-sm shadow-[var(--ui-panel-shadow)]',
  ].join(' '),
} as const;

const sameAudioBindings = (
  /** 中文：上一轮交付的活动卡片音频绑定。 */
  left: CardViewModel['audioBindings'],
  /** 中文：本轮交付的活动卡片音频绑定。 */
  right: CardViewModel['audioBindings']
): boolean =>
  left === right ||
  (left?.questionSource === right?.questionSource &&
    left?.candidateAnswerSource === right?.candidateAnswerSource);

const sameProgress = (
  /** 中文：上一轮整轮复盘进度。 */
  left: SessionReviewProgress | undefined,
  /** 中文：本轮整轮复盘进度。 */
  right: SessionReviewProgress | undefined
): boolean =>
  left === right ||
  (left?.phase === right?.phase &&
    left?.completed === right?.completed &&
    left?.total === right?.total);

const samePlaybackState = (
  /** 中文：上一轮按音频片段索引的播放状态。 */
  left: AudioPlaybackStateBySegmentId | undefined,
  /** 中文：本轮按音频片段索引的播放状态。 */
  right: AudioPlaybackStateBySegmentId | undefined
): boolean => {
  if (left === right) return true;
  if (!left || !right) return false;
  const leftIds = Object.keys(left);
  const rightIds = Object.keys(right);
  if (leftIds.length !== rightIds.length) return false;
  return leftIds.every(id => {
    const leftState = left[id];
    const rightState = right[id];
    return (
      leftState?.status === rightState?.status &&
      leftState?.progress === rightState?.progress
    );
  });
};

const sameHeaderContext = (
  /** 中文：上一轮活动卡片标题上下文。 */
  left: ReviewCardHeaderContext | undefined,
  /** 中文：本轮活动卡片标题上下文。 */
  right: ReviewCardHeaderContext | undefined
): boolean =>
  left === right ||
  (left?.order === right?.order &&
    left?.questionTitle === right?.questionTitle);

const sameAction = (
  /** 中文：上一轮卡片复盘动作。 */
  left: CardReviewAction,
  /** 中文：本轮卡片复盘动作。 */
  right: CardReviewAction
): boolean =>
  left.visible === right.visible &&
  left.isGenerating === right.isGenerating &&
  left.onGenerate === right.onGenerate &&
  left.onCancel === right.onCancel;

const sameSessionAction = (
  /** 中文：上一轮整轮复盘动作。 */
  left: SessionReviewAction,
  /** 中文：本轮整轮复盘动作。 */
  right: SessionReviewAction
): boolean =>
  left.visible === right.visible &&
  left.isGenerating === right.isGenerating &&
  left.isCandidateNarrativeError === right.isCandidateNarrativeError &&
  left.canGeneratePrimary === right.canGeneratePrimary &&
  left.canGenerateSecondary === right.canGenerateSecondary &&
  left.onGenerate === right.onGenerate;

const createRecoveryButton = (
  /** 中文：按钮所属的恢复动作类型。 */
  action: 'retry' | 'restore',
  /** 中文：按钮显示文案。 */
  label: string,
  /** 中文：用户点击后的业务回调。 */
  onClick: () => void
) => (
  <button
    type="button"
    data-review-recovery-retry={action === 'retry' ? true : undefined}
    data-review-recovery-restore={action === 'restore' ? true : undefined}
    onClick={onClick}
  >
    {label}
  </button>
);

const createCardRecoveryActions = (
  /** 中文：当前单卡复盘结果，可能是旧结果上的失败尝试。 */
  review: CardViewModel['review'],
  /** 中文：重新生成单卡复盘的业务回调。 */
  onRetry: () => void,
  /** 中文：清理失败尝试的业务回调。 */
  onRestore?: () => void
): ReviewRecoveryActionSet | undefined => {
  const hasError =
    review?.status === 'error' || review?.attempt?.status === 'error';
  if (!hasError) return undefined;
  const hasPreviousResult =
    review?.status === 'ready' || review?.status === 'stale';
  return {
    retry: createRecoveryButton(
      'retry',
      REPLAY_REVIEW_TEXT.actions.retryReview,
      onRetry
    ),
    restore: onRestore
      ? createRecoveryButton(
          'restore',
          hasPreviousResult
            ? REPLAY_REVIEW_TEXT.actions.restoreReview
            : REPLAY_REVIEW_TEXT.actions.restoreEmpty,
          onRestore
        )
      : undefined,
  };
};

const createSessionRecoveryActions = (
  /** 中文：当前整轮复盘结果，可能是旧报告上的失败尝试。 */
  review: InterviewViewState['sessionReview'],
  /** 中文：重新生成整轮复盘的业务回调。 */
  onRetry: () => void,
  /** 中文：清理失败尝试的业务回调。 */
  onRestore?: () => void
): ReviewRecoveryActionSet | undefined => {
  const hasError =
    review?.status === 'error' || review?.attempt?.status === 'error';
  if (!hasError) return undefined;
  const hasPreviousResult =
    (review?.status === 'ready' || review?.status === 'stale') &&
    review.result !== undefined;
  return {
    retry: createRecoveryButton(
      'retry',
      REPLAY_REVIEW_TEXT.actions.retryReview,
      onRetry
    ),
    restore: onRestore
      ? createRecoveryButton(
          'restore',
          hasPreviousResult
            ? REPLAY_REVIEW_TEXT.actions.restoreReview
            : REPLAY_REVIEW_TEXT.actions.restoreEmpty,
          onRestore
        )
      : undefined,
  };
};

const areReviewSectionsEqual = (
  /** 中文：上一轮复盘区域的完整展示参数。 */
  left: InterviewReplayReviewSectionsProps,
  /** 中文：本轮复盘区域的完整展示参数。 */
  right: InterviewReplayReviewSectionsProps
): boolean =>
  left.session === right.session &&
  left.activeCardId === right.activeCardId &&
  sameAudioBindings(
    left.activeCardAudioBindings,
    right.activeCardAudioBindings
  ) &&
  left.candidateAnswerText === right.candidateAnswerText &&
  left.cardReview === right.cardReview &&
  left.interviewerAssessment === right.interviewerAssessment &&
  left.nextQuestionDraft === right.nextQuestionDraft &&
  sameHeaderContext(
    left.activeCardHeaderContext,
    right.activeCardHeaderContext
  ) &&
  left.unboundAudioSegments === right.unboundAudioSegments &&
  samePlaybackState(
    left.audioPlaybackStateBySegmentId,
    right.audioPlaybackStateBySegmentId
  ) &&
  left.sttStatus === right.sttStatus &&
  left.boundAudioTranscription === right.boundAudioTranscription &&
  left.isInterviewerMode === right.isInterviewerMode &&
  left.showReviewPanel === right.showReviewPanel &&
  left.showCandidateAnswerCard === right.showCandidateAnswerCard &&
  left.showCardReviewCard === right.showCardReviewCard &&
  left.showSessionReviewCard === right.showSessionReviewCard &&
  left.showCancelReview === right.showCancelReview &&
  left.isSessionReviewGenerating === right.isSessionReviewGenerating &&
  sameProgress(left.visibleReviewProgress, right.visibleReviewProgress) &&
  left.sessionReviewOutcome === right.sessionReviewOutcome &&
  left.sessionReviewElapsedSeconds === right.sessionReviewElapsedSeconds &&
  sameProgress(left.fallbackReviewProgress, right.fallbackReviewProgress) &&
  left.reviewErrorMessage === right.reviewErrorMessage &&
  left.sessionReview === right.sessionReview &&
  left.interviewerSessionReview === right.interviewerSessionReview &&
  sameAction(left.cardReviewAction, right.cardReviewAction) &&
  sameSessionAction(left.sessionReviewAction, right.sessionReviewAction) &&
  left.onRestoreCardReview === right.onRestoreCardReview &&
  left.onRestoreSessionReview === right.onRestoreSessionReview &&
  left.onOverlayAction === right.onOverlayAction &&
  left.onUpdateCandidateAnswer === right.onUpdateCandidateAnswer &&
  left.onCancelReviewGeneration === right.onCancelReviewGeneration &&
  left.onCloseReviewOutcome === right.onCloseReviewOutcome &&
  left.onRetryReview === right.onRetryReview;

const InterviewReplayReviewSectionsComponent = ({
  session,
  activeCardId,
  activeCardAudioBindings,
  candidateAnswerText,
  cardReview,
  interviewerAssessment,
  nextQuestionDraft,
  activeCardHeaderContext,
  unboundAudioSegments,
  audioPlaybackStateBySegmentId,
  sttStatus,
  boundAudioTranscription,
  isInterviewerMode,
  showReviewPanel,
  showCandidateAnswerCard,
  showCardReviewCard,
  showSessionReviewCard,
  showCancelReview,
  isSessionReviewGenerating,
  visibleReviewProgress,
  sessionReviewOutcome,
  sessionReviewElapsedSeconds,
  fallbackReviewProgress,
  reviewErrorMessage,
  sessionReview,
  interviewerSessionReview,
  cardReviewAction,
  sessionReviewAction,
  onRestoreCardReview,
  onRestoreSessionReview,
  onOverlayAction,
  onUpdateCandidateAnswer,
  onCancelReviewGeneration,
  onCloseReviewOutcome,
  onRetryReview,
}: InterviewReplayReviewSectionsProps) => (
  <>
    {activeCardId && unboundAudioSegments.length > 0 ? (
      <UnboundAudioRecoveryPanel
        cardId={activeCardId}
        segments={unboundAudioSegments}
        playbackStateBySegmentId={audioPlaybackStateBySegmentId}
        onOverlayAction={onOverlayAction}
      />
    ) : null}
    {showReviewPanel ? (
      <div className="flex w-full flex-col gap-3" data-replay-review-content>
        {activeCardId && showCandidateAnswerCard ? (
          <section
            data-candidate-answer-card
            className={DETAIL_CONTENT_CARD_CLASS}
          >
            {onUpdateCandidateAnswer ? (
              <CandidateAnswerEditor
                cardId={activeCardId}
                value={candidateAnswerText}
                onSave={onUpdateCandidateAnswer}
              />
            ) : null}
            <div className="mt-3">
              <ReplayCardAudioEvidence
                cardId={activeCardId}
                bindings={activeCardAudioBindings}
                slot="candidateAnswerSource"
                playbackStateBySegmentId={audioPlaybackStateBySegmentId}
                sttStatus={sttStatus}
                transcriptionState={boundAudioTranscription}
                onOverlayAction={onOverlayAction}
              />
            </div>
          </section>
        ) : null}
        {showCardReviewCard ? (
          <section
            data-card-review-card
            data-product-tour="single-card-review"
            className={REVIEW_AREA_CARD_CLASS.card}
          >
            {isInterviewerMode ? (
              <InterviewerReviewPanel
                assessment={interviewerAssessment}
                cardContext={activeCardHeaderContext}
                nextQuestionDraft={nextQuestionDraft}
                showSessionSection={false}
                cardHeaderAction={
                  cardReviewAction.visible ? (
                    <button
                      type="button"
                      data-card-review-cancel={
                        cardReviewAction.isGenerating || undefined
                      }
                      data-card-review-regenerate={
                        !cardReviewAction.isGenerating || undefined
                      }
                      onClick={
                        cardReviewAction.isGenerating
                          ? cardReviewAction.onCancel
                          : cardReviewAction.onGenerate
                      }
                      className={REVIEW_ACTION_BUTTON_CLASS}
                    >
                      {cardReviewAction.isGenerating
                        ? REPLAY_REVIEW_TEXT.actions.cancelGenerating
                        : REPLAY_REVIEW_TEXT.actions.regenerateAssessment}
                    </button>
                  ) : null
                }
                onConfirmNextQuestion={() =>
                  onOverlayAction({ type: 'CONFIRM_NEXT_QUESTION_DRAFT' })
                }
                onRegenerateNextQuestion={(nextQuestionIntent, difficulty) =>
                  onOverlayAction({
                    type: 'REGENERATE_NEXT_QUESTION_DRAFT',
                    nextQuestionIntent,
                    ...(difficulty ? { difficulty } : {}),
                  })
                }
                onCancelNextQuestion={() =>
                  onOverlayAction({
                    type: 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION',
                  })
                }
              />
            ) : (
              <ReplayReviewPanel
                cardContext={activeCardHeaderContext}
                cardReview={cardReview}
                showSessionSection={false}
                cardRecoveryActions={createCardRecoveryActions(
                  cardReview,
                  cardReviewAction.onGenerate,
                  activeCardId && onRestoreCardReview
                    ? onRestoreCardReview
                    : undefined
                )}
                cardHeaderAction={
                  cardReviewAction.visible ? (
                    <button
                      type="button"
                      data-card-review-cancel={
                        cardReviewAction.isGenerating || undefined
                      }
                      data-card-review-regenerate={
                        !cardReviewAction.isGenerating || undefined
                      }
                      onClick={
                        cardReviewAction.isGenerating
                          ? cardReviewAction.onCancel
                          : cardReviewAction.onGenerate
                      }
                      className={REVIEW_ACTION_BUTTON_CLASS}
                    >
                      {cardReviewAction.isGenerating
                        ? REPLAY_REVIEW_TEXT.actions.cancelGenerating
                        : REPLAY_REVIEW_TEXT.actions.regenerateReview}
                    </button>
                  ) : null
                }
              />
            )}
          </section>
        ) : null}
        {showSessionReviewCard &&
        session &&
        sessionReviewOutcome !== 'error' ? (
          <section
            data-session-review-card
            data-product-tour="session-review"
            className={REVIEW_AREA_CARD_CLASS.session}
          >
            {isInterviewerMode ? (
              <InterviewerReviewPanel
                sessionReview={interviewerSessionReview}
                showCardSection={false}
                sessionHeaderAction={
                  sessionReviewAction.visible ? (
                    <button
                      type="button"
                      data-session-review-regenerate
                      onClick={sessionReviewAction.onGenerate}
                      disabled={
                        sessionReviewAction.isGenerating ||
                        !sessionReviewAction.canGenerateSecondary
                      }
                      className={REVIEW_ACTION_BUTTON_CLASS}
                    >
                      {sessionReviewAction.isGenerating
                        ? REPLAY_REVIEW_TEXT.actions.generating
                        : REPLAY_REVIEW_TEXT.actions
                            .regenerateSessionAssessment}
                    </button>
                  ) : null
                }
              />
            ) : (
              <ReplayReviewPanel
                sessionId={session.id}
                sessionReview={sessionReview}
                showCardSection={false}
                sessionRecoveryActions={createSessionRecoveryActions(
                  sessionReview,
                  sessionReviewAction.onGenerate,
                  onRestoreSessionReview
                )}
                sessionHeaderAction={
                  sessionReviewAction.visible ? (
                    <button
                      type="button"
                      data-session-review-regenerate
                      onClick={sessionReviewAction.onGenerate}
                      disabled={
                        sessionReviewAction.isGenerating ||
                        !sessionReviewAction.canGenerateSecondary
                      }
                      className={REVIEW_ACTION_BUTTON_CLASS}
                    >
                      {sessionReviewAction.isGenerating
                        ? REPLAY_REVIEW_TEXT.actions.generating
                        : sessionReviewAction.isCandidateNarrativeError
                          ? REPLAY_REVIEW_TEXT.actions.retrySessionNarrative
                          : REPLAY_REVIEW_TEXT.actions.regenerateSessionReview}
                    </button>
                  ) : null
                }
              />
            )}
          </section>
        ) : null}
      </div>
    ) : null}
    {isSessionReviewGenerating && visibleReviewProgress ? (
      <SessionReviewProgressOverlay
        mode={isInterviewerMode ? 'interviewer' : 'interviewee'}
        status="generating"
        progress={visibleReviewProgress}
        onCancel={showCancelReview ? onCancelReviewGeneration : undefined}
      />
    ) : null}
    {!isSessionReviewGenerating && sessionReviewOutcome ? (
      <SessionReviewProgressOverlay
        mode={isInterviewerMode ? 'interviewer' : 'interviewee'}
        status={sessionReviewOutcome}
        initialElapsedSeconds={sessionReviewElapsedSeconds}
        progress={visibleReviewProgress ?? fallbackReviewProgress}
        errorMessage={reviewErrorMessage}
        onClose={onCloseReviewOutcome}
        onRetry={() => onRetryReview(visibleReviewProgress?.phase)}
      />
    ) : null}
  </>
);

export const InterviewReplayReviewSections = React.memo(
  InterviewReplayReviewSectionsComponent,
  areReviewSectionsEqual
);

InterviewReplayReviewSections.displayName = 'InterviewReplayReviewSections';
