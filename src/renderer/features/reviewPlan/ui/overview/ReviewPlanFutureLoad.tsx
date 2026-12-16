import type { EChartsCoreOption } from 'echarts/core';
// 用图表与每日明细解释未来七天的预计复习负载。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  AlertTriangle,
  CalendarDays,
  LoaderCircle,
  LockKeyhole,
  RotateCw,
} from 'lucide-react';
import { memo } from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { ReviewPlanFutureLoadDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
  REVIEW_PLAN_SUPPORT_SURFACE,
} from '../reviewPlanVisualStyles';

/** 未来七天负载参数。 */
export interface ReviewPlanFutureLoadProps {
  /** 调度器根据当前记忆状态生成的未来负载快照。 */
  load: ReviewPlanFutureLoadDisplayModel;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.futureLoad', {
  aria: '未来七天确定到期与预计引入负载',
  calculatingTitle: '正在建立未来负荷',
  confirmedLegend: '确定到期',
  emptyCards: '暂无预计卡片',
  forecast: '动态预测',
  minutesLegend: '预计分钟',
  minuteUnit: '分',
  status: {
    calculating: '计算中',
    ready: '动态预测',
    unavailable: '暂不可用',
  },
  predictedLegend: '预计引入',
  refreshTitle: '预测更新',
  unavailableTitle: '未来负荷暂不可用',
});

const formatText = (
  key: string,
  fallback: string,
  options: Record<string, unknown>
): string =>
  translateI18nText('reviewPlan', `ui.futureLoad.${key}`, fallback, options);

