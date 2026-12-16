// 复习计划总览的可解释表现报告。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  Activity,
  BrainCircuit,
  Calculator,
  CalendarClock,
} from 'lucide-react';
import { SessionTrendChart } from 'renderer/shared/ui/primitives/charts/SessionTrendChart';
import type {
  ReviewMemoryDistributionDisplayModel,
  ReviewPlanMetricDisplayModel,
  ReviewPlanTrendDisplayModel,
} from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
  REVIEW_PLAN_SUPPORT_SURFACE,
} from '../reviewPlanVisualStyles';
import { ReviewPlanMemoryDistributionChart } from './ReviewPlanMemoryDistributionChart';

/** 计划表现报告参数。 */
export interface ReviewPlanReportProps {
  /** 三项确定性计划指标。 */
  metrics: ReviewPlanMetricDisplayModel[];
  /** 真实 AI 评分构成的近期趋势。 */
  recentGrowth: ReviewPlanTrendDisplayModel;
  /** FSRS 卡片状态分布。 */
  memoryDistribution: ReviewMemoryDistributionDisplayModel;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.report', {
  aggregate: '聚合计算',
  description: '先看计划整体表现，再决定今天如何推进。',
  empty: '创建计划并完成练习后，这里会显示进度、评分趋势与记忆状态。',
  memoryAria: '当前计划的 FSRS 记忆状态分布',
  memoryEmpty: '暂无记忆状态',
  reportTitle: '计划表现',
  scheduler: 'FSRS 排期',
  trendAria: '近期真实 AI 评分变化',
  totalCards: '张卡',
});

/** 将聚合指标、真实评分趋势与记忆调度状态组合成一份报告。 */
export const ReviewPlanReport = (
  /** 已完成口径计算的报告数据。 */ {
    metrics,
    recentGrowth,
    memoryDistribution,
  }: ReviewPlanReportProps
) => {
  const hasReportData =
    metrics.length > 0 ||
    recentGrowth.points.length > 0 ||
    memoryDistribution.items.length > 0;

  return (
    <section
      className={`space-y-4 ${REVIEW_PLAN_SECTION_SURFACE}`}
      data-overview-section="report"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity
              aria-hidden="true"
              className="h-4 w-4 text-[var(--ui-status-info)]"
            />
            <h3 className={REVIEW_PLAN_SECTION_TITLE}>{TEXT.reportTitle}</h3>
          </div>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.description}
          </p>
        </div>
        <span className="rounded-md bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
          {TEXT.aggregate}
        </span>
      </header>

      {!hasReportData ? (
        <div className="rounded-lg bg-[var(--ui-surface-raised)] px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
          {TEXT.empty}
        </div>
      ) : null}

      {metrics.length > 0 ? (
        <div
          className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
          data-review-plan-metrics
        >
          {metrics.map(metric => (
            <article
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex items-center justify-between gap-3 p-3`}
              data-review-plan-metric={metric.id}
              key={metric.id}
            >
              <div className="min-w-0">
                <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
                  {metric.label}
                </span>
                <strong className="mt-0.5 block text-xl font-semibold tabular-nums text-[var(--ui-text-primary)]">
                  {metric.value}
                </strong>
                <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                  {metric.explanation}
                </p>
              </div>
              {typeof metric.numericValue === 'number' ? (
                <span
                  aria-label={`${metric.label} ${metric.value}`}
                  className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full"
                  data-review-plan-metric-ring
                  role="img"
                  style={{
                    background: `conic-gradient(var(--ui-action) ${Math.max(0, Math.min(100, metric.numericValue))}%, var(--ui-border) 0)`,
                  }}
                >
                  <span className="h-7 w-7 rounded-full bg-[var(--ui-surface-raised)]" />
                </span>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {hasReportData ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
          <article
            className={`${REVIEW_PLAN_SUPPORT_SURFACE} p-4`}
            data-review-plan-trend-card
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-1.5 text-[length:var(--ui-font-size-11px)] font-semibold text-[var(--ui-text-primary)]">
                  <Calculator
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
                  />
                  {recentGrowth.title}
                </h4>
                <p className="mt-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {recentGrowth.coverageLabel}
                </p>
              </div>
              <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {TEXT.aggregate}
              </span>
            </div>
            <SessionTrendChart
              ariaLabel={TEXT.trendAria}
              height={150}
              items={recentGrowth.points.map(point => ({
                id: point.id,
                label: point.label,
                value: point.score,
              }))}
              seriesLabel={recentGrowth.title}
            />
            <p className="mt-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
              {recentGrowth.explanation}
            </p>
          </article>

          <article
            className={`${REVIEW_PLAN_SUPPORT_SURFACE} p-4`}
            data-review-plan-memory-card
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-[length:var(--ui-font-size-11px)] font-semibold text-[var(--ui-text-primary)]">
                <BrainCircuit
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
                />
                {memoryDistribution.title}
              </h4>
              <span className="inline-flex items-center gap-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                <CalendarClock aria-hidden="true" className="h-3 w-3" />
                {TEXT.scheduler}
              </span>
            </div>
            <ReviewPlanMemoryDistributionChart
              ariaLabel={TEXT.memoryAria}
              emptyLabel={TEXT.memoryEmpty}
              items={memoryDistribution.items}
              totalLabel={TEXT.totalCards}
            />
            <p className="mt-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
              {memoryDistribution.explanation}
            </p>
          </article>
        </div>
      ) : null}
    </section>
  );
};
