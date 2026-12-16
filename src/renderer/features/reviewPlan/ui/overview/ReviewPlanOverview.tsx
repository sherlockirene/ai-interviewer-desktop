// 复习计划总览正常态的页面级编排组件。
import type { EChartsCoreOption } from 'echarts/core';
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  Archive,
  ArchiveRestore,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import { useMemo } from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { ChartFallbackItem } from 'renderer/shared/ui/primitives/charts/chartTypes';
import type { ReviewPlanOverviewDisplayModel } from '../../model/reviewPlanDisplayModels';
import type { ReviewPlanOverviewViewState } from '../../model/reviewPlanOverviewViewState';
import { REVIEW_PLAN_SECTION_SURFACE } from '../reviewPlanVisualStyles';
import { ReviewPlanActionCenter } from './ReviewPlanActionCenter';
import { ReviewPlanCompleteness } from './ReviewPlanCompleteness';
import { ReviewPlanDiagnoses } from './ReviewPlanDiagnoses';
import { ReviewPlanFutureLoad } from './ReviewPlanFutureLoad';
import { ReviewPlanOverviewStatus } from './ReviewPlanOverviewStatus';
import { ReviewPlanReport } from './ReviewPlanReport';
import { ReviewPlanScheduleExplanation } from './ReviewPlanScheduleExplanation';
import { ReviewPlanStages } from './ReviewPlanStages';
import { ReviewQueuePanel } from './ReviewQueuePanel';

/** 复习计划总览参数。 */
export interface ReviewPlanOverviewProps {
  /** 已完成聚合与来源映射的总览展示模型。 */
  model: ReviewPlanOverviewDisplayModel;
  /** 智能容器计算好的页面状态。 */
  viewState: ReviewPlanOverviewViewState;
  /** 用户切换计划时触发。 */
  onSelectPlan: (planId: string) => void;
  /** 用户打开卡片成长详情时触发。 */
  onOpenCard: (cardId: string) => void;
  /** 用户进入当前计划今日复习时触发。 */
  onStartReview: () => void;
  /** 用户进入自主强化选卡流程时触发。 */
  onStartReinforcement?: () => void;
  /** 用户继续最近一次未完成复习时触发。 */
  onResumeReview?: () => void;
  /** 用户明确放弃未完成复习并重新开始今日队列。 */
  onRestartReview?: () => void;
  /** 预留的调整详情回调；当前总览暂不展示调整入口。 */
  onOpenAdjustment?: () => void;
  /** 空计划或已完成计划时创建新计划。 */
  onCreatePlan?: () => void;
  /** 请求打开永久删除计划的二次确认。 */
  onDeletePlan?: () => void;
  /** 将当前计划移出日常工作区但保留全部计划记录。 */
  onArchivePlan?: () => void;
  /** 恢复暂停计划。 */
  onResumePlan?: () => void;
  /** 将归档计划恢复到归档前状态。 */
  onRestorePlan?: () => void;
  /** 暂停进行中的计划。 */
  onPausePlan?: () => void;
  /** 全部主阶段达标后由用户确认完成计划。 */
  onCompletePlan?: () => void;
  /** 重新生成候选计划版本。 */
  onRegeneratePlan?: () => void;
  /** AI 洞察部分缺失时重新评估。 */
  onRetryEvaluation?: () => void;
  /** 是否展示旧版页内计划切换器；工作区侧栏接管切换时关闭。 */
  showPlanSwitcher?: boolean;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.overview', {
  archive: '归档计划',
  currentPlan: '当前复习计划',
  pause: '暂停计划',
  complete: '完成计划',
  delete: '删除计划',
  planWindow: '计划周期',
  resume: '恢复计划',
  restore: '恢复归档',
  switchPlan: '切换计划',
  activePlans: '使用中的计划',
  archivedPlans: '已归档计划',
  distanceToGoal: '距离目标',
  dailyInvestment: '每日投入',
  trainingScope: '训练范围',
});

