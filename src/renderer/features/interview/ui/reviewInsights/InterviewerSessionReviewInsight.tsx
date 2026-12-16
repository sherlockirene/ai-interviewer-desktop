import { createI18nTextProxy } from 'i18n/proxyText';
// 面试官整轮评分 Ready 态的决策证据报告。
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import {
  ChartScrollRevealCardContext,
  useChartScrollRevealCard,
} from 'renderer/shared/ui/primitives/charts/ChartScrollRevealCard';
import { InterviewerSessionCompetencyReport } from './InterviewerSessionCompetencyReport';
import { InterviewerSessionDecisionOverview } from './InterviewerSessionDecisionOverview';
import { InterviewerSessionNextRoundPlan } from './InterviewerSessionNextRoundPlan';
import { InterviewerSessionQuestionEvidence } from './InterviewerSessionQuestionEvidence';
import { InterviewerSessionRiskReport } from './InterviewerSessionRiskReport';
import { ReviewDataProvenance } from './ReviewDataProvenance';
import type { ReviewInsightSurfaceProps } from './ReviewInsightSurface';
import { ReviewInsightSurface } from './ReviewInsightSurface';
import {
  ReviewSectionHeader,
  formatReviewSessionHeaderContext,
} from './ReviewSectionHeader';
import { SingleCardResultCompleteness } from './SingleCardResultCompleteness';

const DIMENSION_LABELS = createI18nTextProxy(
  'interview',
  'reviewInsights.dimensions',
  {
    relevance: '切题度',
    reliability: '可靠性',
    coverage: '完整度',
    substantiation: '说服力',
    clarity: '清晰度',
  }
);

/** 面试官整轮评分组件参数。 */
export interface InterviewerSessionReviewInsightProps
  extends ReviewInsightSurfaceProps {
  /** Ready 态使用的整轮评分生产形状。 */
  review?: InterviewerSessionReviewReadyContract;
  /** 可选的摘要指标展示；默认仍使用生产文本指标。 */
  decisionSummaryVisuals?: React.ReactNode;
  /** 可选的概览雷达高度；默认沿用生产尺寸。 */
  decisionOverviewRadarHeight?: number;
  /** 可选的实验性错落布局；默认保持生产页面顺序与排列。 */
  decisionOverviewLayout?: 'standard' | 'evidence-bento';
}

/** 把 0–1 覆盖率格式化为整数百分比。 */
const formatCoverage = (/** 原始覆盖比例。 */ ratio: number) =>
  `${Math.round(ratio * 100)}%`;

