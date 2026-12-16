// 复习总览中的统一入口、正式队列与强化建议。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { ArrowRight, Layers3 } from 'lucide-react';
import type {
  ReviewPlanNextActionDisplayModel,
  ReviewQueueItemDisplayModel,
  ReviewTodayActivityDisplayModel,
} from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
  REVIEW_PLAN_SUBSECTION_TITLE,
} from '../reviewPlanVisualStyles';
import { ReviewQueueEntryActions } from './ReviewQueueEntryActions';
import { ReviewQueueGroups } from './ReviewQueueGroups';
import { ReviewQueueSummary } from './ReviewQueueSummary';
import { ReviewTodayActivityMatrix } from './ReviewTodayActivityMatrix';

/** 今日复习队列参数。 */
export interface ReviewQueuePanelProps {
  /** 调度器已经去重和排序的今日卡片。 */
  queue: ReviewQueueItemDisplayModel[];
  /** 队列正常、等待到期、为空、逾期或受计划状态限制。 */
  state: 'ready' | 'waiting' | 'empty' | 'overdue' | 'paused' | 'completed';
  /** 空队列、逾期或受限状态的解释。 */
  message?: string;
  /** 今日已经发生的练习历史，不参与当前队列。 */
  todayActivity?: ReviewTodayActivityDisplayModel;
  /** 调度器对今日正式任务排序原则的自然语言说明。 */
  explanation?: string;
  /** 打开一张卡片详情时触发，不改变正式队列顺序。 */
  onOpenCard: (cardId: string) => void;
  /** 从正式队首开始今日复习时触发。 */
  onStartReview: () => void;
  /** 恢复当前计划最近一次未完成练习。 */
  onResumeReview?: () => void;
  /** 明确放弃未完成练习并从当前正式队首重新开始。 */
  onRestartReview?: () => void;
  /** 当前计划是否存在可恢复的未完成练习。 */
  hasResumableAttempt?: boolean;
  /** 当前计划是否存在不依赖草稿 Attempt 的持久化活动会话。 */
  hasResumableSession?: boolean;
  /** 活动会话是否已经进入可提前复习批次。 */
  hasResumableAheadSession?: boolean;
  /** 当前计划生命周期是否允许恢复未完成练习。 */
  canResumeReview?: boolean;
  /** 当前计划结构和生命周期是否允许开始正式复习。 */
  canStartReview: boolean;
  /** 当前训练路径的唯一动作；考试不生成队列卡片。 */
  nextAction?: ReviewPlanNextActionDisplayModel;
  /** 通关后开始一轮巩固，或兼容旧版自主强化入口。 */
  onStartReinforcement?: () => void;
  /** 完成当前计划后创建新的训练计划。 */
  onCreatePlan?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queuePanel', {
  completed: '练习记录',
  completedDescription: '展示已经发生的练习记录。',
  completedAction: '新建复习计划',
  description:
    '正式到期卡必须现在复习；当前阶段需要补强的卡即使 FSRS 未到期也可以提前复习，原排期时间仍会保留。',
  emptyGroup: '当前没有卡片',
  completedAt: (value: string) => `完成于${value}`,
  currentMemory: (value: string) => `当前记忆：${value}`,
  estimatedDuration: (minutes: number) => `预计作答 ${minutes} 分钟`,
  formalQueue: '计划复习队列',
  later: '后续排期',
  laterDescription: '尚未到 FSRS 排期，只展示下次建议时间。',
  completedQueue: '今日复习已完成',
  emptyQueue: '今日暂无排期',
  now: '现在复习',
  nowDescription: '已到期或当前阶段可以立即练习。',
  ahead: '可提前复习',
  aheadDescription: '计划后续卡片，用户可以随时提前练习。',
  source: 'FSRS 与阶段任务聚合',
  title: '今日安排',
  legacyWorkload: '本轮待复习 {{count}} 张 · 预计 {{minutes}} 分钟',
});

const getQueueCardLabels = () => ({
  completed: TEXT.completed,
  completedAt: (value: string) =>
    translateI18nText(
      'reviewPlan',
      'ui.queuePanel.completedAt',
      '完成于{{value}}',
      { value }
    ),
  currentMemory: (value: string) =>
    translateI18nText(
      'reviewPlan',
      'ui.queuePanel.currentMemory',
      '当前记忆：{{value}}',
      { value }
    ),
  estimatedDuration: (minutes: number) =>
    translateI18nText(
      'reviewPlan',
      'ui.queuePanel.estimatedDuration',
      '预计作答 {{minutes}} 分钟',
      { minutes }
    ),
  selfRating: (value: string) =>
    translateI18nText(
      'reviewPlan',
      'ui.queuePanel.selfRating',
      '本次自评：{{value}}',
      { value }
    ),
});

