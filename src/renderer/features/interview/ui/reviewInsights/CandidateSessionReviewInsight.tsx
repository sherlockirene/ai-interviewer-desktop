// 面试者整轮复盘的状态门控、联动状态与报告区块组装入口。
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import { CandidateSessionDimensionReport as DimensionReportBody } from './CandidateSessionDimensionReport';
import { CandidateSessionQuestionReport as QuestionReportBody } from './CandidateSessionQuestionReport';
import { CandidateSessionReviewOverview as ReviewOverviewBody } from './CandidateSessionReviewOverview';
import { CandidateSessionStudyPlan as StudyPlanBody } from './CandidateSessionStudyPlan';
import { ReviewDataProvenance } from './ReviewDataProvenance';
import type { ReviewInsightSurfaceProps } from './ReviewInsightSurface';
import { ReviewInsightSurface } from './ReviewInsightSurface';
import {
  ReviewSectionHeader,
  formatReviewSessionHeaderContext,
} from './ReviewSectionHeader';
import { SingleCardResultCompleteness } from './SingleCardResultCompleteness';
import './candidateCardReviewReadingLayout.css';
import './candidateSessionDiagnosis.css';
import './candidateSessionReviewMaterial.css';
import './candidateSessionReviewLayout.css';

// 标题动作和外部单卡选择变化不重建整轮正文；真实报告与联动参数仍正常更新。
const CandidateSessionReviewOverview = React.memo(ReviewOverviewBody);
const CandidateSessionQuestionReport = React.memo(QuestionReportBody);
const CandidateSessionDimensionReport = React.memo(DimensionReportBody);
const CandidateSessionStudyPlan = React.memo(StudyPlanBody);

/** 整轮复盘组件参数；review 缺失时保持旧展示链兼容。 */
export interface CandidateSessionReviewInsightProps
  extends ReviewInsightSurfaceProps {
  /** Ready 态使用的整轮报告生产形状。 */
  review?: CandidateSessionReviewReadyContract;
}

/** 组装整轮复盘报告，并统一维护跨区块题目与维度选择。 */
export const CandidateSessionReviewInsight = (
  props: CandidateSessionReviewInsightProps
) => {
  const { t } = useTranslation('interview');
  const { review, ...surfaceProps } = props;
  const firstIncludedCardId = review?.report.aggregate.includedCardIds[0];
  const firstLeverageDimensionId =
    review?.report.statistics.improvementLeverage[0]?.dimensionId;
  const [activeCardId, setActiveCardId] = React.useState(
    firstIncludedCardId ?? ''
  );
  const [activeDimensionId, setActiveDimensionId] =
    React.useState<ReviewDimensionId>(firstLeverageDimensionId ?? 'relevance');

  if (
    !review ||
    (surfaceProps.status !== 'ready' && surfaceProps.status !== 'stale')
  ) {
    return (
      <ReviewInsightSurface
        {...surfaceProps}
        sectionHeader={{ perspective: 'candidate', scope: 'session' }}
      />
    );
  }

  const { aggregate, narrative } = review.report;
  const narrativeCompleteness = Math.round(
    review.report.quality.narrativeCompleteness.ratio * 100
  );
  const narrativeFailed = review.report.quality.narrativeStatus === 'error';
  const sourceCompleteness = Math.round(
    review.report.quality.sourceInsightCompleteness.ratio * 100
  );
  const hasIncompleteQuality =
    narrativeCompleteness < 100 ||
    (review.report.quality.sourceInsightCompleteness.expected > 0 &&
      sourceCompleteness < 100);

  return (
    <div
      className="candidate-session-review"
      data-session-ready-report
      data-session-review-material="unified"
      data-session-review-layout="report"
      data-session-review-chart-layout
    >
      <div
        className="candidate-session-review__surface"
        data-session-ready-layout
      >
        <section className="min-w-0 space-y-4" data-review-insight-surface>
          <ReviewSectionHeader
            action={surfaceProps.headerAction}
            context={formatReviewSessionHeaderContext('candidate', {
              totalCardCount: aggregate.totalCardCount,
              validCardCount: aggregate.validCardCount,
            })}
            metadata={
              <SingleCardResultCompleteness
                completeness={narrativeCompleteness}
                status={surfaceProps.status}
              />
            }
            perspective="candidate"
            scope="session"
            status={surfaceProps.status}
          />
          <ReviewDataProvenance scope="session" />
          <p
            className="max-w-4xl text-xs leading-5 text-[var(--ui-text-secondary)]"
            data-review-narrative-summary
          >
            {narrativeFailed
              ? t('sessionReview.narrativeErrorSummary')
              : narrative.overallSummary}
          </p>

          {surfaceProps.status === 'stale' ||
          narrativeFailed ||
          hasIncompleteQuality ? (
            <div data-session-review-notices>
              {surfaceProps.status === 'stale' ? (
                <aside
                  className="rounded-lg border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-status-warning)]"
                  data-session-review-stale
                >
                  {t('sessionReview.staleNotice')}
                </aside>
              ) : null}

              {narrativeFailed ? (
                <aside
                  className="rounded-lg border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] px-3 py-2"
                  data-session-narrative-error
                >
                  <p className="text-[length:var(--ui-font-size-11px)] font-medium leading-5 text-[var(--ui-status-error)]">
                    {t('sessionReview.narrativeErrorTitle')}
                  </p>
                  <p className="mt-0.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
                    {t('sessionReview.narrativeErrorDescription')}
                  </p>
                </aside>
              ) : null}

              {hasIncompleteQuality ? (
                <aside
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-status-warning)]"
                  data-session-review-quality
                >
                  <span>
                    {t('sessionReview.qualitySummary', {
                      narrative: narrativeCompleteness,
                    })}
                    {review.report.quality.sourceInsightCompleteness.expected >
                    0
                      ? ` · ${t('sessionReview.sourceQuality', {
                          source: sourceCompleteness,
                        })}`
                      : ''}
                  </span>
                  <span className="text-[var(--ui-status-warning)]">
                    {t('sessionReview.qualitySuggestion')}
                  </span>
                </aside>
              ) : null}
            </div>
          ) : null}
          <CandidateSessionReviewOverview
            activeCardId={activeCardId}
            activeDimensionId={activeDimensionId}
            onCardSelect={setActiveCardId}
            onDimensionSelect={setActiveDimensionId}
            review={review}
          />
          <CandidateSessionQuestionReport
            activeCardId={activeCardId}
            onCardSelect={setActiveCardId}
            review={review}
          />
          <CandidateSessionDimensionReport
            activeDimensionId={activeDimensionId}
            onDimensionSelect={setActiveDimensionId}
            review={review}
          />
          <CandidateSessionStudyPlan review={review} />
        </section>
      </div>
    </div>
  );
};