/** 展示报告优先、证据可回查的整轮评分瀑布流。 */
export const InterviewerSessionReviewInsight = (
  props: InterviewerSessionReviewInsightProps
) => {
  const { t } = useTranslation('interview');
  const {
    review,
    decisionSummaryVisuals,
    decisionOverviewRadarHeight,
    decisionOverviewLayout = 'standard',
    ...surfaceProps
  } = props;
  const [activeThemeId, setActiveThemeId] = React.useState(
    review?.report.narrative.competencyThemes[0]?.id ?? ''
  );
  const [activeCardId, setActiveCardId] = React.useState(
    review?.report.aggregate.includedCardIds[0] ?? ''
  );
  const decisionSummaryRef = useChartScrollRevealCard<HTMLElement>(
    Boolean(decisionSummaryVisuals)
  );
  if (
    !review ||
    (surfaceProps.status !== 'ready' && surfaceProps.status !== 'stale')
  ) {
    return (
      <ReviewInsightSurface
        {...surfaceProps}
        sectionHeader={{ perspective: 'interviewer', scope: 'session' }}
      />
    );
  }

  const { aggregate, narrative, quality } = review.report;
  const narrativeFailed = quality.narrativeStatus === 'error';
  const strongest = [...REVIEW_DIMENSION_DEFINITIONS].sort(
    (left, right) =>
      aggregate.dimensionAverages[right.id] -
      aggregate.dimensionAverages[left.id]
  )[0];
  const primaryRisk =
    narrative.riskThemes.find(item => item.severity === 'high') ??
    narrative.riskThemes[0];
  const recommendationLabel = t(
    `interviewerSessionReview.recommendation.${narrative.recommendation.decision}`
  );

  return (
    <section className="min-w-0 space-y-3" data-interviewer-session-review>
      <ReviewSectionHeader
        action={surfaceProps.headerAction}
        context={formatReviewSessionHeaderContext('interviewer', {
          totalCardCount: aggregate.totalCardCount,
          validCardCount: aggregate.validCardCount,
        })}
        metadata={
          <SingleCardResultCompleteness
            completeness={Math.round(quality.narrativeCompleteness.ratio * 100)}
            status={surfaceProps.status}
          />
        }
        perspective="interviewer"
        scope="session"
        status={surfaceProps.status}
      />
      <ReviewDataProvenance scope="session" />
      {surfaceProps.status === 'stale' ? (
        <aside
          className="rounded-lg border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-status-warning)]"
          data-interviewer-session-review-stale
        >
          {t('sessionReview.staleNotice')}
        </aside>
      ) : null}
      {narrativeFailed ? (
        <aside
          className="rounded-lg border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] px-3 py-2"
          data-interviewer-session-narrative-error
        >
          <p className="text-[length:var(--ui-font-size-11px)] font-medium leading-5 text-[var(--ui-status-error)]">
            {t('sessionReview.narrativeErrorTitle')}
          </p>
          <p className="mt-0.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
            {t('sessionReview.narrativeErrorDescription')}
          </p>
        </aside>
      ) : null}
      <section
        className="overflow-hidden rounded-xl border border-[var(--ui-status-info-border)] bg-[radial-gradient(circle_at_top_left,var(--ui-status-info-surface),transparent_42%)] bg-[color:var(--ui-surface-card)] p-4"
        data-chart-reveal-card={decisionSummaryVisuals ? true : undefined}
        data-interviewer-session-decision-summary
        ref={decisionSummaryRef}
      >
        <ChartScrollRevealCardContext.Provider
          value={Boolean(decisionSummaryVisuals)}
        >
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div data-interviewer-session-recommendation>
              <p className="text-[length:var(--ui-font-size-10px)] uppercase tracking-[0.18em] text-[var(--ui-status-info)]">
                {t('interviewerSessionReview.decisionReport')}
              </p>
              <h4 className="mt-1 text-lg font-semibold text-[var(--ui-text-primary)]">
                {recommendationLabel}
              </h4>
              <p className="mt-2 max-w-4xl text-xs leading-5 text-[var(--ui-text-primary)]">
                {narrative.overallSummary}
              </p>
              {narrative.recommendation.rationale ? (
                <p
                  className="mt-2 max-w-4xl text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]"
                  data-interviewer-session-recommendation-rationale
                >
                  <span className="text-[var(--ui-text-subtle)]">
                    {t('interviewerSessionReview.recommendationRationale')}：
                  </span>
                  {narrative.recommendation.rationale}
                </p>
              ) : null}
              {narrative.recommendation.reservations.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
                  {narrative.recommendation.reservations.map(item => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              ) : null}
              {narrative.recommendation.supportingCardIds.length === 0 ? (
                <p className="mt-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
                  {t('interviewerSessionReview.missingEvidenceReferences')}
                </p>
              ) : null}
            </div>
            <div className="flex items-baseline gap-1 lg:pl-5">
              <span className="text-3xl font-semibold text-[var(--ui-status-info)]">
                {aggregate.overallScore}
              </span>
              <span className="text-xs text-[var(--ui-text-subtle)]">
                / 100
              </span>
            </div>
          </div>
          {decisionSummaryVisuals ? (
            <>
              {decisionSummaryVisuals}
              {quality.narrativeCompleteness.ratio < 1 ? (
                <p
                  className="mt-3 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]"
                  data-interviewer-session-quality-warning
                >
                  {t('interviewerSessionReview.incompleteModelAdvice')}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--ui-border)] pt-3 md:grid-cols-4">
                <Kpi
                  label={t('interviewerSessionReview.validAssessments')}
                  value={`${aggregate.validCardCount} / ${aggregate.totalCardCount}`}
                />
                <Kpi
                  label={t('interviewerSessionReview.coverage')}
                  value={formatCoverage(aggregate.coverageRatio)}
                />
                <Kpi
                  label={t('interviewerSessionReview.strongestDimension')}
                  value={
                    strongest
                      ? `${DIMENSION_LABELS[strongest.id]} ${aggregate.dimensionAverages[strongest.id]}`
                      : '—'
                  }
                />
                <Kpi
                  label={t('interviewerSessionReview.primaryRisk')}
                  value={primaryRisk?.title ?? '—'}
                />
              </div>
              <div
                className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
                data-interviewer-session-quality
              >
                <QualityMetric
                  label={t('interviewerSessionReview.sourceInsightCoverage')}
                  ratio={quality.sourceInsightCompleteness.ratio}
                />
                <QualityMetric
                  label={t('interviewerSessionReview.reportCompleteness')}
                  ratio={quality.narrativeCompleteness.ratio}
                />
                {quality.narrativeCompleteness.ratio < 1 ? (
                  <span className="basis-full text-[var(--ui-status-warning)] md:basis-auto">
                    {t('interviewerSessionReview.incompleteModelAdvice')}
                  </span>
                ) : null}
              </div>
            </>
          )}
        </ChartScrollRevealCardContext.Provider>
      </section>
      <InterviewerSessionDecisionOverview
        activeThemeId={activeThemeId}
        additionalPanel={
          decisionOverviewLayout === 'evidence-bento' ? (
            <>
              <InterviewerSessionCompetencyReport
                activeThemeId={activeThemeId}
                densityLayout
                review={review}
              />
              <InterviewerSessionRiskReport
                layout="evidence-bento"
                review={review}
              />
            </>
          ) : undefined
        }
        layout={decisionOverviewLayout}
        onThemeSelect={setActiveThemeId}
        radarHeight={decisionOverviewRadarHeight}
        review={review}
      />
      {decisionOverviewLayout === 'standard' ? (
        <InterviewerSessionCompetencyReport
          activeThemeId={activeThemeId}
          review={review}
        />
      ) : null}
      {decisionOverviewLayout === 'standard' ? (
        <InterviewerSessionRiskReport review={review} />
      ) : null}
      <InterviewerSessionQuestionEvidence
        activeCardId={activeCardId}
        onCardSelect={setActiveCardId}
        review={review}
      />
      <InterviewerSessionNextRoundPlan items={review.nextRoundPlan} />
    </section>
  );
};

/** 决策摘要的一项确定性 KPI。 */
const Kpi = ({
  label,
  value,
}: { /** 指标名称。 */ label: string /** 指标值。 */; value: string }) => (
  <div className="min-w-0">
    <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
      {label}
    </p>
    <p className="mt-0.5 truncate text-xs font-medium text-[var(--ui-text-primary)]">
      {value}
    </p>
  </div>
);

/** 紧凑展示一项 0–1 质量比例。 */
const QualityMetric = ({
  label,
  ratio,
}: {
  /** 质量指标名称。 */ label: string;
  /** 0–1 的完整度比例。 */ ratio: number;
}) => (
  <span>
    {label}：
    <strong
      className={
        ratio < 1
          ? 'font-medium text-[var(--ui-status-warning)]'
          : 'font-medium text-[var(--ui-status-success)]'
      }
    >
      {formatCoverage(ratio)}
    </strong>
  </span>
);
