// 复习总览正常态的信息来源、报告顺序与行动交互测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPlanOverview } from '../ReviewPlanOverview';
import { buildReviewPlanOverviewViewState } from 'renderer/features/reviewPlan/model/reviewPlanOverviewViewState';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import {
  reviewPlanTrainingPathExamFixture,
  reviewPlanTrainingPathExamFailedFixture,
  reviewPlanTrainingPathReadyFixture,
  reviewPlanTrainingPathCompletedFixture,
  reviewPlanNoTasksFixture,
} from '../__storybooks__/reviewPlanOverviewStateFixtures';

vi.mock('renderer/shared/ui/primitives/charts/SessionTrendChart', () => ({
  SessionTrendChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} data-session-trend-chart />
  ),
}));

vi.mock('renderer/shared/ui/primitives/charts/SignalDistributionChart', () => ({
  SignalDistributionChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} data-signal-distribution-chart />
  ),
}));

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({
    ariaLabel,
    height,
    option,
  }: {
    ariaLabel: string;
    height?: number;
    option: { series?: unknown[] };
  }) => (
    <div
      aria-label={ariaLabel}
      data-chart-option={JSON.stringify(option)}
      data-chart-height={height}
      data-review-plan-schedule-remaining-chart
      role="img"
    />
  ),
}));

const roots: ReturnType<typeof createRoot>[] = [];

