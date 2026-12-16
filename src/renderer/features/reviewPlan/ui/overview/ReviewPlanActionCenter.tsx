// 常驻展示最近一次复习结果，不承载下一张或强化入口。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  Activity,
  Brain,
  CalendarDays,
  CheckCircle2,
  Timer,
  TrendingUp,
} from 'lucide-react';
import type { ReviewPlanCompletionDeltaDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
  REVIEW_PLAN_SUPPORT_SURFACE,
} from '../reviewPlanVisualStyles';
import {
  ReviewPlanMemoryMetricsChart,
  ReviewPlanMemoryTransitionChart,
} from './ReviewPlanMemoryStateChart';
import {
  ReviewPlanReviewIntervalChart,
  ReviewPlanScheduleCalendar,
} from './ReviewPlanNextReviewCharts';
import { ReviewPlanScoreBreakdown } from './ReviewPlanScoreBreakdown';
import { ReviewPlanStageImpactChart } from './ReviewPlanStageImpactChart';

/** 最近一次复习结果参数。 */
export interface ReviewPlanActionCenterProps {
  /** 最近一次完成练习产生的变化。 */
  completionDelta?: ReviewPlanCompletionDeltaDisplayModel;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.actionCenter', {
  fresh: '刚刚保存',
  memory: 'FSRS 调度阶段',
  memoryMetrics: '稳定性与难度',
  nextReview: '下次正式复习',
  intervalTitle: '复习间隔',
  recent: '最近一次复习',
  selfRating: '用户自评',
  stageImpact: '阶段影响',
  practiceMode: {
    scheduled: '正式复习',
    reinforcement: '额外强化',
    consolidation: '巩固练习',
    exam: '模拟考试',
  },
  ratingDirectionStart: '需复习',
  ratingDirectionEnd: '更熟练',
});

const RATING_LABEL = createI18nTextProxy(
  'reviewPlan',
  'ui.practiceRating.options',
  {
    again: { label: '重来' },
    hard: { label: '困难' },
    good: { label: '掌握' },
    easy: { label: '轻松' },
  }
);

const clampPercentage = (value: number): number =>
  Math.max(0, Math.min(100, value));

const ratingSteps = ['again', 'hard', 'good', 'easy'] as const;
const ratingStepTone: Record<
  (typeof ratingSteps)[number],
  { bar: string; label: string; ring: string; surface: string }
> = {
  again: {
    bar: 'bg-[var(--ui-status-error)]',
    label: 'text-[var(--ui-status-error)]',
    ring: 'ring-[var(--ui-status-error)]',
    surface: 'bg-[var(--ui-status-error-surface)]',
  },
  hard: {
    bar: 'bg-[var(--ui-status-warning)]',
    label: 'text-[var(--ui-status-warning)]',
    ring: 'ring-[var(--ui-status-warning)]',
    surface: 'bg-[var(--ui-status-warning-surface)]',
  },
  good: {
    bar: 'bg-[var(--ui-status-success)]',
    label: 'text-[var(--ui-status-success)]',
    ring: 'ring-[var(--ui-status-success)]',
    surface: 'bg-[var(--ui-status-success-surface)]',
  },
  easy: {
    bar: 'bg-[var(--ui-status-info)]',
    label: 'text-[var(--ui-status-info)]',
    ring: 'ring-[var(--ui-status-info)]',
    surface: 'bg-[var(--ui-status-info-surface)]',
  },
};