/** 展示单一正式入口、先选卡的强化入口和可解释今日队列。 */
export const ReviewQueuePanel = ({
  queue,
  state,
  message,
  todayActivity,
  explanation,
  onOpenCard,
  onStartReview,
  onResumeReview,
  onRestartReview,
  hasResumableAttempt = false,
  hasResumableSession = false,
  hasResumableAheadSession = false,
  canResumeReview = false,
  canStartReview,
  nextAction,
  onStartReinforcement,
  onCreatePlan,
}: ReviewQueuePanelProps) => {
  const labels = getQueueCardLabels();
  // 当前队列是唯一执行真相源；mode 只决定是否推进 FSRS，不再拆成第二个入口。
  const formalQueue = queue;
  const completedQueue = formalQueue.filter(
    item => item.status === 'completed_today'
  );
  const readyQueue = formalQueue.filter(
    item => item.availability === 'ready' && item.status === 'pending'
  );
  const nowQueue = readyQueue.filter(
    item => item.recommendation?.kind !== 'ahead'
  );
  const aheadQueue = readyQueue.filter(
    item => item.recommendation?.kind === 'ahead'
  );
  const laterQueue = formalQueue.filter(
    item => item.availability === 'later' && item.status === 'pending'
  );
  const showCompletedQueue = !todayActivity;
  const completedCount = showCompletedQueue ? completedQueue.length : 0;
  const laterCount = laterQueue.length;
  const totalMinutes = nowQueue.reduce(
    (total, item) => total + item.estimatedMinutes,
    0
  );
  const legacyPendingFormalQueue = formalQueue.filter(
    item => item.status === 'pending'
  );
  const legacyTotalMinutes = legacyPendingFormalQueue.reduce(
    (total, item) => total + item.estimatedMinutes,
    0
  );
  const workloadLabel = todayActivity
    ? translateI18nText(
        'reviewPlan',
        'ui.queuePanel.currentRound',
        '本轮将复习 {{count}} 张 · 预计 {{minutes}} 分钟',
        { count: nowQueue.length, minutes: totalMinutes }
      )
    : translateI18nText(
        'reviewPlan',
        'ui.queuePanel.legacyWorkload',
        TEXT.legacyWorkload,
        {
          count: legacyPendingFormalQueue.length,
          minutes: legacyTotalMinutes,
        }
      );
  const formalQueueGroups = [
    {
      id: 'now',
      title: TEXT.now,
      description: TEXT.nowDescription,
      items: nowQueue,
    },
    ...(aheadQueue.length > 0
      ? [
          {
            id: 'ahead',
            title: TEXT.ahead,
            description: TEXT.aheadDescription,
            items: aheadQueue,
          },
        ]
      : []),
    {
      id: 'later',
      description: TEXT.laterDescription,
      title: TEXT.later,
      items: laterQueue,
    },
    ...(showCompletedQueue
      ? [
          {
            id: 'completed',
            title: TEXT.completedQueue,
            description: TEXT.completedDescription,
            items: completedQueue,
          },
        ]
      : []),
  ];
  return (
    <section
      className={REVIEW_PLAN_SECTION_SURFACE}
      data-overview-section="today-schedule"
      data-product-tour="today-schedule"
      data-review-queue-state={state}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            className={`flex items-center gap-2 ${REVIEW_PLAN_SECTION_TITLE}`}
          >
            <Layers3
              aria-hidden="true"
              className="h-4 w-4 text-[var(--ui-status-info)]"
            />
            {TEXT.title}
          </h3>
          <p className="mt-1 max-w-2xl text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.description}
          </p>
          {explanation ? (
            <p className="mt-1 max-w-2xl text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-info)]">
              {explanation}
            </p>
          ) : null}
        </div>
        <div className="text-right text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
          <p>{TEXT.source}</p>
        </div>
      </header>

      {message ? (
        <div
          className={`mt-3 rounded-md border px-3 py-2 text-[length:var(--ui-font-size-10px)] leading-4 ${
            state === 'overdue'
              ? 'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]'
              : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-subtle)]'
          }`}
          data-review-queue-message
        >
          {message}
        </div>
      ) : null}

      <ReviewQueueSummary
        aheadCount={aheadQueue.length}
        completedCount={completedCount}
        laterCount={laterCount}
        nowItems={nowQueue}
        workloadLabel={workloadLabel}
      >
        <ReviewQueueEntryActions
          canResumeReview={canResumeReview}
          canStartReview={canStartReview}
          hasAheadReady={aheadQueue.length > 0}
          hasCompletedToday={completedCount > 0}
          hasResumableAheadSession={hasResumableAheadSession}
          hasResumableAttempt={hasResumableAttempt}
          hasResumableSession={hasResumableSession}
          hasTodayReady={nowQueue.length > 0}
          nextAction={nextAction}
          onRestartReview={onRestartReview}
          onResumeReview={onResumeReview}
          onStartReinforcement={onStartReinforcement}
          onStartReview={onStartReview}
          state={state}
        />
      </ReviewQueueSummary>

      <div className="mt-5" data-review-queue-layout="single">
        <div data-review-queue-group="formal">
          <h4 className={REVIEW_PLAN_SUBSECTION_TITLE}>{TEXT.formalQueue}</h4>
          <ReviewQueueGroups
            groups={formalQueueGroups}
            labels={labels}
            onOpenCard={onOpenCard}
          />
        </div>
      </div>

      {todayActivity ? (
        <ReviewTodayActivityMatrix activity={todayActivity} />
      ) : null}

      {state === 'completed' && onCreatePlan ? (
        <div className="mt-3 flex justify-end">
          <button
            className="inline-flex items-center gap-2 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-3 py-2 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-action)]"
            data-create-review-plan
            onClick={onCreatePlan}
            type="button"
          >
            {TEXT.completedAction}
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </section>
  );
};
