// 今日练习事件的紧凑矩阵，只展示历史结果，不参与当前复习队列。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import type { ReviewTodayActivityDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_META_TEXT,
  REVIEW_PLAN_SUBSECTION_TITLE,
} from '../reviewPlanVisualStyles';

/** 今日练习矩阵参数。 */
export interface ReviewTodayActivityMatrixProps {
  /** 已聚合的今日历史练习展示数据。 */
  activity: ReviewTodayActivityDisplayModel;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.todayActivity', {
  title: '练习记录',
  description: '记录已经发生的练习，不代表当前仍需复习的卡片。',
  empty: '今天还没有完成练习。',
  resultLegend: '练习自评结果',
  resultOrder: '每行按时间从左到右',
  resultTone: {
    mastery: '掌握',
    easy: '轻松',
    hard: '困难',
    again: '重来',
  },
});

const formatCardCount = (count: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.todayActivity.cardCount',
    '{{count}} cards',
    {
      count,
    }
  );
const formatPracticeCount = (count: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.todayActivity.practiceCount',
    '{{count}} practices',
    { count }
  );
const formatProgressedCriteria = (count: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.todayActivity.progressedCriteria',
    'Advanced {{count}} criteria',
    { count }
  );
const formatResult = (label: string, index: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.todayActivity.result',
    'Attempt {{index}}: {{label}}',
    { index: index + 1, label }
  );
const formatPracticeTimes = (count: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.todayActivity.practiceTimes',
    '{{count}} times',
    {
      count,
    }
  );

const RESULT_TONES = ['mastery', 'easy', 'hard', 'again'] as const;

const RESULT_MARKER_CLASS_BY_TONE = {
  mastery: 'rounded-full bg-[var(--ui-status-success)]',
  easy: 'rotate-45 rounded-[1px] bg-[var(--ui-status-success)]',
  hard: 'rounded-sm bg-[var(--ui-status-warning)]',
  again: 'rounded-full border border-[var(--ui-status-error)]',
} as const;

/** 展示固定高度、可滚动的今日练习结果矩阵。 */
export const ReviewTodayActivityMatrix = ({
  activity,
}: ReviewTodayActivityMatrixProps) => (
  <section className="mt-5" data-today-activity>
    <header className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h4 className={REVIEW_PLAN_SUBSECTION_TITLE}>{TEXT.title}</h4>
        <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
          {TEXT.description}
        </p>
      </div>
      <div
        className={`flex flex-wrap justify-end gap-1.5 ${REVIEW_PLAN_META_TEXT}`}
        data-today-activity-summary
      >
        <span>{formatCardCount(activity.cardCount)}</span>
        <span aria-hidden="true">·</span>
        <span>{formatPracticeCount(activity.practiceCount)}</span>
        <span aria-hidden="true">·</span>
        <span className="text-[var(--ui-status-success)]">
          {formatProgressedCriteria(activity.progressedCriteriaCount)}
        </span>
      </div>
    </header>

    {activity.records.length > 0 ? (
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p
          className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]"
          data-today-activity-sequence
        >
          {TEXT.resultOrder}
        </p>
        <ul
          aria-label={TEXT.resultLegend}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]"
          data-today-activity-legend
        >
          {RESULT_TONES.map(tone => (
            <li
              className="inline-flex items-center gap-1.5"
              data-today-activity-legend-item={tone}
              key={tone}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 ${RESULT_MARKER_CLASS_BY_TONE[tone]}`}
                data-today-activity-legend-marker
              />
              <span>{TEXT.resultTone[tone]}</span>
            </li>
          ))}
        </ul>
      </div>
    ) : null}

    <div
      className="mt-3 grid max-h-64 grid-cols-1 gap-x-3 gap-y-1 overflow-y-auto pr-1 md:grid-cols-2 xl:grid-cols-3"
      data-today-activity-scroll
    >
      {activity.records.length === 0 ? (
        <p className="py-4 text-center text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
          {TEXT.empty}
        </p>
      ) : null}
      {activity.records.map(record => (
        <div
          className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-1 py-2"
          data-today-activity-row
          key={record.id}
          title={record.title}
        >
          <span className="min-w-0 truncate text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)]">
            {record.title}
          </span>
          <span
            aria-label={record.resultTones
              .map((tone, index) => formatResult(TEXT.resultTone[tone], index))
              .join('、')}
            className="flex shrink-0 items-center gap-1"
          >
            {record.resultTones.map((tone, index) => (
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 ${RESULT_MARKER_CLASS_BY_TONE[tone]}`}
                data-today-activity-result={tone}
                key={`${record.id}-${tone}-${index}`}
              />
            ))}
          </span>
          <span className="text-[length:var(--ui-font-size-9px)] tabular-nums text-[var(--ui-text-subtle)]">
            {formatPracticeTimes(record.practiceCount)}
          </span>
        </div>
      ))}
    </div>
  </section>
);
