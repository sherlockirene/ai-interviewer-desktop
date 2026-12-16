import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import type { ReviewPlanOverviewDisplayModel } from './reviewPlanDisplayModels';
import {
  formatReviewPlanDateTime,
  formatReviewPlanTime,
  reviewPlanModelText,
} from './reviewPlanModelText';

export const MEMORY_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.queue.memory',
  {
    new: '新卡',
    learning: '学习中',
    review: '巩固中',
    relearning: '再学习',
  }
);

/** 显示 FSRS 状态所属阶段，避免把调度类别误读为掌握度。 */
export const MEMORY_STAGE_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.queue.memoryStage',
  {
    new: '新卡',
    learning: '学习阶段',
    review: '复习阶段',
    relearning: '再学习阶段',
  }
);

export const RATING_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.queue.rating',
  {
    again: '需要重来',
    hard: '有些吃力',
    good: '掌握',
    easy: '轻松掌握',
  }
);

export const QUEUE_REASON_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.queue.reason',
  {
    overdue: '超过建议时间',
    due: '建议现在复习',
    near_due: '稍后可复习',
    scheduled: '后续排期',
    exam_failed: '考试未通过',
    stage_priority: '阶段补强',
    new_card: '首次复习',
  }
);

export const formatScheduleLabel = (
  /** 队列卡片的确定性入队原因。 */
  reasons: Array<keyof typeof QUEUE_REASON_LABEL>,
  /** 调度器给出的精确可练时间。 */
  availableAt: number | undefined,
  /** 用于区分今天与未来日期的当前时间。 */
  now: number,
  /** 队列真相源给出的当前/后续分组。 */
  availability: 'ready' | 'later'
): string => {
  if (reasons.includes('exam_failed'))
    return reviewPlanModelText(
      'queue.schedule.examFailedNow',
      '考试未通过 · 现在可复习'
    );
  if (reasons.includes('overdue'))
    return reviewPlanModelText('queue.schedule.overdue', '已超过建议复习时间');
  if (reasons.includes('due'))
    return reviewPlanModelText('queue.schedule.now', '现在可复习');
  if (
    availability === 'later' &&
    (reasons.includes('near_due') || reasons.includes('scheduled')) &&
    availableAt
  ) {
    return reviewPlanModelText(
      'queue.schedule.recommendedAt',
      '建议复习时间 {{time}}',
      { time: formatScheduleTime(availableAt, now) }
    );
  }
  if (
    reasons.includes('stage_priority') &&
    (reasons.includes('near_due') || reasons.includes('scheduled')) &&
    availableAt
  ) {
    return reviewPlanModelText(
      'queue.schedule.stageNowFormal',
      '阶段任务现在可复习 · 正式排期 {{time}}',
      { time: formatScheduleTime(availableAt, now) }
    );
  }
  if (
    (reasons.includes('near_due') || reasons.includes('scheduled')) &&
    availableAt
  )
    return reviewPlanModelText(
      'queue.schedule.recommendedAt',
      '建议复习时间 {{time}}',
      { time: formatScheduleTime(availableAt, now) }
    );
  if (reasons.includes('new_card'))
    return reviewPlanModelText(
      'queue.schedule.currentStageNewCard',
      '当前阶段新卡'
    );
  return reviewPlanModelText(
    'queue.schedule.nextStageExposure',
    '提前接触后续阶段'
  );
};

export const formatScheduleTime = (
  /** 需要展示的本地时间戳。 */
  timestamp: number | undefined,
  /** 用于判断是否为今天的当前时间。 */
  now: number
): string => {
  if (typeof timestamp !== 'number')
    return reviewPlanModelText('queue.schedule.later', '稍后');
  const date = new Date(timestamp);
  const today = new Date(now);
  const time = formatReviewPlanTime(date);
  return date.toDateString() === today.toDateString()
    ? reviewPlanModelText('queue.schedule.todayAt', '今天 {{time}}', { time })
    : formatReviewPlanDateTime(date);
};

const formatNextScheduleLabel = (
  /** 最新 FSRS 记忆状态给出的下次正式复习时间。 */ timestamp?: number
): string => {
  if (typeof timestamp !== 'number')
    return reviewPlanModelText(
      'queue.schedule.nextReviewWaiting',
      '下次时间等待 FSRS 排定'
    );
  const date = new Date(timestamp);
  return reviewPlanModelText('queue.schedule.nextAt', '下次 {{time}}', {
    time: formatReviewPlanDateTime(date),
  });
};