/** 展示未来七天的正式任务、新卡引入和可解释重算规则。 */
const ReviewPlanFutureLoadView = ({ load }: ReviewPlanFutureLoadProps) => {
  const status = load.status ?? 'ready';
  const hasForecast = status === 'ready' && load.days.length > 0;
  const getConfirmedCount = (
    /** 一天的未来负荷。 */ day: ReviewPlanFutureLoadDisplayModel['days'][number]
  ) => day.confirmedDueCount ?? day.scheduledCount;
  const getPredictedCount = (
    /** 一天的未来负荷。 */ day: ReviewPlanFutureLoadDisplayModel['days'][number]
  ) => day.predictedIntroductionCount ?? day.newCount;
  const option: EChartsCoreOption = {
    animationDuration: 220,
    aria: { enabled: true, decal: { show: false } },
    grid: { top: 12, right: 28, bottom: 24, left: 28 },
    xAxis: {
      type: 'category',
      data: load.days.map(day => day.label),
      axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9, interval: 0 },
      axisLine: { lineStyle: { color: 'var(--ui-border)' } },
      axisTick: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9 },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
      },
      {
        type: 'value',
        position: 'right',
        min: 0,
        max: Math.max(
          5,
          Math.ceil(
            Math.max(...load.days.map(day => day.estimatedMinutes), 1) / 5
          ) * 5
        ),
        splitLine: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          formatter: (value: number) => `${value}${TEXT.minuteUnit}`,
        },
      },
    ],
    series: [
      {
        name: TEXT.confirmedLegend,
        type: 'bar',
        stack: 'load',
        barCategoryGap: '38%',
        barMaxWidth: 26,
        itemStyle: {
          color: 'var(--chart-2)',
        },
        data: load.days.map(day => {
          const predictedCount = getPredictedCount(day);
          return {
            value: getConfirmedCount(day),
            itemStyle: {
              borderRadius: predictedCount > 0 ? [0, 0, 3, 3] : 3,
            },
          };
        }),
      },
      {
        name: TEXT.predictedLegend,
        type: 'bar',
        stack: 'load',
        barCategoryGap: '38%',
        barMaxWidth: 26,
        itemStyle: {
          color: 'var(--chart-3)',
        },
        data: load.days.map(day => {
          const confirmedCount = getConfirmedCount(day);
          return {
            value: getPredictedCount(day),
            itemStyle: {
              borderRadius: confirmedCount > 0 ? [3, 3, 0, 0] : 3,
            },
          };
        }),
      },
      {
        name: TEXT.minutesLegend,
        type: 'line',
        yAxisIndex: 1,
        data: load.days.map(day => day.estimatedMinutes),
        smooth: 0.25,
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: { color: 'var(--chart-1)', width: 2.5 },
        itemStyle: {
          color: 'var(--chart-1)',
          borderColor: 'var(--ui-surface-card)',
          borderWidth: 2,
        },
        z: 3,
      },
    ],
    tooltip: { trigger: 'axis', confine: true },
  };

  return (
    <section
      className={REVIEW_PLAN_SECTION_SURFACE}
      data-overview-section="future-load"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            className={`flex items-center gap-2 ${REVIEW_PLAN_SECTION_TITLE}`}
          >
            <CalendarDays
              aria-hidden="true"
              className="h-4 w-4 text-[var(--ui-status-info)]"
            />
            {load.title}
          </h3>
          <p className="mt-1 max-w-2xl text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-subtle)]">
            {load.explanation}
          </p>
        </div>
        <span className="rounded border border-[var(--ui-series-3-border)] bg-[var(--ui-series-3-surface)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--chart-3)]">
          {TEXT.status[status] ?? TEXT.forecast}
        </span>
      </header>

      {!hasForecast ? (
        <div
          className={`mt-4 flex min-h-56 items-center justify-center ${REVIEW_PLAN_SUPPORT_SURFACE} px-6 py-8 text-center`}
        >
          <div className="max-w-lg">
            {status === 'calculating' ? (
              <LoaderCircle
                aria-hidden="true"
                className="mx-auto h-5 w-5 animate-spin text-[var(--ui-status-info)]"
              />
            ) : (
              <AlertTriangle
                aria-hidden="true"
                className="mx-auto h-5 w-5 text-[var(--ui-status-warning)]"
              />
            )}
            <strong className="mt-2 block text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
              {status === 'calculating'
                ? TEXT.calculatingTitle
                : TEXT.unavailableTitle}
            </strong>
            <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
              {load.statusMessage}
            </p>
            <span className="mt-2 inline-block rounded bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-8px)] text-[var(--ui-text-subtle)]">
              {load.nextReviewLabel}
            </span>
          </div>
        </div>
      ) : (
        <>
          {load.forecastBasis?.length ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {load.forecastBasis.map(item => (
                <article
                  className={`${REVIEW_PLAN_SUPPORT_SURFACE} px-3 py-2`}
                  key={item.id}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                      {item.label}
                    </span>
                    <strong className="text-[length:var(--ui-font-size-11px)] font-semibold text-[var(--ui-text-primary)]">
                      {item.value}
                    </strong>
                  </div>
                  <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                    {item.explanation}
                  </p>
                </article>
              ))}
            </div>
          ) : null}

          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
            <article
              className="rounded-lg bg-[var(--ui-surface-base)] p-3.5"
              data-future-load-chart
            >
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[length:var(--ui-font-size-9px)]">
                <div className="flex gap-3 text-[var(--ui-text-subtle)]">
                  <span
                    className="inline-flex items-center gap-1.5"
                    data-future-load-legend="confirmed"
                  >
                    <i className="h-2 w-2 rounded-[2px] bg-[var(--chart-2)]" />
                    {TEXT.confirmedLegend}
                  </span>
                  <span
                    className="inline-flex items-center gap-1.5"
                    data-future-load-legend="predicted"
                  >
                    <i className="h-2 w-2 rounded-[2px] bg-[var(--chart-3)]" />
                    {TEXT.predictedLegend}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-0.5 w-3 rounded-full bg-[var(--chart-1)]" />
                    {TEXT.minutesLegend}
                  </span>
                </div>
                <strong className="font-medium text-[var(--ui-status-info)]">
                  {load.nextReviewLabel}
                </strong>
              </div>
              <ChartFrame
                ariaLabel={TEXT.aria}
                fallbackItems={load.days.map(day => ({
                  id: day.id,
                  label: day.label,
                  value: getConfirmedCount(day) + getPredictedCount(day),
                }))}
                height={300}
                option={option}
              />
            </article>

            <div
              className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2"
              data-future-load-day-grid
            >
              {load.days.map(day => (
                <article
                  className={`${REVIEW_PLAN_SUPPORT_SURFACE} px-3 py-2.5`}
                  data-future-load-day-card
                  key={day.id}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <strong className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                      {day.label}
                    </strong>
                    <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                      {formatText('minutes', '{{count}} 分钟', {
                        count: day.estimatedMinutes,
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                    {`${formatText('confirmedCards', '确定到期 {{count}}', {
                      count: getConfirmedCount(day),
                    })} · ${formatText('predictedCards', '预计引入 {{count}}', {
                      count: getPredictedCount(day),
                    })}`}
                  </p>
                  {day.isOverBudget ? (
                    <p className="mt-1 text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-status-warning)]">
                      {day.overBudgetLabel}
                    </p>
                  ) : null}
                  <p className="mt-1 truncate text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                    {day.cardTitles.join('、') || TEXT.emptyCards}
                  </p>
                </article>
              ))}
              {load.lockedStage ? (
                <article
                  className="flex min-w-0 items-start gap-2 rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-3 py-2.5"
                  data-future-load-context-card
                  data-future-load-locked-stage
                >
                  <LockKeyhole
                    aria-hidden="true"
                    className="mt-0.5 h-3 w-3 shrink-0 text-[var(--ui-text-subtle)]"
                  />
                  <div className="min-w-0">
                    <strong className="block truncate text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-secondary)]">
                      {`${load.lockedStage.stageLabel} · ${load.lockedStage.cardCountLabel}`}
                    </strong>
                    <p className="mt-1 line-clamp-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                      {load.lockedStage.explanation}
                    </p>
                  </div>
                </article>
              ) : (
                <article
                  className="flex min-w-0 items-start gap-2 rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-3 py-2.5"
                  data-future-load-context-card
                >
                  <RotateCw
                    aria-hidden="true"
                    className="mt-0.5 h-3 w-3 shrink-0 text-[var(--ui-status-info)]"
                  />
                  <div className="min-w-0">
                    <strong className="block text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-secondary)]">
                      {TEXT.refreshTitle}
                    </strong>
                    <p className="mt-1 line-clamp-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                      {load.refreshExplanation}
                    </p>
                  </div>
                </article>
              )}
            </div>
          </div>
        </>
      )}

      {!hasForecast || load.lockedStage ? (
        <p className="mt-4 flex items-start gap-2 px-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
          <RotateCw aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
          {load.refreshExplanation}
        </p>
      ) : null}
    </section>
  );
};

export const ReviewPlanFutureLoad = memo(ReviewPlanFutureLoadView);
