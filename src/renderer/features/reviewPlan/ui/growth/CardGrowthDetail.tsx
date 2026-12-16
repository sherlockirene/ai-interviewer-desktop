// Growth 负责复习会话外壳与成长概览，PracticeCard 负责一题一卡交互。
import i18n from 'i18n';
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  Activity,
  ArrowLeft,
  Clock3,
  History,
  Pause,
  Sparkles,
} from 'lucide-react';
import type { CardGrowthDisplayModel } from '../../model/reviewPlanDisplayModels';
import { PracticeCard, type PracticeCardProps } from '../practice/PracticeCard';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';
import { CardGrowthActivityChart } from './CardGrowthActivityChart';
import { CardGrowthCoverageChart } from './CardGrowthCoverageChart';
import { CardGrowthLatestScoreChart } from './CardGrowthLatestScoreChart';
import { CardGrowthTrendChart } from './CardGrowthTrendChart';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.growth', {
  ariaTrend:
    'Entry baseline, AI scores, and self-rating growth curve for this card',
  ariaActivity: 'Calendar heatmap of actual practice dates and next review',
  ariaCoverage: 'Share of practice attempts with a valid AI review',
  ariaLatestScore: 'Latest valid AI review score',
  activityEmpty: 'No practice dates available yet.',
  practiceRhythm: 'Practice rhythm',
  practiceDay: 'Practice day',
  practiceDays: '{{count}} active days',
  coverageCovered: 'Reviewed',
  coveragePending: 'Pending',
  cardGrowth: 'Card Growth',
  noScore:
    'No valid AI scores yet. Switch historical answers below to generate an AI review.',
  pause: 'Pause review',
  back: 'Back to review overview',
  detail: 'Card detail',
  practice: 'Focused review',
  scoreGrowth: 'Practice growth trend',
  singleScore:
    'Only one valid AI score is available; a trend is not available yet.',
  trendExplanation:
    'AI scores, self-rating changes, and the entry baseline use separate visual semantics; missing records are not invented.',
  title: 'Card growth details',
  baseline: 'Entry baseline',
  attemptCount: 'Total practices',
  aiCoverage: 'AI review coverage',
  latestScore: 'Latest valid score',
  scoreRemainder: 'Remaining score points',
  nextReview: 'Next review',
  missing: 'Unavailable',
  unscheduled: 'Not scheduled',
});

/** 卡片成长页面参数。 */
export interface CardGrowthDetailProps
  extends Omit<PracticeCardProps, 'model'> {
  /** 成长概览与其下完整 Practice 卡片的统一展示模型。 */
  model: CardGrowthDisplayModel;
  /** 用户暂停当前复习队列。 */
  onPausePractice: () => void;
  /** 专注复习或不产生新 Attempt 的只读详情。 */
  interactionMode?: 'practice' | 'detail';
  /** 是否展示 Growth 自带的旧会话栏；独立专注页由页面壳统一展示。 */
  showSessionHeader?: boolean;
}