/** 格式化当天正式练习的完成时间，不把历史日期伪装成今天。 */
export const formatCompletedAtLabel = (
  /** 完成态 Attempt 的真实完成时间。 */
  timestamp: number,
  /** 总览本次聚合使用的当前时间。 */
  now: number
): string => {
  const date = new Date(timestamp);
  const today = new Date(now);
  const time = formatReviewPlanTime(date);
  return date.toDateString() === today.toDateString()
    ? reviewPlanModelText('queue.schedule.todayAt', '今天 {{time}}', { time })
    : formatReviewPlanDateTime(date);
};

/** 根据真实 FSRS 排期区分正常、再次到点与数据缺失三种完成态。 */
export const describeCompletedSchedule = (input: {
  /** 当前记忆状态给出的下次建议复习时间。 */
  dueAt?: number;
  /** 总览本次聚合使用的当前时间。 */
  now: number;
  /** 本次正式复习的用户自评。 */
  selfRatingLabel?: string;
}): string => {
  if (typeof input.dueAt !== 'number')
    return reviewPlanModelText(
      'queue.schedule.missingFsrs',
      '本次完成记录缺少 FSRS 排期，无法显示下次复习时间。'
    );
  if (input.dueAt <= input.now)
    return reviewPlanModelText(
      'queue.schedule.dueAgain',
      '这张卡已再次到达建议复习时间，可继续复习。'
    );
  const rating = input.selfRatingLabel
    ? reviewPlanModelText(
        'queue.schedule.completedAfterRating',
        '本次「{{rating}}」后，',
        { rating: input.selfRatingLabel }
      )
    : '';
  return `${rating}${reviewPlanModelText(
    'queue.schedule.fsrsScheduled',
    'FSRS 已安排在 {{time}} 再次复习。',
    { time: formatScheduleTime(input.dueAt, input.now) }
  )}`;
};

export const formatStageLabel = (
  /** 当前计划及有序阶段。 */
  bundle: ReviewPlanVersionBundle,
  /** 队列卡片关联的阶段标识。 */
  stageIds: string[]
): string => {
  const stages = stageIds
    .map(stageId => bundle.stages.find(stage => stage.id === stageId))
    .filter((stage): stage is ReviewPlanVersionBundle['stages'][number] =>
      Boolean(stage)
    )
    .sort((left, right) => left.order - right.order);
  return stages.length > 0
    ? stages
        .map(stage =>
          reviewPlanModelText(
            'queue.schedule.stageLabel',
            '第 {{order}} 阶段 · {{title}}',
            {
              order: stage.order,
              title: stage.title,
            }
          )
        )
        .join(' / ')
    : reviewPlanModelText('queue.schedule.unlinkedStage', '未关联阶段');
};

