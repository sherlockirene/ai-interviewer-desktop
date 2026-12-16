// 面试官整轮决策摘要的实验图表带，仅消费现有报告字段。
import { createI18nTextProxy } from 'i18n/proxyText';
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import { ScoreBarChart } from 'renderer/shared/ui/primitives/charts';
import { InterviewerSessionCoverageDonut } from './InterviewerSessionCoverageDonut';
import { InterviewerSessionMetricDonut } from './InterviewerSessionMetricDonut';
import { InterviewerSessionRiskSeverityDonut } from './InterviewerSessionRiskSeverityDonut';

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

/** 以四种互补图形替代纯文字 KPI，不重复呈现同一组数据。 */
export const InterviewerSessionReviewDensityMetrics = ({
  review,
}: {
  /** 完整的生产整轮报告数据。 */
  review: InterviewerSessionReviewReadyContract;
}) => {
  const { t } = useTranslation('interview');
  const { aggregate, narrative, quality } = review.report;
  const strongestDimension = [...REVIEW_DIMENSION_DEFINITIONS].sort(
    (left, right) =>
      aggregate.dimensionAverages[right.id] -
      aggregate.dimensionAverages[left.id]
  )[0];
  const primaryRisk =
    narrative.riskThemes.find(item => item.severity === 'high') ??
    narrative.riskThemes[0];
  const dimensionItems = REVIEW_DIMENSION_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: DIMENSION_LABELS[definition.id],
    value: aggregate.dimensionAverages[definition.id],
  }));
  const narrativeCompleteness = quality.narrativeCompleteness;
  const sourceInsightCompleteness = quality.sourceInsightCompleteness;
  const narrativePercent = Math.round(narrativeCompleteness.ratio * 100);
  const sourceInsightPercent =
    sourceInsightCompleteness.expected > 0
      ? `${Math.round(sourceInsightCompleteness.ratio * 100)}%`
      : '—';

  return (
    <div
      className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--ui-border)] pt-4 sm:grid-cols-2 2xl:grid-cols-4"
      data-session-density-kpis
    >
      <section data-session-density-metric data-density-coverage-chart>
        <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {t('interviewerSessionReview.coverageRate')}
        </p>
        <InterviewerSessionCoverageDonut
          total={aggregate.totalCardCount}
          valid={aggregate.validCardCount}
        />
      </section>

      <section data-session-density-metric data-density-dimension-chart>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {t('interviewerSessionReview.strongestDimension')}
          </p>
          {strongestDimension ? (
            <strong className="truncate text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
              {DIMENSION_LABELS[strongestDimension.id]}{' '}
              {aggregate.dimensionAverages[strongestDimension.id]}
            </strong>
          ) : null}
        </div>
        <div data-density-chart-visual="dimensions">
          <ScoreBarChart
            ariaLabel={t('interviewerSessionReview.capabilityAria')}
            height={132}
            items={dimensionItems}
          />
        </div>
      </section>

      <section data-session-density-metric data-density-risk-chart>
        <div className="mb-1 min-w-0" data-density-risk-heading>
          <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {t('interviewerSessionReview.primaryRisk')}
          </p>
          <p className="truncate text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
            {primaryRisk?.title ?? '—'}
          </p>
        </div>
        <InterviewerSessionRiskSeverityDonut
          ariaLabel={t('interviewerSessionReview.riskSeverityDistributionAria')}
          themes={narrative.riskThemes}
        />
      </section>

      <section data-session-density-metric data-density-quality-chart>
        <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {t('interviewerSessionReview.reportCompleteness')}
        </p>
        <InterviewerSessionMetricDonut
          ariaLabel={t('interviewerSessionReview.reportCompleteness')}
          centerLabel={t(
            'interviewerSessionReview.reportCompletenessSectionCount',
            {
              completed: narrativeCompleteness.completed,
              expected: narrativeCompleteness.expected,
            }
          )}
          centerValue={`${narrativePercent}%`}
          fallbackItems={[
            {
              label: t('interviewerSessionReview.reportCompleteness'),
              value: `${narrativePercent}%`,
            },
            {
              label: t('interviewerSessionReview.sourceInsightCoverage'),
              value: `${sourceInsightCompleteness.completed} / ${sourceInsightCompleteness.expected}`,
            },
          ]}
          items={[
            {
              id: 'complete',
              label: t('interviewerSessionReview.reportCompleteness'),
              value: narrativePercent,
              color: 'var(--ui-status-success)',
            },
            {
              id: 'remaining',
              label: t('interviewerSessionReview.incompleteSections'),
              value: 100 - narrativePercent,
              color: 'var(--ui-control-track)',
            },
          ]}
          stats={[
            {
              label: t('interviewerSessionReview.sourceInsightCoverage'),
              value: sourceInsightPercent,
              color: 'var(--ui-status-info)',
            },
          ]}
        />
      </section>
    </div>
  );
};