/** 揭晓前只展示 Practice，揭晓后在同一页面增加成长概览和复盘详情。 */
export const CardGrowthDetail = ({
  model,
  onPausePractice,
  interactionMode = 'practice',
  showSessionHeader = true,
  ...practiceProps
}: CardGrowthDetailProps) => {
  const isDetail = interactionMode === 'detail';
  const { practice } = model;
  const isRevealed = practice.referenceVisibility === 'revealed';
  const validScoreCount = model.trend.filter(
    point => point.score !== undefined
  ).length;
  const chartItems =
    model.trend.length > 0
      ? model.trend
      : model.baselineScore === undefined
        ? []
        : [
            {
              attemptId: `baseline:${practice.card.id}`,
              label: TEXT.baseline,
            },
          ];
  const trendStatusMessage =
    validScoreCount === 0
      ? TEXT.noScore
      : validScoreCount === 1
        ? TEXT.singleScore
        : validScoreCount < model.summary.attemptCount
          ? translateI18nText(
              'reviewPlan',
              'ui.legacy.growth.partialScores',
              'Some practices have no valid AI score; the trend shows {{count}} real data points.',
              { count: validScoreCount }
            )
          : undefined;
  const practiceTimestamps = practice.attemptHistory.items.flatMap(attempt =>
    attempt.status === 'done' && typeof attempt.startedAt === 'number'
      ? [attempt.startedAt]
      : []
  );
  const latestValidScore = model.trend.findLast(
    point => point.score !== undefined
  )?.score;
  const growthOverview = isRevealed ? (
    <section className="space-y-3" data-growth-overview>
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <p className="text-[length:var(--ui-font-size-10px)] uppercase tracking-[0.18em] text-[var(--ui-status-info)]">
            {TEXT.cardGrowth}
          </p>
          <h1 className="mt-1 text-base font-semibold text-[var(--ui-text-primary)]">
            {TEXT.title}
          </h1>
        </div>
      </div>
      <div
        className="grid w-full min-w-0 items-stretch gap-3 lg:grid-cols-[1fr_1.25fr]"
        data-growth-summary-grid
      >
        <div className="grid min-w-0 content-start gap-2">
          <section
            className={`${REVIEW_PLAN_SUPPORT_SURFACE} min-w-0 p-4`}
            data-growth-summary-item={TEXT.attemptCount}
          >
            <div className="mb-1 flex items-center gap-1.5 text-sm font-medium text-[var(--ui-text-primary)]">
              <Activity
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
              />
              {TEXT.practiceRhythm}
            </div>
            <CardGrowthActivityChart
              ariaLabel={TEXT.ariaActivity}
              attemptTimestamps={practiceTimestamps}
              emptyLabel={TEXT.activityEmpty}
              formatPracticeDaysLabel={count =>
                translateI18nText(
                  'reviewPlan',
                  'ui.legacy.growth.practiceDays',
                  '{{count}} active days · last 16 weeks',
                  { count }
                )
              }
              locale={i18n.resolvedLanguage ?? i18n.language ?? 'en'}
              nextLabel={TEXT.nextReview}
              nextReviewAtTimestamp={model.summary.nextReviewAtTimestamp}
              nextReviewValueLabel={
                model.summary.nextReviewLabel ?? TEXT.unscheduled
              }
              practiceCountLabel={TEXT.attemptCount}
              practiceDayLabel={TEXT.practiceDay}
              totalCount={model.summary.attemptCount}
              totalCountValueLabel={translateI18nText(
                'reviewPlan',
                'ui.legacy.growth.attemptCountValue',
                '{{count}} practices',
                { count: model.summary.attemptCount }
              )}
            />
          </section>
          <div className="grid min-w-0 grid-cols-2 gap-2">
            <section
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} min-w-0 p-4`}
              data-growth-summary-item={TEXT.aiCoverage}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <h2 className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-[var(--ui-text-primary)]">
                  <Sparkles
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[var(--ui-status-info)]"
                  />
                  {TEXT.aiCoverage}
                </h2>
              </div>
              <CardGrowthCoverageChart
                ariaLabel={translateI18nText(
                  'reviewPlan',
                  'ui.legacy.growth.ariaCoverage',
                  'AI reviews cover {{covered}} of {{total}} practices',
                  {
                    covered: validScoreCount,
                    total: model.summary.attemptCount,
                  }
                )}
                coveredCount={validScoreCount}
                coveredLabel={TEXT.coverageCovered}
                emptyLabel={TEXT.missing}
                pendingLabel={TEXT.coveragePending}
                totalCount={model.summary.attemptCount}
              />
            </section>
            <section
              className={`${REVIEW_PLAN_SUPPORT_SURFACE} flex min-w-0 flex-col p-4`}
              data-growth-summary-item={TEXT.latestScore}
            >
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-[var(--ui-text-primary)]">
                <History
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
                />
                {TEXT.latestScore}
              </h2>
              <div
                className="flex min-h-36 flex-1 items-center justify-center"
                data-growth-latest-score-chart="ring"
              >
                {latestValidScore === undefined ? (
                  <div className="flex h-24 w-24 items-center justify-center text-sm font-medium text-[var(--ui-text-subtle)]">
                    {TEXT.missing}
                  </div>
                ) : (
                  <CardGrowthLatestScoreChart
                    ariaLabel={translateI18nText(
                      'reviewPlan',
                      'ui.legacy.growth.ariaLatestScore',
                      'Latest valid AI review score: {{score}}',
                      { score: latestValidScore }
                    )}
                    height={144}
                    label={TEXT.latestScore}
                    remainingLabel={TEXT.scoreRemainder}
                    value={latestValidScore}
                  />
                )}
              </div>
            </section>
          </div>
          {model.statusMessage ? (
            <p
              className="rounded-lg border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-10px)] leading-5 text-[var(--ui-status-warning)]"
              data-growth-status-message
            >
              {model.statusMessage}
            </p>
          ) : null}
        </div>
        <div
          className={`w-full min-w-0 overflow-hidden ${REVIEW_PLAN_SUPPORT_SURFACE} p-4`}
          data-growth-score-panel
        >
          <h2 className="text-xs font-medium text-[var(--ui-text-primary)]">
            {TEXT.scoreGrowth}
          </h2>
          <p className="mt-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {TEXT.trendExplanation}
          </p>
          {trendStatusMessage && chartItems.length > 0 ? (
            <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-info)]">
              {trendStatusMessage}
            </p>
          ) : null}
          {chartItems.length > 0 ? (
            <CardGrowthTrendChart
              ariaLabel={TEXT.ariaTrend}
              baselineScore={model.baselineScore}
              height={232}
              items={chartItems}
            />
          ) : (
            <div
              className="flex h-[232px] items-center justify-center rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-6 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
              data-growth-trend-empty
            >
              {TEXT.noScore}
            </div>
          )}
        </div>
      </div>
    </section>
  ) : null;

  return (
    <main
      className="mx-auto w-full max-w-6xl space-y-4 pb-8"
      data-card-growth-detail={practice.card.id}
    >
      {showSessionHeader ? (
        <header
          className="flex flex-wrap items-center justify-between gap-2 px-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
          data-growth-session-header
        >
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="rounded border border-[var(--ui-series-3-border)] bg-[var(--ui-series-3-surface)] px-1.5 py-0.5 text-[var(--chart-3)]">
              {isDetail ? TEXT.detail : TEXT.practice}
            </span>
            <span>{practice.card.sourceLabel}</span>
            <strong className="font-medium text-[var(--ui-text-primary)]">
              {`${practice.queueProgress.current} / ${practice.queueProgress.total}`}
            </strong>
            <span>
              <Clock3 aria-hidden="true" className="mr-1 inline h-3 w-3" />
              {translateI18nText(
                'reviewPlan',
                'ui.legacy.growth.remainingMinutes',
                'About {{minutes}} minutes remaining',
                { minutes: practice.queueProgress.remainingMinutes }
              )}
            </span>
            <span data-prep-practice-count>
              {translateI18nText(
                'reviewPlan',
                'ui.legacy.growth.practicedCount',
                '{{count}} practices completed',
                { count: practice.attemptCount }
              )}
            </span>
          </span>
          <button
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
            onClick={onPausePractice}
            type="button"
          >
            {isDetail ? (
              <ArrowLeft aria-hidden="true" className="h-3 w-3" />
            ) : (
              <Pause aria-hidden="true" className="h-3 w-3" />
            )}
            {isDetail ? TEXT.back : TEXT.pause}
          </button>
        </header>
      ) : null}

      {growthOverview}
      <PracticeCard {...practiceProps} model={practice} />
    </main>
  );
};