export const describeQueueArrangement = (input: {
  /** 队列卡片的确定性入队原因。 */
  reasons: Array<keyof typeof QUEUE_REASON_LABEL>;
  /** 当前共享队列项关联的全部有效计划。 */
  planIds: string[];
  /** 调度器记录的建议复习时间。 */
  availableAt?: number;
  /** 队列真相源给出的当前/后续分组。 */
  availability: 'ready' | 'later';
  /** 用于把来源计划标识转换成用户可读标题。 */
  availableBundles: ReviewPlanVersionBundle[];
  /** 计算超期自然日数的当前时间。 */
  now: number;
}): string => {
  if (input.reasons.includes('exam_failed')) {
    return reviewPlanModelText(
      'queue.arrangement.examFailed',
      '这张卡在模拟考试中未通过，已回到重点强化；本次强化不改变原 FSRS 排期。'
    );
  }
  if (input.reasons.includes('overdue')) {
    const planTitles = input.planIds.flatMap(planId => {
      const title = input.availableBundles.find(
        bundle => bundle.plan.id === planId
      )?.version.title;
      return title ? [title] : [];
    });
    const overdueDays = Math.max(
      1,
      Math.floor((input.now - (input.availableAt ?? input.now)) / 86_400_000)
    );
    if (planTitles.length > 1) {
      const titles = planTitles
        .map(title =>
          reviewPlanModelText('queue.arrangement.planTitle', '「{{title}}」', {
            title,
          })
        )
        .join(
          reviewPlanModelText('queue.arrangement.planTitleSeparator', '', {})
        );
      return reviewPlanModelText(
        'queue.arrangement.overdueMultiple',
        '这张卡在{{titles}}{{count}} 个复习计划中已经到期，已超过建议复习时间 {{days}} 天。只需完成一次，相关计划会同步更新，不会重复复习。',
        {
          titles,
          count: planTitles.length,
          days: overdueDays,
        }
      );
    }
    if (planTitles[0]) {
      return reviewPlanModelText(
        'queue.arrangement.overdueSingle',
        '这张卡来自「{{title}}」的复习任务，已超过建议复习时间 {{days}} 天。完成一次后，会同步更新所有引用该卡的计划。',
        { title: planTitles[0], days: overdueDays }
      );
    }
    return reviewPlanModelText(
      'queue.arrangement.overdueGeneric',
      '这张卡已超过建议复习时间 {{days}} 天，完成一次后会同步更新所有引用该卡的计划。',
      { days: overdueDays }
    );
  }
  if (input.reasons.includes('due'))
    return reviewPlanModelText(
      'queue.arrangement.due',
      '这张卡已到 FSRS 建议复习时间，适合现在巩固。'
    );
  if (
    input.availability === 'later' &&
    (input.reasons.includes('near_due') || input.reasons.includes('scheduled'))
  ) {
    return reviewPlanModelText(
      'queue.arrangement.future',
      '这张卡的正式复习时间在未来，保留在后续排期中，不提前进入当前复习。'
    );
  }
  if (
    input.reasons.includes('stage_priority') &&
    (input.reasons.includes('near_due') || input.reasons.includes('scheduled'))
  ) {
    const schedule =
      typeof input.availableAt === 'number'
        ? reviewPlanModelText(
            'queue.arrangement.stagePriorityAt',
            '在 {{time}}',
            { time: formatScheduleTime(input.availableAt, input.now) }
          )
        : reviewPlanModelText(
            'queue.arrangement.stagePriorityOriginal',
            '仍按原排期'
          );
    return reviewPlanModelText(
      'queue.arrangement.stagePriorityScheduled',
      '阶段任务现在可练；FSRS 排期保留{{schedule}}，不会因提前强化改变。',
      { schedule }
    );
  }
  if (input.reasons.includes('near_due'))
    return reviewPlanModelText(
      'queue.arrangement.nearDue',
      '这张卡今天稍后到期，保留在排期中但不会抢占当前练习。'
    );
  if (input.reasons.includes('scheduled'))
    return reviewPlanModelText(
      'queue.arrangement.scheduled',
      '这张卡的正式复习时间在未来，保留在后续排期中，不提前进入当前复习。'
    );
  if (input.reasons.includes('new_card'))
    return reviewPlanModelText(
      'queue.arrangement.newCard',
      '这张卡属于当前训练阶段，尚未建立记忆状态。'
    );
  return reviewPlanModelText(
    'queue.arrangement.fallback',
    '当前到期任务较少，用剩余预算提前接触后续阶段。'
  );
};

export const describeScheduleSummary = (
  /** 已经映射为用户可读信息的今日队列。 */
  queue: ReviewPlanOverviewDisplayModel['queue'],
  /** 受每日负担上限顺延的候选卡数。 */
  deferredCount: number
): string => {
  const overdue = queue.filter(item =>
    item.reasonCodes?.includes('overdue')
  ).length;
  const stagePriority = queue.filter(
    item =>
      item.status === 'pending' &&
      item.availability === 'ready' &&
      item.reasonCodes?.includes('stage_priority')
  ).length;
  const clauses = [
    overdue > 0
      ? reviewPlanModelText(
          'queue.summary.overdue',
          '先处理 {{count}} 张逾期卡',
          {
            count: overdue,
          }
        )
      : reviewPlanModelText('queue.summary.noOverdue', '当前没有逾期卡'),
    reviewPlanModelText('queue.summary.fsrs', '再按 FSRS 到期时间安排巩固'),
    stagePriority > 0
      ? reviewPlanModelText(
          'queue.summary.stageExposure',
          '剩余预算提前接触 {{count}} 张后续阶段卡',
          { count: stagePriority }
        )
      : reviewPlanModelText(
          'queue.summary.noStageExposure',
          '暂不额外引入后续阶段卡'
        ),
    deferredCount > 0
      ? reviewPlanModelText(
          'queue.summary.deferred',
          '另有 {{count}} 张候选卡受每日负担上限顺延',
          { count: deferredCount }
        )
      : undefined,
  ].filter((clause): clause is string => Boolean(clause));
  return `${clauses.join(
    reviewPlanModelText('queue.summary.separator', '，')
  )}${reviewPlanModelText('queue.summary.suffix', '。')}`;
};

export { formatNextScheduleLabel };