const renderOverview = (overrides?: {
  hasResumableAttempt?: boolean;
  hasResumableSession?: boolean;
  hasResumableAheadSession?: boolean;
  onOpenCard?: (cardId: string) => void;
  onOpenAdjustment?: () => void;
  onResumeReview?: () => void;
  onRestartReview?: () => void;
  onSelectPlan?: (planId: string) => void;
  onStartReinforcement?: () => void;
  onStartReview?: () => void;
  onRegeneratePlan?: () => void;
  showPlanSwitcher?: boolean;
}, model = reviewPlanTrainingPathReadyFixture) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReviewPlanOverview
        model={model}
        viewState={buildReviewPlanOverviewViewState({
          hasResumableAheadSession: overrides?.hasResumableAheadSession,
          hasResumableAttempt: overrides?.hasResumableAttempt,
          hasResumableSession: overrides?.hasResumableSession,
          model,
        })}
        onOpenCard={overrides?.onOpenCard ?? vi.fn()}
        onOpenAdjustment={overrides?.onOpenAdjustment ?? vi.fn()}
        onRegeneratePlan={overrides?.onRegeneratePlan}
        onResumeReview={overrides?.onResumeReview}
        onRestartReview={overrides?.onRestartReview}
        onSelectPlan={overrides?.onSelectPlan ?? vi.fn()}
        onStartReinforcement={overrides?.onStartReinforcement}
        onStartReview={overrides?.onStartReview ?? vi.fn()}
        showPlanSwitcher={overrides?.showPlanSwitcher}
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanOverview', () => {
  it('明确说明到期卡与阶段补强卡的合并规则', () => {
    const container = renderOverview();

    expect(container.textContent).toContain(
      '正式到期卡必须现在复习；当前阶段需要补强的卡即使 FSRS 未到期也可以提前复习，原排期时间仍会保留。'
    );
    expect(container.textContent).not.toContain(
      '阶段补强不会让尚未到期的正式排期提前进入现在复习'
    );
  });

  it('由工作区侧栏接管计划切换时不重复展示页内选择器', () => {
    const container = renderOverview({ showPlanSwitcher: false });

    expect(container.querySelector('[data-review-plan-select]')).toBeNull();
  });

  it('按计划边界、当前行动、今日排期和未来负载组织正常态总览', () => {
    const container = renderOverview();
    const sectionNodes = Array.from(
      container.querySelectorAll<HTMLElement>('[data-overview-section]')
    );
    const sections = sectionNodes.map(section => section.dataset.overviewSection);

    expect(sections).toEqual([
      'plan-contract',
      'recent-result',
      'today-schedule',
      'future-load',
      'stages',
      'report',
      'diagnoses',
      'fsrs-explanation',
    ]);
    for (const section of sectionNodes) {
      expect(section.className).toContain('rounded-xl');
      expect(section.className).toContain('bg-[var(--ui-surface-card)]');
      expect(section.className).toContain('p-5');
    }
    expect(container.textContent).toContain('计划周期');
    expect(container.textContent).toContain('7 月 8 日—8 月 4 日');
    expect(container.textContent).toContain('剩余 12 天');
    expect(
      container.querySelector('[data-review-plan-schedule-timeline]')
    ).toBeTruthy();
    expect(
      container.querySelector<HTMLElement>(
        '[data-review-plan-schedule-marker]'
      )?.style.left
    ).toBe('57.1%');
    const scheduleMetrics = container.querySelector<HTMLElement>(
      '[data-review-plan-schedule-metrics]'
    );
    const scheduleCards = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-review-plan-schedule-metric]'
      )
    );
    expect(scheduleMetrics?.children).toHaveLength(4);
    expect(scheduleMetrics?.className).toContain('lg:grid-cols-4');
    expect(scheduleCards.map(card => card.dataset.reviewPlanScheduleMetric)).toEqual(
      ['period', 'remaining', 'daily-investment', 'training-scope']
    );
    expect(scheduleCards.every(card => card.className.includes('grid'))).toBe(
      true
    );
    expect(
      container.querySelector('[data-review-plan-schedule-marker]')
    ).toBeTruthy();
    const remainingChart = container.querySelector<HTMLElement>(
      '[data-review-plan-schedule-remaining-chart]'
    );
    expect(remainingChart?.getAttribute('aria-label')).toContain('12 / 28');
    const remainingChartOption = JSON.parse(
      remainingChart?.getAttribute('data-chart-option') ?? '{}'
    ) as { series?: Array<{ data?: Array<{ value: number }> }> };
    expect(remainingChartOption.series?.[0].data?.map(item => item.value)).toEqual(
      [12, 16]
    );
    expect(
      container.querySelectorAll('[data-review-plan-daily-investment-unit]')
    ).toHaveLength(5);
    expect(
      container.querySelectorAll('[data-review-plan-training-scope-unit]')
    ).toHaveLength(21);
    expect(
      container.querySelector('[data-review-plan-training-scope-chart]')?.className
    ).toContain('w-[52px]');
    expect(container.querySelector('[data-adjust-review-plan]')).toBeNull();
    expect(container.querySelector('[data-open-plan-adjustment]')).toBeNull();
    expect(container.textContent).toContain('最近一次复习');
    expect(container.textContent).toContain('刚刚保存');
    expect(
      container
        .querySelector('[data-recent-result-card="score"]')
        ?.textContent
    ).toContain('入池基线');
    expect(container.textContent).toContain('本次变化 +14');
    expect(container.textContent).toContain('正式复习');
    expect(container.querySelector('[data-score-gauge]')).toBeTruthy();
    expect(
      container.querySelector('[data-recent-score-comparison]')
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-recent-result-card]')
    ).toHaveLength(7);
    expect(container.querySelector('[data-score-ring-legend]')).toBeNull();
    expect(container.textContent).toContain('现在复习');
    expect(container.textContent).toContain('后续排期');
    expect(container.textContent).toContain('未来 7 天负载');
    expect(container.textContent).toContain('预计明天');
    expect(container.textContent).toContain('卡片覆盖');
    expect(container.textContent).toContain('阶段目标达成');
    expect(container.textContent).toContain('今日安排完成度');
    expect(container.textContent).toContain('AI 评分覆盖');
    expect(container.textContent).toContain('近期成长');
    expect(container.textContent).toContain('记忆状态分布');
    expect(container.textContent).toContain('学习中');
    expect(container.textContent).toContain('巩固中');
    expect(container.textContent).toContain('开始复习');
    expect(container.textContent).toContain(
      '本轮将复习 3 张卡，预计 13 分钟；另有 1 张后续排期。'
    );
    expect(container.textContent).toContain('重点强化');
    expect(container.textContent).toContain('巩固中');
    expect(container.textContent).toContain('练习记录');
    expect(container.textContent).not.toContain('今日记录');
  });

  it('计划周期结束时将时间轴当前位置收在终点，不绘制越界标记', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      plan: {
        ...reviewPlanTrainingPathReadyFixture.plan,
        scheduleWindow: {
          ...reviewPlanTrainingPathReadyFixture.plan.scheduleWindow!,
          remainingDays: 0,
        },
      },
    };
    const container = renderOverview({}, model);

    expect(
      container.querySelector<HTMLElement>(
        '[data-review-plan-schedule-marker]'
      )?.style.left
    ).toBe('100%');
  });

  it('将报告指标和图表作为同一章节卡中的弱层级内容整齐排列', () => {
    const container = renderOverview();
    const metrics = container.querySelector<HTMLElement>(
      '[data-review-plan-metrics]'
    );

    expect(metrics?.className).toContain('xl:grid-cols-4');
    expect(metrics?.querySelectorAll('[data-review-plan-metric]')).toHaveLength(4);
    expect(metrics?.querySelectorAll('[data-review-plan-metric-ring]')).toHaveLength(4);
    expect(metrics?.querySelector('[data-review-plan-metric-track]')).toBeNull();
    expect(
      metrics
        ?.querySelector('[data-review-plan-metric-ring]')
        ?.getAttribute('style')
    ).toContain('var(--ui-border)');
    expect(
      container.querySelector('[data-recent-score-point="current"]')?.className
    ).toContain('bg-[var(--ui-action)]');
    expect(
      container.querySelector('[data-review-plan-trend-card]')?.className
    ).not.toContain('border');
    expect(
      container.querySelector('[data-review-plan-memory-card]')?.className
    ).not.toContain('border');
  });

  it('使用环形图与紧凑图例展示真实记忆状态数量和占比', () => {
    const container = renderOverview();
    const memoryCard = container.querySelector<HTMLElement>(
      '[data-review-plan-memory-card]'
    );
    const chartOption = JSON.parse(
      memoryCard
        ?.querySelector('[data-review-plan-memory-distribution-chart] [data-chart-option]')
        ?.getAttribute('data-chart-option') ?? '{}'
    ) as {
      series?: Array<{
        type?: string;
        data?: Array<{ name?: string; value?: number }>;
      }>;
    };

    expect(chartOption.series?.[0]?.type).toBe('pie');
    expect(chartOption.series?.[0]?.data?.map(item => item.value)).toEqual([
      3, 5, 11, 2,
    ]);
    expect(
      memoryCard?.querySelectorAll('[data-review-plan-memory-state]')
    ).toHaveLength(4);
    expect(
      memoryCard?.querySelector('[data-review-plan-memory-total]')?.textContent
    ).toContain('21');
    expect(
      memoryCard?.querySelector('[data-review-plan-memory-state="review"]')
        ?.textContent
    ).toContain('52%');
  });

  it('没有 FSRS 状态数量时展示明确空态，不绘制空环或伪造总数', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      memoryDistribution: {
        ...reviewPlanTrainingPathReadyFixture.memoryDistribution,
        items: reviewPlanTrainingPathReadyFixture.memoryDistribution.items.map(
          item => ({ ...item, count: 0 })
        ),
      },
    };
    const container = renderOverview({}, model);
    const memoryChart = container.querySelector<HTMLElement>(
      '[data-review-plan-memory-distribution-chart]'
    );

    expect(memoryChart?.querySelector('[data-chart-option]')).toBeNull();
    expect(memoryChart?.textContent).toContain('暂无记忆状态');
    expect(memoryChart?.textContent).not.toContain('张卡');
    expect(memoryChart?.textContent).toContain('0%');
  });

  it('把计划完整度收进标题旁的圆环，并通过悬停说明缺失项', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      completeness: {
        status: 'available' as const,
        percentage: 84,
        level: 'usable' as const,
        missingLabels: ['训练依据', '卡片安排原因'],
      },
    };
    const onRegeneratePlan = vi.fn();
    const container = renderOverview({ onRegeneratePlan }, model);
    const ring = container.querySelector<HTMLElement>(
      '[data-plan-completeness-ring]'
    );
    const title = container.querySelector<HTMLElement>(
      '[data-overview-section="plan-contract"] h2'
    );

    expect(ring).toBeTruthy();
    expect(title?.parentElement?.contains(ring)).toBe(true);
    expect(ring?.textContent).toContain('84%');
    expect(ring?.getAttribute('aria-label')).toContain('训练依据、卡片安排原因');
    expect(ring?.getAttribute('title')).toContain('计划可以执行');
    expect(ring?.getAttribute('aria-describedby')).toBe(
      'review-plan-completeness-tooltip'
    );
    expect(container.querySelector('[data-plan-completeness-track]')).toBeNull();
    expect(container.querySelector('[data-regenerate-review-plan]')).toBeTruthy();
  });

  it('最近复习评分卡只呈现总分、基线对比和五维得分', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      completionDelta: {
        ...reviewPlanTrainingPathReadyFixture.completionDelta!,
        selfRating: 'good' as const,
        scoreDimensions: [
          { id: 'relevance' as const, score: 80 },
          { id: 'reliability' as const, score: 80 },
          { id: 'coverage' as const, score: 80 },
          { id: 'substantiation' as const, score: 75 },
          { id: 'clarity' as const, score: 75 },
        ],
        stageCriteria: [
          { label: '完成关键练习', satisfied: true },
          { label: '补足验证证据', satisfied: false },
          { label: '通过复习检查', satisfied: true },
          { label: '连续稳定作答', satisfied: false },
          { label: '完成阶段复盘', satisfied: false },
        ],
        memoryStateBeforeLabel: '学习阶段',
        memoryStateAfterLabel: '复习阶段',
        memoryStabilityBeforeDays: 1.5,
        memoryStabilityAfterDays: 2.5,
        memoryDifficultyBefore: 6.4,
        memoryDifficultyAfter: 5.9,
        completedAtTimestamp: Date.UTC(2025, 6, 23, 10, 20),
        nextReviewAtTimestamp: Date.UTC(2025, 6, 25, 10, 20),
        completedAtLabel: '7 月 23 日 10:20',
        nextReviewLabel: '7 月 25 日 10:20',
        nextReviewIntervalDays: 2,
        stageProgressPercent: 40,
        stageLabel: '重点强化',
        stageSatisfiedRuleCount: 2,
        stageTotalRuleCount: 5,
      },
    };
    const container = renderOverview(undefined, model);
    const recent = container.querySelector<HTMLElement>(
      '[data-overview-section="recent-result"]'
    );
    const composition = recent?.querySelector<HTMLElement>(
      '[data-recent-result-composition]'
    );
    const primaryRow = composition?.querySelector<HTMLElement>(
      '[data-recent-result-primary-row]'
    );
    const companionGrid = composition?.querySelector<HTMLElement>(
      '[data-recent-result-companion-grid]'
    );
    const scoreCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="score"]'
    );
    const memoryStateCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="memory-state"]'
    );
    const memoryMetricsCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="memory-metrics"]'
    );
    const reviewIntervalCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="review-interval"]'
    );
    const nextReviewCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="next-review"]'
    );
    const stageCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="stage-impact"]'
    );
    const ratingCard = recent?.querySelector<HTMLElement>(
      '[data-recent-result-card="self-rating"]'
    );

    expect(recent?.querySelectorAll('[data-recent-result-card]')).toHaveLength(7);
    expect(primaryRow?.className).toContain('lg:grid-cols-2');
    expect(companionGrid?.className).toContain('lg:grid-cols-2');
    expect(companionGrid?.className).toContain('lg:grid-rows-2');
    expect(scoreCard?.parentElement).toBe(primaryRow);
    expect(memoryStateCard?.parentElement).toBe(companionGrid);
    expect(memoryMetricsCard?.parentElement).toBe(companionGrid);
    expect(reviewIntervalCard?.parentElement).toBe(companionGrid);
    expect(nextReviewCard?.parentElement).toBe(companionGrid);
    expect(companionGrid?.children).toHaveLength(4);
    expect(stageCard?.className).toContain('lg:col-span-9');
    expect(ratingCard?.className).toContain('lg:col-span-3');
    const scoreGauge = scoreCard?.querySelector('[data-score-gauge]');
    expect(scoreGauge).toBeTruthy();
    const scoreGaugeOption = scoreGauge?.querySelector<HTMLElement>(
      '[data-chart-option]'
    );
    expect(
      JSON.parse(scoreGaugeOption?.dataset.chartOption ?? '{}').series[0].data
    ).toEqual([{ id: 'score', name: '总分', value: 78 }]);
    expect(scoreCard?.querySelectorAll('[data-score-panel]')).toHaveLength(3);
    expect(
      scoreCard?.querySelector('[data-recent-score-breakdown]')?.className
    ).not.toContain('flex-1');
    expect(
      scoreCard?.querySelector('[data-score-panel="total"]')?.className
    ).toContain('sm:col-span-4');
    expect(
      scoreCard?.querySelector('[data-score-panel="baseline"]')?.className
    ).toContain('sm:col-span-8');
    const scorePrimaryPanels = scoreCard?.querySelector(
      '[data-score-primary-panels]'
    );
    expect(scorePrimaryPanels?.className).toContain('border-b');
    expect(
      scoreCard?.querySelector('[data-score-panel="total"]')?.className
    ).not.toContain('border-b');
    expect(
      scoreCard?.querySelector('[data-score-panel="baseline"]')?.className
    ).not.toContain('border-b');
    expect(
      scoreCard?.querySelector('[data-score-panel="dimensions"]')?.className
    ).toContain('sm:col-span-12');
    expect(
      scoreCard?.querySelector('[data-recent-score-dimension-visuals]')?.className
    ).toContain('lg:grid-cols-[0.9fr_1.1fr]');
    const dimensionChart = scoreCard?.querySelector<HTMLElement>(
      '[data-recent-score-dimensions-chart] [data-score-bar-orientation="vertical"]'
    );
    expect(dimensionChart).toBeTruthy();
    const dimensionChartOption = dimensionChart?.querySelector<HTMLElement>(
      '[data-chart-option]'
    );
    const parsedDimensionChart = JSON.parse(
      dimensionChartOption?.dataset.chartOption ?? '{}'
    );
    expect(parsedDimensionChart.xAxis.data).toEqual([
      '切题度',
      '可靠性',
      '完整度',
      '说服力',
      '清晰度',
    ]);
    expect(parsedDimensionChart.series[0].data).toContainEqual(
      expect.objectContaining({ id: 'reliability', value: 80 })
    );
    expect(
      dimensionChart?.querySelector('[data-chart-height]')?.getAttribute('data-chart-height')
    ).toBe('216');
    const profileChart = scoreCard?.querySelector<HTMLElement>(
      '[data-recent-score-profile-chart] [data-chart-option]'
    );
    const parsedProfileChart = JSON.parse(
      profileChart?.dataset.chartOption ?? '{}'
    );
    expect(parsedProfileChart.radar).toMatchObject({
      radius: '70%',
      axisName: { rich: { label: { fontSize: 11 }, strong: { fontSize: 11 } } },
      indicator: [
        { name: 'relevance', max: 100 },
        { name: 'reliability', max: 100 },
        { name: 'coverage', max: 100 },
        { name: 'substantiation', max: 100 },
        { name: 'clarity', max: 100 },
      ],
    });
    expect(parsedProfileChart.series[0].data[0].value).toEqual([
      80, 80, 80, 75, 75,
    ]);
    expect(profileChart?.getAttribute('data-chart-height')).toBe('216');
    const baselinePoint = recent?.querySelector<HTMLElement>(
      '[data-recent-score-point="baseline"]'
    );
    const currentPoint = recent?.querySelector<HTMLElement>(
      '[data-recent-score-point="current"]'
    );
    expect(baselinePoint?.style.left).toBe('64%');
    expect(currentPoint?.style.left).toBe('78%');
    expect(recent?.querySelector('[data-score-panel="evidence"]')).toBeNull();
    expect(recent?.querySelector('[data-score-evidence-status]')).toBeNull();
    expect(
      recent?.querySelector('[data-recent-rating-scale]')?.getAttribute('data-current-rating')
    ).toBe('good');
    expect(
      recent
        ?.querySelector('[data-rating-step="good"]')
        ?.getAttribute('data-rating-active')
    ).toBe('true');
    expect(
      recent?.querySelector('[data-rating-step="good"]')?.getAttribute('class')
    ).toContain('h-7');
    expect(
      recent?.querySelector('[data-rating-step="again"]')?.getAttribute('class')
    ).toContain('status-error-surface');
    expect(
      memoryStateCard?.querySelector('[data-memory-state-transition]')
    ).toBeTruthy();
    expect(
      memoryStateCard
        ?.querySelector('[data-memory-transition-graph-chart] [role="img"]')
        ?.getAttribute('aria-label')
    ).toContain('学习阶段 → 复习阶段');
    expect(memoryStateCard?.textContent).toContain(
      'FSRS 调度阶段，不代表掌握度'
    );
    const memoryTransitionOption = memoryStateCard?.querySelector<HTMLElement>(
      '[data-memory-transition-graph-chart] [data-chart-option]'
    );
    expect(memoryTransitionOption).toBeTruthy();
    expect(
      JSON.parse(memoryTransitionOption?.dataset.chartOption ?? '{}').series[0]
    ).toMatchObject({
      type: 'graph',
      edgeSymbol: ['none', 'none'],
      edgeLabel: expect.objectContaining({
        show: true,
        formatter: '›',
        position: 'middle',
      }),
      links: [
        {
          source: 'before',
          target: 'after',
          symbol: ['none', 'none'],
        },
      ],
    });
    expect(
      memoryMetricsCard?.querySelectorAll('[data-recent-memory-metric]')
    ).toHaveLength(2);
    expect(
      memoryMetricsCard?.querySelectorAll('[data-memory-comparison-chart]')
    ).toHaveLength(2);
    expect(
      memoryMetricsCard?.querySelector('[data-memory-comparison-chart="stability"] [data-chart-option]')
    ).toBeTruthy();
    expect(
      memoryMetricsCard?.querySelector('[data-memory-comparison-chart="difficulty"] [data-chart-option]')
    ).toBeTruthy();
    expect(
      memoryMetricsCard?.querySelector('[data-recent-memory-metric="stability"]')?.textContent
    ).toContain('+1 天');
    const stabilityBars = JSON.parse(
      memoryMetricsCard
        ?.querySelector('[data-recent-memory-metric="stability"] [data-chart-option]')
        ?.getAttribute('data-chart-option') ?? '{}'
    );
    expect(stabilityBars.series[0].data.map((item: { value: number }) => item.value))
      .toEqual([1.5, 2.5]);
    const difficultyBars = JSON.parse(
      memoryMetricsCard
        ?.querySelector('[data-recent-memory-metric="difficulty"] [data-chart-option]')
        ?.getAttribute('data-chart-option') ?? '{}'
    );
    expect(difficultyBars.series[0].data.map((item: { value: number }) => item.value))
      .toEqual([6.4, 5.9]);
    expect(
      memoryMetricsCard?.querySelector('[data-recent-memory-chart]')?.className
    ).toContain('flex-1');
    const intervalChart = reviewIntervalCard?.querySelector<HTMLElement>(
      '[data-recent-review-interval-chart]'
    );
    expect(intervalChart?.className).toContain('flex-1');
    expect(intervalChart?.className).not.toContain('mt-auto');
    expect(
      intervalChart?.querySelector('[data-recent-review-interval-summary]')
    ).toBeTruthy();
    expect(intervalChart?.textContent).toContain('2 天');
    const intervalOptionElement = intervalChart?.querySelector<HTMLElement>(
      '[data-interval-gauge-chart] [data-chart-option]'
    );
    expect(intervalOptionElement).toBeTruthy();
    const intervalOption = JSON.parse(intervalOptionElement?.dataset.chartOption ?? '{}');
    expect(intervalOption.series[0]).toMatchObject({
      type: 'pie',
      data: [
        { id: 'interval', value: 2 },
        { id: 'remaining', value: 5 },
      ],
    });
    expect(
      intervalOption.series[0].data.reduce(
        (sum: number, item: { value: number }) => sum + item.value,
        0
      )
    ).toBe(7);
    expect(
      intervalChart?.querySelector('[data-recent-review-interval-scale]')?.textContent
    ).toContain('7 天');
    const timeline = nextReviewCard?.querySelector<HTMLElement>(
      '[data-recent-next-review-calendar]'
    );
    expect(timeline?.className).toContain('flex-1');
    expect(timeline?.className).not.toContain('mt-auto');
    expect(timeline?.className).toContain('flex-1');
    const timelineOptionElement = timeline?.querySelector<HTMLElement>(
      '[data-review-date-calendar-chart] [data-chart-option]'
    );
    const timelineOption = JSON.parse(
      timelineOptionElement?.dataset.chartOption ?? '{}'
    );
    expect(timelineOption.calendar).toMatchObject([
      expect.objectContaining({
        range: '2025-07',
        orient: 'vertical',
      }),
    ]);
    expect(timelineOption.series).toHaveLength(2);
    expect(timelineOption.series[0]).toMatchObject({
      type: 'scatter',
      coordinateSystem: 'calendar',
    });
    expect(timelineOption.series[0].data).toHaveLength(31);
    expect(timelineOption.series[0].data[0]).toMatchObject({
      name: '1',
      value: ['2025-07-01', 0],
    });
    expect(timelineOption.series[1].data).toEqual([
      expect.objectContaining({
        name: '本次',
        value: ['2025-07-23', 1],
      }),
      expect.objectContaining({
        name: '下次',
        value: ['2025-07-25', 1],
      }),
    ]);
    expect(timeline?.textContent).toContain('7 月 23 日 10:20');
    expect(timeline?.textContent).toContain('7 月 25 日 10:20');
    expect(
      intervalChart?.querySelector('[data-recent-review-interval-summary]')?.textContent
    ).toContain('间隔 2 天');
    expect(recent?.querySelector('[data-recent-stage-progress]')?.textContent)
      .toContain('重点强化');
    expect(
      recent?.querySelector('[data-recent-stage-progress-count]')?.textContent
    ).toBe('2/5');
    expect(recent?.querySelector('[data-recent-stage-progress-ring]')).toBeNull();
    expect(recent?.querySelectorAll('[data-recent-stage-criterion]')).toHaveLength(5);
    expect(
      recent
        ?.querySelector('[data-recent-stage-criterion="补足验证证据"]')
        ?.getAttribute('data-criterion-satisfied')
    ).toBe('false');
    expect(
      recent?.querySelectorAll('[data-rating-step-label]')
    ).toHaveLength(4);
    expect(recent?.querySelector('[data-recent-rating-axis]')?.textContent)
      .toContain('需复习');
    expect(recent?.querySelector('[data-recent-rating-axis]')?.textContent)
      .toContain('更熟练');
    expect(recent?.textContent).toContain('自评');
    expect(recent?.textContent).toContain('FSRS 调度阶段');
    expect(recent?.textContent).toContain('下次正式复习');
    expect(recent?.textContent).toContain('阶段影响');
  });

  it('暂无指标不绘制空进度轨道，真实零值仍保留图形基线', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      metrics: reviewPlanTrainingPathReadyFixture.metrics.map(metric =>
        metric.id === 'today-schedule-completion'
          ? { ...metric, value: '暂无', numericValue: undefined }
          : metric.id === 'card-coverage'
            ? { ...metric, value: '0%', numericValue: 0 }
            : metric
      ),
    };
    const container = renderOverview(undefined, model);
    const noDataMetric = container.querySelector(
      '[data-review-plan-metric="today-schedule-completion"]'
    );
    const zeroMetric = container.querySelector(
      '[data-review-plan-metric="card-coverage"]'
    );

    expect(noDataMetric?.querySelector('[data-review-plan-metric-ring]')).toBeNull();
    expect(zeroMetric?.querySelector('[data-review-plan-metric-ring]')).toBeTruthy();
    expect(
      zeroMetric
        ?.querySelector('[data-review-plan-metric-ring]')
        ?.getAttribute('style')
    ).toContain('0%');
  });

  it('最近复习缺少 AI 分数时不伪造当前分数点', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      completionDelta: {
        ...reviewPlanTrainingPathReadyFixture.completionDelta!,
        aiScore: undefined,
      },
    };
    const container = renderOverview(undefined, model);
    const comparison = container.querySelector<HTMLElement>(
      '[data-recent-score-comparison]'
    );

    expect(comparison).toBeTruthy();
    expect(comparison?.querySelector('[data-recent-score-current]')).toBeNull();
    expect(comparison?.getAttribute('aria-label')).toContain('AI 评分暂缺');
  });

  it('Ready 今日安排只保留统一复习入口并合并同卡多来源', () => {
    const container = renderOverview({ onStartReinforcement: vi.fn() });
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );
    const sharedCard = today?.querySelectorAll(
      '[data-open-review-card="card-project-metric"]'
    );

    expect(today?.querySelectorAll('[data-start-plan-review]')).toHaveLength(1);
    expect(today?.textContent).toContain('开始复习');
    expect(today?.textContent).not.toContain('自主强化复习');
    expect(today?.textContent).not.toContain('Again');
    expect(today?.textContent).not.toContain('模拟考试');
    expect(sharedCard).toHaveLength(1);
    expect(sharedCard?.[0]?.textContent).toContain('阶段补强');
    expect(sharedCard?.[0]?.textContent).not.toContain('正式到期');
    expect(
      sharedCard?.[0]?.querySelector('[data-review-reason="阶段补强"]')
        ?.className
    ).toContain('border-[var(--ui-status-warning-border)]');
    expect(
      today?.querySelector('[data-open-review-card="card-cache-consistency"]')
        ?.textContent
    ).toContain('正式到期');
    expect(
      today?.querySelector('[data-open-review-card="card-observability"]')
        ?.textContent
    ).not.toContain('阶段补强');
    expect(
      today?.querySelector('[data-review-queue-layout]')?.getAttribute(
        'data-review-queue-layout'
      )
    ).toBe('single');
    expect(
      today?.querySelector('[data-review-queue-layout]')?.className
    ).not.toContain('border-t');
    expect(today?.querySelector('[data-review-queue-group="reinforcement"]')).toBeNull();
    expect(today?.textContent).toContain(
      '本轮将复习 3 张卡，预计 13 分钟；另有 1 张后续排期。'
    );
  });

  it('今日建议完成后只剩提前卡时，入口明确提示提前开始后续复习', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      queue: reviewPlanTrainingPathReadyFixture.queue.map(item =>
        item.status === 'pending' && item.availability === 'ready'
          ? { ...item, recommendation: { kind: 'ahead' as const, dayIndex: 2 } }
          : item
      ),
    };
    const container = renderOverview(undefined, model);

    expect(
      container.querySelector('[data-start-plan-review]')?.textContent
    ).toContain('提前开始后续复习');
  });

  it('已经开始提前复习且中途退出时，入口明确提示继续后续复习', () => {
    const container = renderOverview({
      hasResumableSession: true,
      hasResumableAheadSession: true,
      onResumeReview: vi.fn(),
      onRestartReview: vi.fn(),
    });

    expect(
      container.querySelector('[data-resume-plan-review]')?.textContent
    ).toContain('继续后续复习');
    expect(container.textContent).not.toContain('继续本轮复习');
    expect(
      container.querySelector('[data-restart-plan-review]')?.textContent
    ).toContain('重新开始后续复习');
  });

  it('生产队列来源标签使用彼此可区分的颜色', () => {
    const container = renderOverview();
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );
    const stageLabel = today?.querySelector(
      '[data-review-reason="阶段补强"]'
    );
    const laterLabel = today?.querySelector(
      '[data-review-reason="后续排期"]'
    );
    const dueLabel = today?.querySelector(
      '[data-review-reason="正式到期"]'
    );

    expect(stageLabel?.className).toContain('border-[var(--ui-status-warning-border)]');
    expect(laterLabel?.className).toContain('border-[var(--ui-series-3-border)]');
    expect(dueLabel?.className).toContain('border-[var(--ui-status-info-border)]');
    expect(stageLabel?.className).not.toBe(laterLabel?.className);
    expect(dueLabel?.className).not.toBe(laterLabel?.className);
  });

  it('Ready 分离现在复习、后续排期与今日记录，并锁定唯一开始入口', () => {
    const container = renderOverview();
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );
    const now = today?.querySelector<HTMLElement>(
      '[data-formal-queue-group="now"]'
    );
    const later = today?.querySelector<HTMLElement>(
      '[data-formal-queue-group="later"]'
    );

    expect(now?.querySelectorAll('[data-open-review-card]')).toHaveLength(3);
    expect(later?.querySelectorAll('[data-open-review-card]')).toHaveLength(1);
    const nowCardIds = new Set(
      Array.from(now?.querySelectorAll('[data-open-review-card]') ?? []).map(
        card => card.getAttribute('data-open-review-card')
      )
    );
    const laterCardIds = new Set(
      Array.from(later?.querySelectorAll('[data-open-review-card]') ?? []).map(
        card => card.getAttribute('data-open-review-card')
      )
    );
    expect(
      [...nowCardIds].filter(cardId => laterCardIds.has(cardId))
    ).toHaveLength(0);
    expect(now?.querySelector('[data-open-review-card="card-cache-consistency"]')).toBeTruthy();
    expect(now?.querySelector('[data-open-review-card="card-observability"]')).toBeTruthy();
    expect(now?.querySelector('[data-open-review-card="card-project-metric"]')).toBeTruthy();
    expect(later?.querySelector('[data-open-review-card="card-idempotency"]')).toBeTruthy();
    expect(
      now?.querySelector('[data-open-review-card="card-cache-consistency"]')
        ?.textContent
    ).toContain('正式到期');
    expect(
      now?.querySelector('[data-open-review-card="card-cache-consistency"]')
        ?.textContent
    ).toContain('阶段补强');
    expect(
      now?.querySelector('[data-open-review-card="card-observability"]')
        ?.textContent
    ).toContain('正式到期');
    expect(
      now?.querySelector('[data-open-review-card="card-observability"]')
        ?.textContent
    ).not.toContain('阶段补强');
    expect(
      now?.querySelector('[data-open-review-card="card-project-metric"]')
        ?.textContent
    ).toContain('阶段补强');
    expect(
      now?.querySelector('[data-open-review-card="card-project-metric"]')
        ?.textContent
    ).toContain('正式复习还有 2 天');
    expect(
      later?.querySelector('[data-open-review-card="card-idempotency"]')
        ?.querySelector('[data-review-schedule-state="countdown"]')
    ).toBeTruthy();
    expect(
      today?.querySelectorAll('[data-open-review-card="card-project-metric"]')
    ).toHaveLength(1);
    expect(today?.querySelectorAll('[data-start-plan-review]')).toHaveLength(1);
    expect(today?.querySelector('[data-start-plan-review]')?.textContent).toContain(
      '开始复习'
    );
    expect(today?.querySelector('[data-formal-queue-workload]')?.textContent).toContain(
      '本轮将复习 3 张'
    );
  });

  it('现在复习中的卡片明确区分建议今日完成和可提前复习', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      queue: reviewPlanTrainingPathReadyFixture.queue.map((item, index) =>
        item.status === 'pending'
          ? {
              ...item,
              recommendation:
                index === 0
                  ? { kind: 'today' as const, dayIndex: 1 }
                  : { kind: 'ahead' as const, dayIndex: 2 },
            }
          : item
      ),
    };
    const container = renderOverview(undefined, model);
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );

    expect(today?.textContent).toContain('建议今日完成');
    expect(today?.textContent).toContain('可提前复习');
    expect(today?.querySelectorAll('[data-review-recommendation]')).toHaveLength(4);
  });

  it('模拟考试动作沿用今日安排唯一入口，即使没有 DailyQueueItem 也可执行', () => {
    const onStartReview = vi.fn();
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      queue: [],
      queueState: 'ready' as const,
      queueMessage: undefined,
      nextAction: {
        state: 'ready' as const,
        title: '开始模拟考试',
        detail: '本次将乱序作答 2 张计划卡并统一结算。',
        actionLabel: '开始模拟考试',
        action: 'exam' as const,
        remainingCount: 2,
      },
      scheduleSummary: {
        ...reviewPlanTrainingPathReadyFixture.scheduleSummary,
        readyCount: 0,
        laterCount: 0,
        plannedMinutes: 0,
      },
    };
    const container = renderOverview({ onStartReview }, model);
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );
    const entry = today?.querySelector<HTMLButtonElement>(
      '[data-start-plan-review]'
    );

    expect(entry).toBeTruthy();
    expect(entry?.textContent).toContain('开始模拟考试');
    expect(entry?.disabled).toBe(false);
    act(() => entry?.click());
    expect(onStartReview).toHaveBeenCalledTimes(1);
    expect(today?.querySelectorAll('[data-open-review-card]')).toHaveLength(0);
  });

  it('模拟考试中途退出后只显示继续模拟考试，不提供普通复习或重来入口', () => {
    const onResumeReview = vi.fn();
    const onRestartReview = vi.fn();
    const container = renderOverview(
      {
        hasResumableSession: true,
        onResumeReview,
        onRestartReview,
      },
      reviewPlanTrainingPathExamFixture
    );
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );

    expect(today?.textContent).toContain('继续模拟考试');
    expect(today?.textContent).not.toContain('继续复习');
    expect(today?.textContent).not.toContain('重新开始今日复习');
    expect(today?.querySelector('[data-resume-plan-review]')).not.toBeNull();
    expect(today?.querySelector('[data-restart-plan-review]')).toBeNull();
    act(() =>
      today?.querySelector<HTMLButtonElement>('[data-resume-plan-review]')?.click()
    );
    expect(onResumeReview).toHaveBeenCalledOnce();
    expect(onRestartReview).not.toHaveBeenCalled();
  });

  it('Ready 今日记录使用固定滚动矩阵与结果语义色，不生成队列入口', () => {
    const container = renderOverview();
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );
    const summary = today?.querySelector<HTMLElement>(
      '[data-review-queue-summary]'
    );
    const activity = today?.querySelector<HTMLElement>('[data-today-activity]');
    const rows = activity?.querySelectorAll('[data-today-activity-row]');
    const queueHeading = today?.querySelector<HTMLElement>(
      '[data-review-queue-layout="single"] h4'
    );
    const activityHeading = activity?.querySelector<HTMLElement>('h4');
    const queueLayout = today?.querySelector<HTMLElement>(
      '[data-review-queue-layout="single"]'
    );

    expect(activity).toBeTruthy();
    expect(summary?.className).toContain('rounded-lg');
    expect(queueLayout?.className).not.toContain('border-t');
    expect(activityHeading?.className).toBe(queueHeading?.className);
    expect(activity?.textContent).toContain('20 张卡');
    expect(activity?.textContent).toContain('26 次练习');
    expect(activity?.textContent).toContain('推进 2 项条件');
    expect(rows).toHaveLength(20);
    expect(
      activity?.querySelector('[data-today-activity-scroll]')?.className
    ).toContain('overflow-y-auto');
    expect(
      activity?.querySelector('[data-today-activity-scroll]')?.className
    ).toContain('max-h-');
    expect(activity?.querySelector('[data-today-activity-result="mastery"]')?.className).toContain(
      'bg-[var(--ui-status-success)]'
    );
    expect(activity?.querySelector('[data-today-activity-result="hard"]')?.className).toContain(
      'bg-[var(--ui-status-warning)]'
    );
    expect(
      activity?.querySelector('[data-today-activity-result="again"]')?.className
    ).toContain('border-[var(--ui-status-error)]');
    expect(today?.querySelectorAll('[data-start-plan-review]')).toHaveLength(1);
    expect(activity?.querySelectorAll('[data-open-review-card]')).toHaveLength(0);
  });

  it('今日队列摘要用统一紧凑环图表达队列构成和预计时长占比', () => {
    const container = renderOverview();
    const summary = container.querySelector<HTMLElement>(
      '[data-review-queue-summary]'
    );
    const statusChart = summary?.querySelector<HTMLElement>(
      '[data-review-queue-status-chart]'
    );
    const durationChart = summary?.querySelector<HTMLElement>(
      '[data-review-queue-duration-chart]'
    );
    const durationSection = summary?.querySelector<HTMLElement>(
      '[data-review-queue-duration]'
    );
    const actionSection = summary?.querySelector<HTMLElement>(
      '[data-review-queue-summary-actions]'
    );
    const readChartOption = (element?: HTMLElement | null) =>
      JSON.parse(
        element
          ?.querySelector('[data-review-plan-schedule-remaining-chart]')
          ?.getAttribute('data-chart-option') ?? '{}'
      ) as {
        series?: Array<{
          type?: string;
          radius?: string[];
          itemStyle?: { borderRadius?: number };
          data?: Array<{
            id?: string;
            name?: string;
            value?: number;
            itemStyle?: { color?: string };
          }>;
        }>;
      };
    const statusOption = readChartOption(statusChart);
    const durationOption = readChartOption(durationChart);

    expect(
      summary?.querySelectorAll('[data-review-queue-compact-donut]')
    ).toHaveLength(2);
    expect(summary?.dataset.reviewQueueSummaryLayout).toBe('production');
    expect(summary?.querySelector('[data-review-queue-summary-metrics]')).toBeTruthy();
    expect(actionSection).toBeTruthy();
    expect(durationSection?.className).not.toContain('border-l');
    expect(actionSection?.className).not.toContain('border-l');
    expect(statusOption.series?.[0]?.type).toBe('pie');
    expect(statusOption.series?.[0]?.data?.map(item => item.value)).toEqual([
      0, 3, 0, 1,
    ]);
    expect(statusOption.series?.[0]?.radius).toEqual(['64%', '88%']);
    expect(statusOption.series?.[0]?.itemStyle?.borderRadius).toBe(5);
    expect(durationChart?.getAttribute('aria-label')).toContain('预计作答时间');
    expect(durationChart?.getAttribute('data-duration-chart-variant')).toBe(
      'donut'
    );
    expect(durationChart?.querySelectorAll('[data-duration-share-item]')).toHaveLength(3);
    expect(durationChart?.querySelector('[data-review-queue-donut-unit]')?.textContent).toBe(
      '分钟'
    );
    expect(durationOption.series?.[0]?.type).toBe('pie');
    expect(durationOption.series?.[0]?.data?.map(item => item.value)).toEqual([
      5, 4, 4,
    ]);
    expect(durationOption.series?.[0]?.radius).toEqual(['64%', '88%']);
    expect(durationOption.series?.[0]?.itemStyle?.borderRadius).toBe(5);
    expect(summary?.querySelector('[data-signal-distribution-chart]')).toBeNull();
    expect(summary?.querySelector('[data-formal-queue-workload]')?.textContent).toContain(
      '本轮将复习 3 张'
    );
  });

  it('未知来源标签保留中性色，并让无强化队列的正式区占满容器', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      queue: reviewPlanTrainingPathReadyFixture.queue.map(item =>
        item.id === 'ready-later-non-stage'
          ? { ...item, reasonCodes: [], reasonLabels: ['其他来源'] }
          : item
      ),
    };
    const container = renderOverview(undefined, model);
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );

    expect(
      today?.querySelector('[data-review-reason="其他来源"]')?.className
    ).toContain('border-[var(--ui-border)]');
    expect(
      today?.querySelector('[data-review-reason="其他来源"]')?.className
    ).toContain('text-[var(--ui-text-secondary)]');
    expect(
      today?.querySelector('[data-review-queue-layout]')?.getAttribute(
        'data-review-queue-layout'
      )
    ).toBe('single');
  });

  it('把已完成卡片移出现在复习并单独解释下次建议复习时间', () => {
    const container = renderOverview(undefined, reviewPlanOverviewReadyFixture);
    const nowGroup = container.querySelector(
      '[data-formal-queue-group="now"]'
    );
    const completedGroup = container.querySelector(
      '[data-formal-queue-group="completed"]'
    );

    expect(nowGroup?.textContent).not.toContain('如何保证缓存与数据库一致性？');
    expect(completedGroup?.textContent).toContain('如何保证缓存与数据库一致性？');
    expect(completedGroup?.textContent).toContain('FSRS 已安排在');
    expect(completedGroup?.textContent).toContain('本次自评：掌握');
    expect(completedGroup?.textContent).toContain('当前记忆：巩固中');
    expect(completedGroup?.textContent).toContain('完成于今天 10:20');
    expect(completedGroup?.textContent).toContain('FSRS 已安排在');
    expect(completedGroup?.textContent).not.toContain(
      '下次时间由最新 FSRS 记忆状态决定'
    );
  });

  it('把预计作答用时与建议复习时间明确分开', () => {
    const model = {
      ...reviewPlanOverviewReadyFixture,
      queue: reviewPlanOverviewReadyFixture.queue.map(item =>
        item.id === 'queue-2'
          ? { ...item, availability: 'ready' as const }
          : item
      ),
    };
    const container = renderOverview(undefined, model);
    const nowGroup = container.querySelector(
      '[data-formal-queue-group="now"]'
    );

    expect(nowGroup?.textContent).toContain('现在可复习');
    expect(nowGroup?.textContent).toContain('预计作答 4 分钟');
  });

  it('队列卡直接说明真实阶段归属与后续 FSRS 排期原因', () => {
    const container = renderOverview();
    const laterGroup = container.querySelector(
      '[data-formal-queue-group="later"]'
    );

    expect(laterGroup?.textContent).toContain('重点强化');
    expect(laterGroup?.textContent).toContain('后续排期');
    expect(laterGroup?.textContent).toContain('FSRS 尚未到期');
    expect(
      container.querySelector('[data-open-review-card="card-project-metric"]')
        ?.textContent
    ).toContain('第 2 关 · 重点强化');
    expect(
      container.querySelector('[data-overview-section="today-schedule"]')
        ?.textContent
    ).not.toContain('模拟考试');
  });

  it('明确区分聚合、AI 与 FSRS 调度数据，并把排期详解默认折叠、可展开', () => {
    const container = renderOverview();

    expect(container.textContent).toContain('聚合计算');
    expect(container.textContent).toContain('AI 诊断');
    expect(container.textContent).toContain('FSRS 排期');
    expect(container.textContent).toContain(
      reviewPlanOverviewReadyFixture.metrics[0].explanation
    );
    expect(container.textContent).toContain(
      reviewPlanOverviewReadyFixture.recentGrowth.explanation
    );
    expect(container.textContent).toContain(
      reviewPlanOverviewReadyFixture.memoryDistribution.explanation
    );
    // 标题与副标题常驻，流程图与边界说明默认折叠。
    expect(container.textContent).toContain('FSRS 如何安排每张卡');
    expect(container.textContent).not.toContain('自评决定正式排期');
    expect(container.querySelector('[data-fsrs-boundaries]')).toBeNull();

    // 点击展开后流程图与边界说明才进入文档。
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-toggle-fsrs-explanation]')
        ?.click()
    );

    expect(container.textContent).toContain('自评决定正式排期');
    expect(container.textContent).toContain('AI 评分不参与到期时间计算');
    expect(container.textContent).toContain(
      '打开应用、完成正式复习或到达最近排期时间后，系统会自动刷新'
    );
    const boundaries = container.querySelector('[data-fsrs-boundaries]');
    expect(boundaries?.textContent).toContain(
      'D0 表示本次正式复习完成时间'
    );
    expect(boundaries?.textContent).toContain(
      '重来会在本轮队尾追加一次补救'
    );
    expect(boundaries?.textContent).toContain(
      '全部主阶段达标后先进入巩固期'
    );
    expect(boundaries?.querySelectorAll('li')).toHaveLength(6);
    expect(
      boundaries?.querySelector('ul')?.className
    ).toContain('md:grid-cols-2');
  });

  it('展示三关训练路径与当前阶段的统一解锁门槛', () => {
    const container = renderOverview();
    const stages = container.querySelector<HTMLElement>(
      '[data-overview-section="stages"]'
    );

    expect(container.textContent).not.toContain('Again');
    expect(container.textContent).not.toContain('证据与边界');
    expect(container.textContent).not.toContain('连续追问');
    expect(stages?.querySelectorAll('[data-review-plan-stage]')).toHaveLength(3);
    expect(
      stages?.querySelector('[data-review-plan-stage-grid]')?.children
    ).toHaveLength(3);
    expect(stages?.textContent).toContain('基线摸底');
    expect(stages?.textContent).toContain('重点强化');
    expect(stages?.textContent).toContain('模拟考试');
    expect(stages?.textContent).not.toContain('模拟考试 → 通关');
    expect(stages?.textContent).toContain('通关');
    expect(stages?.textContent).toContain('当前阶段拆解');
    expect(stages?.textContent).toContain('已达成 1 / 3 项通关条件');
    expect(stages?.textContent).not.toContain('当前进度 40%');
    expect(stages?.textContent).toContain('重来卡补强');
    expect(stages?.textContent).toContain('已补强 4 / 4 张');
    expect(stages?.textContent).toContain('100%');
    expect(stages?.textContent).toContain('还剩 0 张');
    expect(stages?.textContent).toContain('目标全部补强');
    expect(stages?.textContent).toContain('高优先级卡通过（计划标记）');
    expect(stages?.textContent).toContain('已通过 5 / 7 张');
    expect(stages?.textContent).toContain('71%');
    expect(stages?.textContent).toContain('还剩 2 张');
    expect(stages?.textContent).toContain('目标全部通过');
    expect(stages?.textContent).toContain(
      '高优先级由计划标记决定，不等同于自评“困难”'
    );
    expect(stages?.textContent).toContain('整体通过率');
    expect(stages?.textContent).toContain('当前 76%');
    expect(stages?.textContent).toContain('已通过 16 / 21 张');
    expect(stages?.textContent).toContain('目标 80%');
    expect(stages?.textContent).toContain('还差 1 张');
    expect(stages?.textContent).toContain(
      '本计划要求整体通过率达到 80%，当前还差 1 张卡通过。'
    );
    expect(stages?.textContent).toContain('下一关门槛');
    expect(stages?.textContent).toContain(
      '以上 3 项全部达成后解锁模拟考试'
    );
    expect(
      stages?.querySelectorAll('[data-review-plan-criterion-progress]')
    ).toHaveLength(0);
    expect(
      stages?.querySelectorAll('[data-review-plan-criterion-gauge]')
    ).toHaveLength(3);
    expect(
      stages?.querySelector<HTMLElement>(
        '[data-review-plan-criterion="again-clear"]'
      )?.textContent
    ).toContain('已完成');
    expect(
      stages?.querySelectorAll('[data-review-plan-criterion]')
    ).toHaveLength(3);
  });

  it('用 ECharts 环形图表达阶段和晋级条件进度', () => {
    const container = renderOverview();
    const stages = container.querySelector<HTMLElement>(
      '[data-overview-section="stages"]'
    );
    const stageCharts = Array.from(
      stages?.querySelectorAll<HTMLElement>(
        '[data-review-plan-stage-progress-chart]'
      ) ?? []
    );
    const criterionCharts = Array.from(
      stages?.querySelectorAll<HTMLElement>(
        '[data-review-plan-criterion-gauge]'
      ) ?? []
    );
    const getGaugeValue = (chart: HTMLElement) => {
      const option = JSON.parse(
        chart.querySelector<HTMLElement>('[data-chart-option]')?.getAttribute(
          'data-chart-option'
        ) ?? '{}'
      ) as { series?: Array<{ data?: Array<{ value?: number }> }> };
      return option.series?.[0]?.data?.[0]?.value;
    };

    expect(stageCharts.map(getGaugeValue)).toEqual([100, 33, 0]);
    expect(criterionCharts.map(getGaugeValue)).toEqual([100, 71, 76]);
    expect(stages?.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('在重点强化阶段显示按剩余天数计算的建议负载', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      stages: reviewPlanTrainingPathReadyFixture.stages.map((stage, index) =>
        index === 1
          ? {
              ...stage,
              recommendationSummary:
                '重点强化：1 张卡 · 剩余 4 天建议每天 1 张（约 4 分钟）',
            }
          : stage
      ),
    };
    const container = renderOverview(undefined, model);

    expect(
      container.querySelector('[data-review-plan-stage-recommendation]')
        ?.textContent
    ).toContain('重点强化：1 张卡 · 剩余 4 天建议每天 1 张（约 4 分钟）');
  });

  it('考试失败回退重点强化后仍展示上次考试结果和待补强数量', () => {
    const container = renderOverview(undefined, reviewPlanTrainingPathExamFailedFixture);
    const stages = container.querySelector<HTMLElement>(
      '[data-overview-section="stages"]'
    );
    const notice = stages?.querySelector('[data-review-plan-exam-result]');

    expect(notice).toBeTruthy();
    expect(notice?.textContent).toContain('上次模拟考试未通过');
    expect(notice?.textContent).toContain('通过 3 / 5 张 · 60%');
    expect(notice?.textContent).toContain('还有 2 张失败卡待补强');
    expect(
      notice?.querySelector('[data-review-plan-exam-result-details]')
    ).toBeTruthy();
    expect(notice?.textContent).toContain('查看考试结果');
    expect(notice?.textContent).toContain('未通过卡片');
    expect(notice?.textContent).toContain('失败卡片一');
    expect(
      stages?.querySelector('[data-review-plan-criterion="again-clear"]')
        ?.textContent
    ).toContain('已补强 3 / 5 张 · 60% · 还剩 2 张');
    expect(
      stages?.querySelector('[data-review-plan-criterion="priority-pass"]')
        ?.textContent
    ).toContain('已通过 0 / 1 张 · 0% · 还剩 1 张');
    expect(
      stages?.querySelector('[data-review-plan-criterion="overall-pass-rate"]')
        ?.textContent
    ).toContain('已通过 3 / 5 张 · 当前 60% · 还差 1 张');
  });

  it('训练路径不重复展示卡片、排期、负载或操作入口', () => {
    const container = renderOverview();
    const stages = container.querySelector<HTMLElement>(
      '[data-overview-section="stages"]'
    );
    const stagesText = stages?.textContent ?? '';

    expect(stagesText).not.toContain('阶段卡片');
    expect(stagesText).not.toContain('本阶段 4 张卡');
    expect(stagesText).not.toContain('如何保证缓存与数据库一致性？');
    expect(stagesText).not.toContain('今日安排');
    expect(stagesText).not.toContain('未来 7 天负载');
    expect(stagesText).not.toContain('继续下一张');
    expect(stagesText).not.toContain('现在复习');
  });

  it('把未来负荷中的确定到期与预计引入分开解释', () => {
    const container = renderOverview();

    expect(container.textContent).toContain('确定到期');
    expect(container.textContent).toContain('预计引入');
    expect(container.textContent).toContain('每日预算');
    expect(container.textContent).toContain('25 分钟');
    expect(container.textContent).toContain('当前阶段待引入');
    expect(container.textContent).toContain('4 张');
    expect(container.textContent).toContain('后续锁定阶段');
    expect(container.textContent).toContain('不会为尚未解锁的 5 张卡编造日期');
  });

  it('计划切换、卡片详情和开始复习均只回传稳定标识或意图', () => {
    const onSelectPlan = vi.fn();
    const onOpenCard = vi.fn();
    const onStartReview = vi.fn();
    const container = renderOverview({
      onSelectPlan,
      onOpenCard,
      onStartReview,
    });

    act(() => {
      const select = container.querySelector<HTMLSelectElement>(
        '[data-review-plan-select]'
      );
      if (!select) return;
      select.value = 'plan-expression';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-open-review-card="card-idempotency"]'
        )
        ?.click()
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-start-plan-review]')
        ?.click()
    );

    expect(onSelectPlan).toHaveBeenCalledWith('plan-expression');
    expect(onOpenCard).toHaveBeenCalledWith('card-idempotency');
    expect(onStartReview).toHaveBeenCalledTimes(1);
  });

  it('未完成草稿与到期队列并存时同时提供继续和重新开始入口', () => {
    const onResumeReview = vi.fn();
    const onRestartReview = vi.fn();
    const onStartReview = vi.fn();
    const container = renderOverview({
      hasResumableAttempt: true,
      onResumeReview,
      onRestartReview,
      onStartReview,
    });
    const summary = container.querySelector<HTMLElement>(
      '[data-review-queue-summary]'
    );
    const actions = summary?.querySelector<HTMLElement>(
      '[data-review-entry-actions]'
    );
    const buttons = actions?.querySelector<HTMLElement>(
      '[data-review-entry-buttons]'
    );
    const notice = actions?.querySelector<HTMLElement>(
      '[data-resumable-review-notice]'
    );
    const resumeButton = buttons?.querySelector<HTMLButtonElement>(
      '[data-resume-plan-review]'
    );
    const restartButton = buttons?.querySelector<HTMLButtonElement>(
      '[data-restart-plan-review]'
    );

    expect(actions).not.toBeNull();
    expect(actions?.className).toContain('lg:h-full');
    expect(buttons?.className).toContain('lg:top-1/2');
    expect(buttons?.className).toContain('lg:-translate-y-1/2');
    expect(buttons?.className).toContain('lg:flex-nowrap');
    expect(notice?.parentElement).toBe(actions);
    expect(notice?.className).toContain('lg:bottom-0');
    expect(buttons?.contains(notice ?? null)).toBe(false);
    expect(resumeButton?.className).toContain('bg-[var(--ui-action)]');
    expect(resumeButton?.className).toContain(
      'text-[length:var(--ui-font-size-12px)]'
    );
    expect(resumeButton?.className).toContain(
      'text-[var(--ui-action-foreground)]'
    );
    expect(restartButton?.className).toContain(
      'bg-[var(--ui-surface-raised)]'
    );

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-resume-plan-review]')
        ?.click()
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-restart-plan-review]')
        ?.click()
    );

    expect(container.textContent).toContain('继续本轮复习');
    expect(container.textContent).toContain('重新开始今日复习');
    expect(
      container.querySelector('[data-overview-section="recent-result"]')
        ?.querySelector('[data-start-plan-review]')
    ).toBeNull();
    expect(onResumeReview).toHaveBeenCalledTimes(1);
    expect(onRestartReview).toHaveBeenCalledTimes(1);
    expect(onStartReview).toHaveBeenCalledTimes(0);
  });

  it('活动会话即使当前队列为空也保留继续入口', () => {
    const onResumeReview = vi.fn();
    const model = {
      ...reviewPlanOverviewReadyFixture,
      queue: [],
      queueState: 'empty' as const,
      queueMessage: '当前队列已刷新，但仍有一轮未完成复习。',
    };
    const container = renderOverview(
      {
        hasResumableSession: true,
        onResumeReview,
      },
      model
    );

    const resumeAction = container.querySelector<HTMLButtonElement>(
      '[data-resume-plan-review]'
    );
    expect(resumeAction).not.toBeNull();
    act(() => resumeAction?.click());
    expect(onResumeReview).toHaveBeenCalledOnce();
  });

  it('只有正式复习草稿且当前没有立即任务时仍保留继续入口', () => {
    const onResumeReview = vi.fn();
    const container = renderOverview(
      {
        hasResumableAttempt: true,
        onResumeReview,
      },
      reviewPlanNoTasksFixture
    );

    const resumeAction = container.querySelector<HTMLButtonElement>(
      '[data-resume-plan-review]'
    );
    expect(resumeAction).not.toBeNull();
    expect(resumeAction?.textContent).toContain('继续本轮复习');
    act(() => resumeAction?.click());
    expect(onResumeReview).toHaveBeenCalledOnce();
  });

  it('即使传入旧强化回调也只保留当前队列的唯一入口', () => {
    const onStartReinforcement = vi.fn();
    const container = renderOverview(
      { onStartReinforcement },
      reviewPlanOverviewReadyFixture
    );

    expect(container.textContent).not.toContain('自主强化复习');
    expect(
      container.querySelectorAll('[data-start-plan-review]')
    ).toHaveLength(1);
    expect(onStartReinforcement).toHaveBeenCalledTimes(0);
  });

  it('训练路径通关后显示巩固一轮入口，不再显示模拟考试入口', () => {
    const onStartReinforcement = vi.fn();
    const container = renderOverview(
      { onStartReinforcement },
      reviewPlanTrainingPathCompletedFixture
    );

    expect(container.textContent).toContain('模拟考试已通过');
    expect(container.textContent).toContain('开始巩固练习');
    expect(container.textContent).not.toContain('开始模拟考试');
    const button = container.querySelector<HTMLButtonElement>(
      '[data-start-consolidation-round]'
    );
    expect(button).not.toBeNull();
    act(() => button?.click());
    expect(onStartReinforcement).toHaveBeenCalledOnce();
  });

  it('训练路径通关后保留未来 FSRS 排期且不渲染已完成队列', () => {
    const container = renderOverview(
      { onStartReinforcement: vi.fn() },
      reviewPlanTrainingPathCompletedFixture
    );
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );

    expect(
      today?.querySelectorAll('[data-formal-queue-group="now"] [data-open-review-card]')
    ).toHaveLength(0);
    expect(
      today?.querySelectorAll('[data-formal-queue-group="later"] [data-open-review-card]')
    ).toHaveLength(1);
    expect(today?.querySelector('[data-formal-queue-group="completed"]')).toBeNull();
    expect(today?.textContent).toContain('后续排期');
    expect(today?.textContent).not.toContain('今日复习已完成');
    expect(reviewPlanTrainingPathCompletedFixture.scheduleSummary).toMatchObject({
      readyCount: 0,
      laterCount: 1,
      plannedMinutes: 0,
    });
  });

  it('强化阶段没有现在复习卡时保留 FSRS 后续排期并提供巩固入口', () => {
    const onStartReinforcement = vi.fn();
    const container = renderOverview(
      { onStartReinforcement },
      reviewPlanNoTasksFixture
    );
    const today = container.querySelector<HTMLElement>(
      '[data-overview-section="today-schedule"]'
    );

    expect(
      today?.querySelectorAll('[data-formal-queue-group="now"] [data-open-review-card]')
    ).toHaveLength(0);
    expect(
      today?.querySelectorAll('[data-formal-queue-group="later"] [data-open-review-card]')
    ).toHaveLength(1);
    expect(today?.querySelector('[data-formal-queue-group="completed"]')).toBeNull();
    expect(today?.textContent).toContain('后续排期');
    expect(today?.textContent).toContain('当前阶段暂无立即任务');
    expect(today?.textContent).toContain('开始巩固练习');
    expect(today?.textContent).not.toContain('今日复习已完成');
    expect(reviewPlanNoTasksFixture.scheduleSummary).toMatchObject({
      readyCount: 0,
      laterCount: 1,
      plannedMinutes: 0,
    });
    const button = today?.querySelector<HTMLButtonElement>(
      '[data-start-consolidation-round]'
    );
    expect(button).not.toBeNull();
    act(() => button?.click());
    expect(onStartReinforcement).toHaveBeenCalledOnce();
  });

  it('巩固一轮中途退出后优先继续原会话，不重新打乱整轮', () => {
    const onResumeReview = vi.fn();
    const onStartReinforcement = vi.fn();
    const container = renderOverview(
      {
        hasResumableSession: true,
        onResumeReview,
        onStartReinforcement,
      },
      reviewPlanTrainingPathCompletedFixture
    );

    const button = container.querySelector<HTMLButtonElement>(
      '[data-start-consolidation-round]'
    );
    expect(button?.textContent).toContain('继续巩固练习');
    act(() => button?.click());
    expect(onResumeReview).toHaveBeenCalledOnce();
    expect(onStartReinforcement).not.toHaveBeenCalled();
  });
});