const DAILY_INVESTMENT_TICKS = [
  'tick-1',
  'tick-2',
  'tick-3',
  'tick-4',
  'tick-5',
] as const;

/** 按最近结果、统一入口、排期解释和长期表现编排复习总览。 */
export const ReviewPlanOverview = (
  /** 页面展示数据与稳定交互回调。 */ {
    model,
    viewState,
    onSelectPlan,
    onOpenCard,
    onStartReview,
    onStartReinforcement,
    onResumeReview,
    onRestartReview,
    onCreatePlan,
    onDeletePlan,
    onArchivePlan,
    onResumePlan,
    onRestorePlan,
    onPausePlan,
    onCompletePlan,
    onRegeneratePlan,
    onRetryEvaluation,
    showPlanSwitcher = true,
  }: ReviewPlanOverviewProps
) => {
  const scheduleWindow = model.plan.scheduleWindow;
  const scheduleDurationDays = scheduleWindow
    ? Math.max(1, scheduleWindow.durationDays)
    : 1;
  const scheduleRemainingDays = scheduleWindow
    ? Math.max(0, Math.min(scheduleDurationDays, scheduleWindow.remainingDays))
    : 0;
  const scheduleElapsedPercent =
    Math.round(
      ((scheduleDurationDays - scheduleRemainingDays) / scheduleDurationDays) *
        1000
    ) / 10;
  const scheduleCardCount = scheduleWindow?.cardCount ?? 0;
  const scheduleScopeUnits = Array.from(
    { length: scheduleCardCount },
    (_, index) => `card-${index + 1}`
  );
  const remainingChartOption = useMemo<EChartsCoreOption>(
    () => ({
      animation: false,
      aria: { enabled: true, decal: { show: false } },
      tooltip: { show: false },
      series: [
        {
          type: 'pie',
          center: ['50%', '50%'],
          clockwise: true,
          hoverAnimation: false,
          label: { show: false },
          radius: ['70%', '88%'],
          silent: true,
          startAngle: 90,
          data: [
            {
              value: scheduleRemainingDays,
              itemStyle: { color: 'var(--ui-status-info)' },
            },
            {
              value: scheduleDurationDays - scheduleRemainingDays,
              itemStyle: { color: 'var(--ui-border)' },
            },
          ],
        },
      ],
    }),
    [scheduleDurationDays, scheduleRemainingDays]
  );
  const remainingChartFallbackItems: ChartFallbackItem[] = [
    { label: TEXT.distanceToGoal, value: scheduleRemainingDays },
    { label: TEXT.planWindow, value: scheduleDurationDays },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-4" data-review-plan-overview>
      <header
        className={REVIEW_PLAN_SECTION_SURFACE}
        data-overview-section="plan-contract"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
              <BookOpenCheck aria-hidden="true" className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-subtle)]">
                {TEXT.currentPlan}
              </p>
              <h2 className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold text-[var(--ui-text-primary)]">
                <span className="min-w-0 truncate">{model.plan.title}</span>
                <ReviewPlanCompleteness
                  completeness={model.completeness}
                  onRegeneratePlan={onRegeneratePlan}
                />
              </h2>
              <p className="mt-1 max-w-2xl text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
                {model.plan.goal}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                <span className="rounded border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-1.5 py-0.5 text-[var(--ui-status-success)]">
                  {model.plan.statusLabel}
                </span>
                <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-1.5 py-0.5">
                  {model.plan.intensityLabel}
                </span>
                <span className="rounded border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-1.5 py-0.5 text-[var(--ui-status-info)]">
                  {model.plan.currentStageLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="min-w-52 space-y-2">
            {showPlanSwitcher && model.availablePlans.length > 0 ? (
              <label className="relative block">
                <span className="mb-1 block text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {TEXT.switchPlan}
                </span>
                <select
                  className="w-full appearance-none rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-card)] py-2 pl-2.5 pr-8 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] outline-none focus:border-[var(--ui-status-info-border)]"
                  data-review-plan-select
                  onChange={event => onSelectPlan(event.currentTarget.value)}
                  value={model.plan.id}
                >
                  {viewState.activePlanOptions.length > 0 ? (
                    <optgroup label={TEXT.activePlans}>
                      {viewState.activePlanOptions.map(plan => (
                        <option key={plan.id} value={plan.id}>
                          {`${plan.title} · ${plan.statusLabel}`}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {viewState.archivedPlanOptions.length > 0 ? (
                    <optgroup label={TEXT.archivedPlans}>
                      {viewState.archivedPlanOptions.map(plan => (
                        <option key={plan.id} value={plan.id}>
                          {`${plan.title} · ${plan.statusLabel}`}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-2.5 right-2.5 h-3.5 w-3.5 text-[var(--ui-text-subtle)]"
                />
              </label>
            ) : null}
            <div className="flex justify-end gap-2">
              {model.plan.status === 'active' && onPausePlan ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)]"
                  data-pause-review-plan
                  onClick={onPausePlan}
                  type="button"
                >
                  <Pause aria-hidden="true" className="h-3 w-3" />
                  {TEXT.pause}
                </button>
              ) : model.plan.status === 'paused' && onResumePlan ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-action)]"
                  data-resume-review-plan
                  onClick={onResumePlan}
                  type="button"
                >
                  <Play aria-hidden="true" className="h-3 w-3" />
                  {TEXT.resume}
                </button>
              ) : model.plan.status === 'archived' && onRestorePlan ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-action)]"
                  data-restore-review-plan
                  onClick={onRestorePlan}
                  type="button"
                >
                  <ArchiveRestore aria-hidden="true" className="h-3 w-3" />
                  {TEXT.restore}
                </button>
              ) : null}
              {model.plan.status !== 'archived' &&
              model.plan.status !== 'generating' &&
              onArchivePlan ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
                  data-archive-review-plan
                  onClick={onArchivePlan}
                  type="button"
                >
                  <Archive aria-hidden="true" className="h-3 w-3" />
                  {TEXT.archive}
                </button>
              ) : null}
              {model.plan.status !== 'generating' && onDeletePlan ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-error)]"
                  data-delete-review-plan
                  onClick={onDeletePlan}
                  type="button"
                >
                  <Trash2 aria-hidden="true" className="h-3 w-3" />
                  {TEXT.delete}
                </button>
              ) : null}
              {model.plan.status === 'active' &&
              model.plan.completionAvailable &&
              onCompletePlan ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-success)]"
                  data-complete-review-plan
                  onClick={onCompletePlan}
                  type="button"
                >
                  <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
                  {TEXT.complete}
                </button>
              ) : null}
            </div>
          </div>
        </div>
        {scheduleWindow ? (
          <div
            className="mt-4 grid gap-2 border-t border-[var(--ui-border)] pt-4 sm:grid-cols-2 lg:grid-cols-4"
            data-review-plan-schedule-metrics
          >
            <article
              aria-label={`${TEXT.planWindow}：${scheduleWindow.rangeLabel}`}
              className="grid min-h-[4.5rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2.5"
              data-review-plan-schedule-metric="period"
            >
              <div className="min-w-0">
                <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {TEXT.planWindow}
                </p>
                <strong className="mt-1 block truncate text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                  {scheduleWindow.rangeLabel}
                </strong>
              </div>
              <div
                aria-label={`${TEXT.planWindow} ${scheduleElapsedPercent}%`}
                className="relative h-8 w-12"
                data-review-plan-schedule-timeline
                role="img"
              >
                <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--ui-border)]" />
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[var(--ui-status-info)]"
                  style={{ width: `${scheduleElapsedPercent}%` }}
                />
                <span
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--ui-status-info)] bg-[var(--ui-surface-raised)]"
                  data-review-plan-schedule-marker
                  style={{ left: `${scheduleElapsedPercent}%` }}
                />
              </div>
            </article>
            <article
              className="grid min-h-[4.5rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2.5"
              data-review-plan-schedule-metric="remaining"
            >
              <div className="min-w-0">
                <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {TEXT.distanceToGoal}
                </p>
                <strong className="mt-1 block truncate text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                  {scheduleWindow.remainingLabel}
                </strong>
              </div>
              <ChartFrame
                ariaLabel={translateI18nText(
                  'reviewPlan',
                  'ui.overview.scheduleRemainingChartAria',
                  'Distance to goal: {{remaining}} of {{duration}} days',
                  {
                    remaining: scheduleRemainingDays,
                    duration: scheduleDurationDays,
                  }
                )}
                className="h-12 w-12 shrink-0"
                fallbackItems={remainingChartFallbackItems}
                height={48}
                option={remainingChartOption}
              />
            </article>
            <article
              className="grid min-h-[4.5rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2.5"
              data-review-plan-schedule-metric="daily-investment"
            >
              <div className="min-w-0">
                <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {TEXT.dailyInvestment}
                </p>
                <strong className="mt-1 block truncate text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                  {scheduleWindow.dailyBudgetLabel}
                </strong>
              </div>
              <div
                aria-label={scheduleWindow.dailyBudgetLabel}
                className="flex h-8 items-center gap-1"
                data-review-plan-daily-investment-clock
                role="img"
              >
                {DAILY_INVESTMENT_TICKS.map(tick => (
                  <span
                    aria-hidden="true"
                    className="h-3 w-1 rounded-full bg-[var(--ui-status-info)] opacity-70"
                    data-review-plan-daily-investment-unit
                    key={tick}
                  />
                ))}
              </div>
            </article>
            <article
              className="grid min-h-[4.5rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg bg-[var(--ui-surface-raised)] px-3 py-2.5"
              data-review-plan-schedule-metric="training-scope"
            >
              <div className="min-w-0">
                <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                  {TEXT.trainingScope}
                </p>
                <strong className="mt-1 block truncate text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                  {scheduleWindow.cardCountLabel}
                </strong>
              </div>
              <div
                aria-label={scheduleWindow.cardCountLabel}
                className="grid w-[52px] shrink-0 grid-cols-7 gap-1"
                data-review-plan-training-scope-chart
                role="img"
              >
                {scheduleScopeUnits.map(unit => (
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full bg-[var(--ui-status-info)]"
                    data-review-plan-training-scope-unit
                    key={unit}
                  />
                ))}
              </div>
            </article>
          </div>
        ) : null}
      </header>

      <ReviewPlanOverviewStatus
        message={model.statusMessage}
        onRetryEvaluation={onRetryEvaluation}
        status={model.status}
      />

      <ReviewPlanActionCenter completionDelta={model.completionDelta} />
      <ReviewQueuePanel
        onOpenCard={onOpenCard}
        onCreatePlan={onCreatePlan}
        onStartReview={onStartReview}
        hasResumableAttempt={viewState.hasResumableAttempt}
        hasResumableSession={viewState.hasResumableSession}
        hasResumableAheadSession={viewState.hasResumableAheadSession}
        canResumeReview={viewState.canResumeReview}
        onResumeReview={onResumeReview}
        onRestartReview={onRestartReview}
        onStartReinforcement={onStartReinforcement}
        canStartReview={viewState.canStartReview}
        nextAction={model.nextAction}
        explanation={model.scheduleSummary.explanation}
        queue={model.queue}
        message={model.queueMessage}
        state={model.queueState}
        todayActivity={model.todayActivity}
      />
      {model.futureLoad ? (
        <ReviewPlanFutureLoad load={model.futureLoad} />
      ) : null}
      <ReviewPlanStages stages={model.stages} />
      <ReviewPlanReport
        memoryDistribution={model.memoryDistribution}
        metrics={model.metrics}
        recentGrowth={model.recentGrowth}
      />
      <ReviewPlanDiagnoses
        aiStatus={model.aiDiagnosisStatus}
        diagnoses={model.diagnoses}
        onOpenCard={onOpenCard}
        onRetryEvaluation={onRetryEvaluation}
      />
      <ReviewPlanScheduleExplanation />
    </main>
  );
};
