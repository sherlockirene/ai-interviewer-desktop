import type { ReactNode } from 'react';
import type { SessionReviewMetadata } from 'renderer/application/domain/replay/review';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { CardViewModel } from 'renderer/application/types/InterviewApplicationTypes';
import {
  mapReplayCardReviewToCandidateInsight,
  mapReplayCardReviewToDisplayModel,
  mapReplaySessionReviewToDisplayModel,
} from 'renderer/domain/display/adapters/mapReplayReviewToDisplayModel';
import { PrimitivesStructuredInfoCard } from '../interviewContext/PrimitivesStructuredInfoCard';
import {
  CandidateCardReviewInsight,
  CandidateReviewState,
  CandidateSessionReviewInsight,
  ReviewAttemptNotice,
} from '../reviewInsights';
import type { ReviewRecoveryActionSet } from '../reviewInsights';
import {
  type ReviewCardHeaderContext,
  ReviewSectionHeader,
  formatReviewCardHeaderContext,
} from '../reviewInsights/ReviewSectionHeader';

import { ReviewPlanDirectionsContainer } from 'renderer/features/reviewPlan/ui/journey/ReviewPlanDirectionsContainer';
import { REPLAY_REVIEW_TEXT } from './replayReviewText';

export type ReplayReviewPanelProps = {
  /** 当前卡片的单卡复盘结果；缺失时仅展示空状态。 */
  cardReview?: CardViewModel['review'];
  /** 当前问题的题号与标题，仅用于标题区滚动定位。 */
  cardContext?: ReviewCardHeaderContext;
  /** 当前面试场次的整场复盘结果；来源于 session.metadata.review。 */
  sessionReview?: Partial<SessionReviewMetadata>;
  /** 是否展示当前卡片复盘分区。 */
  showCardSection?: boolean;
  /** 是否展示整场复盘分区。 */
  showSessionSection?: boolean;
  /** 单卡复盘标题右侧动作，例如重新生成。 */
  cardHeaderAction?: ReactNode;
  /** 整场复盘标题右侧动作，例如重新生成。 */
  sessionHeaderAction?: ReactNode;
  /** 中文：单卡错误态的重试与返回旧结果/空态动作。 */
  cardRecoveryActions?: ReviewRecoveryActionSet;
  /** 中文：整轮错误态的重试与返回旧报告/空态动作。 */
  sessionRecoveryActions?: ReviewRecoveryActionSet;
  /** 整轮复盘方向和计划创建使用的真实会话标识。 */
  sessionId?: string;
};