/** 把五类结果按信息量排成紧凑分区，卡片高度由图表内容决定。 */
export const ReviewPlanActionCenter = ({
  completionDelta,
}: ReviewPlanActionCenterProps) => {
  if (!completionDelta) return null;

  const stageProgressPercent =
    typeof completionDelta.stageProgressPercent === 'number'
      ? clampPercentage(completionDelta.stageProgressPercent)
      : undefined;

  return (
    <section
      className={REVIEW_PLAN_SECTION_SURFACE}
      data-overview-section="recent-result"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            className={`flex items-center gap-2 ${REVIEW_PLAN_SECTION_TITLE}`}
          >
            <CheckCircle2
              aria-hidden="true"
              className="h-3.5 w-3.5 text-[var(--ui-status-success)]"
            />
            {TEXT.recent}
          </h3>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-secondary)]">
            {completionDelta.cardTitle}
          </p>
          <p className="mt-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {TEXT.practiceMode[completionDelta.practiceMode]}
          </p>
        </div>
        {completionDelta.isFresh ? (
          <span className="rounded bg-[var(--ui-status-success-surface)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-success)]">
            {TEXT.fresh}
          </span>
        ) : null}
      </header>

      <div className="mt-3 grid gap-2.5" data-recent-result-composition>
        <div
          className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-2"
          data-recent-result-primary-row
        >
          <article
            className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-40 flex-col p-3.5`}
            data-recent-result-card="score"
          >
            <p className="text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-secondary)]">
              {translateI18nText(
                'reviewPlan',
                'ui.actionCenter.aiScore',
                'AI 评分'
              )}
            </p>
            <ReviewPlanScoreBreakdown
              aiScore={completionDelta.aiScore}
              baselineScore={completionDelta.baselineScore}
              scoreDelta={completionDelta.scoreDelta}
              scoreDimensions={completionDelta.scoreDimensions}
            />
          </article>

          <div
            className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-2 lg:grid-rows-2"
            data-recent-result-companion-grid
          >
            <article
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-36 flex-col p-3.5`}
              data-recent-result-card="memory-state"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  {TEXT.memory}
                </p>
                <Brain
                  aria-hidden="true"
                  className="h-4 w-4 text-[var(--ui-status-info)]"
                />
              </div>
              <ReviewPlanMemoryTransitionChart
                afterState={completionDelta.memoryStateAfterLabel}
                beforeState={completionDelta.memoryStateBeforeLabel}
              />
            </article>

            <article
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-36 flex-col p-3.5`}
              data-recent-result-card="memory-metrics"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  {TEXT.memoryMetrics}
                </p>
                <Activity
                  aria-hidden="true"
                  className="h-4 w-4 text-[var(--ui-status-info)]"
                />
              </div>
              <ReviewPlanMemoryMetricsChart
                difficultyAfter={completionDelta.memoryDifficultyAfter}
                difficultyBefore={completionDelta.memoryDifficultyBefore}
                stabilityAfter={completionDelta.memoryStabilityAfterDays}
                stabilityBefore={completionDelta.memoryStabilityBeforeDays}
              />
            </article>

            <article
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-36 flex-col p-3.5`}
              data-recent-result-card="review-interval"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  {TEXT.intervalTitle}
                </p>
                <Timer
                  aria-hidden="true"
                  className="h-4 w-4 text-[var(--ui-status-info)]"
                />
              </div>
              <ReviewPlanReviewIntervalChart
                intervalDays={completionDelta.nextReviewIntervalDays}
              />
            </article>

            <article
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-36 flex-col p-3.5`}
              data-recent-result-card="next-review"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  {TEXT.nextReview}
                </p>
                <CalendarDays
                  aria-hidden="true"
                  className="h-4 w-4 text-[var(--ui-text-secondary)]"
                />
              </div>
              <ReviewPlanScheduleCalendar
                completedAtLabel={completionDelta.completedAtLabel}
                completedAtTimestamp={completionDelta.completedAtTimestamp}
                intervalDays={completionDelta.nextReviewIntervalDays}
                nextReviewAtTimestamp={completionDelta.nextReviewAtTimestamp}
                nextReviewLabel={completionDelta.nextReviewLabel}
              />
            </article>
          </div>
        </div>

        <div
          className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12"
          data-recent-result-secondary-row
        >
          <article
            className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-32 flex-col p-3.5 sm:col-span-2 lg:col-span-9`}
            data-recent-result-card="stage-impact"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                {TEXT.stageImpact}
              </p>
              <TrendingUp
                aria-hidden="true"
                className="h-4 w-4 text-[var(--ui-status-warning)]"
              />
            </div>
            <ReviewPlanStageImpactChart
              criteria={completionDelta.stageCriteria}
              fallbackLabel={completionDelta.stageImpactLabel}
              progressPercent={stageProgressPercent}
              satisfiedRuleCount={completionDelta.stageSatisfiedRuleCount}
              stageLabel={completionDelta.stageLabel}
              totalRuleCount={completionDelta.stageTotalRuleCount}
            />
          </article>

          <article
            className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-h-28 flex-col p-3.5 sm:col-span-2 lg:col-span-3`}
            data-recent-result-card="self-rating"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                {TEXT.selfRating}
              </p>
              <strong
                className={`text-[length:var(--ui-font-size-11px)] font-semibold ${completionDelta.selfRating ? ratingStepTone[completionDelta.selfRating].label : 'text-[var(--ui-text-secondary)]'}`}
              >
                {completionDelta.selfRatingLabel}
              </strong>
            </div>
            <div
              aria-label={`${completionDelta.selfRatingLabel}: ${ratingSteps.map(step => translateI18nText('reviewPlan', `ui.practiceRating.options.${step}.label`, RATING_LABEL[step].label)).join('、')}`}
              className="mt-3 grid flex-1 grid-cols-4 items-center gap-2"
              data-current-rating={completionDelta.selfRating ?? 'missing'}
              data-recent-rating-scale
              role="img"
            >
              {ratingSteps.map(step => (
                <span className="flex min-w-0 flex-col gap-1.5" key={step}>
                  <span
                    className={`grid h-7 w-full place-items-center rounded-md ${ratingStepTone[step].surface} ${completionDelta.selfRating === step ? `ring-1 ${ratingStepTone[step].ring}` : 'opacity-65'}`}
                    data-rating-step={step}
                    data-rating-active={completionDelta.selfRating === step}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full ${ratingStepTone[step].bar} ${completionDelta.selfRating === step ? 'h-3 w-3' : ''}`}
                    />
                  </span>
                  <span
                    className={`truncate text-center text-[length:var(--ui-font-size-10px)] ${completionDelta.selfRating === step ? ratingStepTone[step].label : 'text-[var(--ui-text-subtle)]'}`}
                    data-rating-step-label
                  >
                    {translateI18nText(
                      'reviewPlan',
                      `ui.practiceRating.options.${step}.label`,
                      RATING_LABEL[step].label
                    )}
                  </span>
                </span>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="mt-1.5 flex items-center gap-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
              data-recent-rating-axis
            >
              <span>{TEXT.ratingDirectionStart}</span>
              <span className="h-px flex-1 bg-[var(--ui-border)]" />
              <span>{TEXT.ratingDirectionEnd}</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