export const ReplayReviewPanel = ({
  cardReview,
  cardContext,
  sessionReview,
  showCardSection = true,
  showSessionSection = true,
  cardHeaderAction,
  sessionHeaderAction,
  cardRecoveryActions,
  sessionRecoveryActions,
  sessionId,
}: ReplayReviewPanelProps) => {
  const sessionResult = sessionReview?.result;
  const candidateSessionReview =
    sessionReview?.version === 2 &&
    sessionResult &&
    'contractVersion' in sessionResult &&
    sessionResult.contractVersion === 2
      ? (sessionResult as CandidateSessionReviewReadyContract)
      : undefined;
  const usesSessionInsightSurface =
    Boolean(candidateSessionReview) ||
    sessionReview?.status === 'generating' ||
    sessionReview?.status === 'error' ||
    !sessionResult;
  const candidateInsight = cardReview
    ? mapReplayCardReviewToCandidateInsight(cardReview)
    : undefined;
  const cardAttemptError = cardReview?.attempt?.status === 'error';
  const sessionAttemptError = sessionReview?.attempt?.status === 'error';
  const hasCardSection = showCardSection;
  const hasSessionSection =
    showSessionSection &&
    (Boolean(sessionReview) || Boolean(sessionHeaderAction));

  if (!hasCardSection && !hasSessionSection) {
    return (
      <section className="border-t border-[var(--ui-border)] pt-3 text-xs text-[var(--ui-text-subtle)]">
        {REPLAY_REVIEW_TEXT.panel.empty}
      </section>
    );
  }

  return (
    <section className="border-t border-[var(--ui-border)] pt-3">
      {hasCardSection ? (
        <div data-replay-card-review-section className="min-w-0">
          {!candidateInsight &&
          cardReview &&
          cardReview.status !== 'generating' &&
          cardReview.status !== 'error' ? (
            <div data-replay-card-review-header>
              <ReviewSectionHeader
                action={cardHeaderAction}
                context={formatReviewCardHeaderContext(cardContext)}
                perspective="candidate"
                scope="card"
              />
            </div>
          ) : null}
          {cardReview?.status === 'generating' ? (
            <div className="mt-2">
              <CandidateCardReviewInsight
                cardContext={cardContext}
                displayModel={mapReplayCardReviewToDisplayModel(cardReview)}
                headerAction={cardHeaderAction}
                status="generating"
                title={REPLAY_REVIEW_TEXT.panel.cardTitle}
              />
            </div>
          ) : cardReview?.status === 'error' ? (
            <div className="mt-2">
              <CandidateReviewState
                cardContext={cardContext}
                errorMessage={cardReview.error?.message}
                recoveryActions={cardRecoveryActions}
                headerAction={
                  cardRecoveryActions ? undefined : cardHeaderAction
                }
                scope="card"
                state="error"
                title={REPLAY_REVIEW_TEXT.panel.cardTitle}
              />
            </div>
          ) : candidateInsight ? (
            <div className="mt-2">
              {cardAttemptError ? (
                <ReviewAttemptNotice
                  actions={cardRecoveryActions}
                  errorMessage={cardReview.attempt?.error?.message}
                  message={REPLAY_REVIEW_TEXT.panel.cardAttemptFailed}
                />
              ) : null}
              <CandidateCardReviewInsight
                cardContext={cardContext}
                derived={candidateInsight.derived}
                displayModel={mapReplayCardReviewToDisplayModel(
                  cardReview ?? {}
                )}
                headerAction={cardAttemptError ? undefined : cardHeaderAction}
                incompleteState={{
                  kind: 'insight',
                  completeness: candidateInsight.insightCompleteness,
                }}
                missingSections={[
                  ...(candidateInsight.scoringCompleteness < 100
                    ? (['overview'] as const)
                    : []),
                  ...(Object.keys(candidateInsight.review.dimensions).length ===
                  0
                    ? (['dimension-detail'] as const)
                    : []),
                  ...(!candidateInsight.review.overall.fullRewriteExample
                    ? (['full-rewrite'] as const)
                    : []),
                ]}
                review={candidateInsight.review}
                status={candidateInsight.status}
                title={REPLAY_REVIEW_TEXT.panel.cardTitle}
              />
            </div>
          ) : cardReview ? (
            <div className="mt-2 space-y-2 text-xs text-[var(--ui-text-primary)]">
              {cardAttemptError ? (
                <ReviewAttemptNotice
                  actions={cardRecoveryActions}
                  errorMessage={cardReview.attempt?.error?.message}
                  message={REPLAY_REVIEW_TEXT.panel.cardAttemptFailed}
                />
              ) : null}
              <PrimitivesStructuredInfoCard
                displayModel={mapReplayCardReviewToDisplayModel(cardReview)}
                emptyState={{
                  title: REPLAY_REVIEW_TEXT.panel.cardTitle,
                  message: REPLAY_REVIEW_TEXT.panel.empty,
                }}
              />
              {!cardReview.candidateAssessment ? (
                <p className="text-xs text-[var(--ui-text-subtle)]">
                  {REPLAY_REVIEW_TEXT.panel.candidateAssessmentUnavailable}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="mt-2">
              <CandidateReviewState
                cardContext={cardContext}
                headerAction={cardHeaderAction}
                scope="card"
                state="empty"
                title={REPLAY_REVIEW_TEXT.panel.cardTitle}
              />
            </div>
          )}
        </div>
      ) : null}
      {hasSessionSection ? (
        <div data-replay-session-review-section className="min-w-0">
          {!usesSessionInsightSurface ? (
            <div data-replay-session-review-header>
              <ReviewSectionHeader
                action={sessionHeaderAction}
                perspective="candidate"
                scope="session"
              />
            </div>
          ) : null}
          {candidateSessionReview &&
          (sessionReview?.status === 'ready' ||
            sessionReview?.status === 'stale') ? (
            <>
              {sessionAttemptError ? (
                <ReviewAttemptNotice
                  actions={sessionRecoveryActions}
                  errorMessage={sessionReview?.attempt?.error?.message}
                  message={REPLAY_REVIEW_TEXT.panel.sessionAttemptFailed}
                />
              ) : null}
              <CandidateSessionReviewInsight
                displayModel={{ sections: [], theme: 'emerald' }}
                headerAction={
                  sessionAttemptError ? undefined : sessionHeaderAction
                }
                review={candidateSessionReview}
                status={sessionReview.status}
                title={REPLAY_REVIEW_TEXT.panel.sessionTitle}
              />
              {sessionId ? (
                <ReviewPlanDirectionsContainer
                  generatedAt={sessionReview.generatedAt}
                  review={candidateSessionReview}
                  sessionId={sessionId}
                />
              ) : null}
            </>
          ) : sessionReview?.status === 'generating' ? (
            <CandidateSessionReviewInsight
              displayModel={{ sections: [], theme: 'emerald' }}
              headerAction={sessionHeaderAction}
              status="generating"
              title={REPLAY_REVIEW_TEXT.panel.sessionTitle}
            />
          ) : sessionReview?.status === 'error' ? (
            <div className="mt-2">
              <CandidateReviewState
                errorMessage={sessionReview.error?.message}
                recoveryActions={sessionRecoveryActions}
                headerAction={
                  sessionRecoveryActions ? undefined : sessionHeaderAction
                }
                scope="session"
                state="error"
                title={REPLAY_REVIEW_TEXT.panel.sessionTitle}
              />
            </div>
          ) : sessionResult && !('contractVersion' in sessionResult) ? (
            <div className="mt-2 text-xs text-[var(--ui-text-primary)]">
              {sessionAttemptError ? (
                <ReviewAttemptNotice
                  actions={sessionRecoveryActions}
                  errorMessage={sessionReview?.attempt?.error?.message}
                  message={REPLAY_REVIEW_TEXT.panel.sessionAttemptFailed}
                />
              ) : null}
              <PrimitivesStructuredInfoCard
                displayModel={mapReplaySessionReviewToDisplayModel({
                  ...sessionResult,
                  unreviewedCardIds: sessionReview?.unreviewedCardIds,
                })}
                emptyState={{
                  title: REPLAY_REVIEW_TEXT.panel.sessionTitle,
                  message: REPLAY_REVIEW_TEXT.panel.empty,
                }}
              />
            </div>
          ) : (
            <div className="mt-2">
              <CandidateReviewState
                headerAction={sessionHeaderAction}
                scope="session"
                state="empty"
                title={REPLAY_REVIEW_TEXT.panel.sessionTitle}
              />
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
};
