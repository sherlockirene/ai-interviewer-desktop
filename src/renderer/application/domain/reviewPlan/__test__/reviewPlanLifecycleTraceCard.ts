// 真实链路卡片投影：集中处理领域枚举和卡片字段的可读化。
import type {
  ReviewPlanLifecycleTraceCard,
  ReviewPlanLifecycleTraceExam,
} from './reviewPlanLifecycleTraceTypes';
import {
  cardLabel,
  createTraceAttempt,
  createTraceBundle,
} from './reviewPlanLifecycleTraceFixture';
import type { mapReviewPlanQueue } from 'renderer/features/reviewPlan/model/reviewPlanQueueMapper';

export const STAGE_LABEL: Record<string, string> = {
  baseline: '基线摸底',
  focus: '重点强化',
  exam: '模拟考试',
  completed: '计划已完成',
};

const PRIORITY_LABEL: Record<string, string> = {
  high: '高优先级',
  medium: '普通优先级',
  low: '低优先级',
};

const PRACTICE_MODE_LABEL: Record<string, string> = {
  scheduled: '正式复习',
  reinforcement: '阶段补强',
  consolidation: '巩固练习',
  exam: '模拟考试',
};

const QUEUE_STATE_LABEL: Record<string, string> = {
  pending: '待复习',
  completed_today: '今日已完成',
};

// 报告是离线产物，不能依赖测试结束时的全局语言状态。
const TRACE_MEMORY_LABEL: Record<string, string> = {
  new: '新卡',
  New: '新卡',
  learning: '学习中',
  Learning: '学习中',
  review: '巩固中',
  Review: '巩固中',
  relearning: '再学习',
  Relearning: '再学习',
};

const TRACE_RATING_LABEL: Record<string, string> = {
  again: '需要重来',
  hard: '有些吃力',
  good: '掌握',
  easy: '轻松掌握',
};

const TRACE_QUEUE_REASON_LABEL: Record<string, string> = {
  overdue: '超过建议时间',
  due: '建议现在复习',
  near_due: '稍后可复习',
  scheduled: '后续排期',
  exam_failed: '考试未通过',
  stage_priority: '阶段补强',
  new_card: '首次复习',
};

const pad = (value: number): string => String(value).padStart(2, '0');

const formatTraceDateTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const formatTraceScheduleLabel = (input: {
  reasons: readonly string[];
  availableAt?: number;
  availability: 'ready' | 'later';
  now: number;
  queueState: string;
  dynamicLabel?: string;
}): string => {
  const reasons = input.reasons;
  if (reasons.includes('exam_failed')) return '考试未通过 · 现在可复习';
  if (reasons.includes('overdue')) return '已超过建议复习时间';
  if (reasons.includes('due')) return '现在可复习';
  if (
    input.availability === 'later' &&
    (reasons.includes('near_due') || reasons.includes('scheduled')) &&
    typeof input.availableAt === 'number'
  ) {
    return `建议复习时间 ${formatTraceDateTime(input.availableAt)}`;
  }
  if (
    reasons.includes('stage_priority') &&
    (reasons.includes('near_due') || reasons.includes('scheduled')) &&
    typeof input.availableAt === 'number'
  ) {
    return `阶段任务现在可复习 · 正式排期 ${formatTraceDateTime(input.availableAt)}`;
  }
  if (
    (reasons.includes('near_due') || reasons.includes('scheduled')) &&
    typeof input.availableAt === 'number'
  ) {
    return `建议复习时间 ${formatTraceDateTime(input.availableAt)}`;
  }
  if (reasons.includes('new_card')) return '当前阶段新卡';
  if (input.queueState === 'completed_today') {
    if (
      typeof input.availableAt === 'number' &&
      input.availableAt <= input.now
    ) {
      return '这张卡已再次到达建议复习时间，可继续复习。';
    }
    if (typeof input.availableAt === 'number') {
      return `FSRS 已安排在 ${formatTraceDateTime(input.availableAt)} 再次复习。`;
    }
  }
  if (input.dynamicLabel) {
    if (input.dynamicLabel.startsWith('Next ')) {
      return `下次 ${input.dynamicLabel.slice('Next '.length)}`;
    }
    if (input.dynamicLabel.startsWith('下次 ')) return input.dynamicLabel;
  }
  return '提前接触后续阶段';
};

export const joinCardIds = (cardIds: readonly string[]): string =>
  cardIds.length > 0 ? cardIds.join('、') : '无';

export const toTraceCards = (input: {
  bundle: ReturnType<typeof createTraceBundle>;
  attempts: ReturnType<typeof createTraceAttempt>[];
  mappedQueue: ReturnType<typeof mapReviewPlanQueue>;
  exam?: ReviewPlanLifecycleTraceExam;
  now: number;
}): ReviewPlanLifecycleTraceCard[] => {
  const latestAttemptByCardId = new Map<
    string,
    (typeof input.attempts)[number]
  >();
  for (const attempt of input.attempts) {
    const previous = latestAttemptByCardId.get(attempt.cardId);
    if (
      !previous ||
      (attempt.completedAt ?? attempt.startedAt) >=
        (previous.completedAt ?? previous.startedAt)
    ) {
      latestAttemptByCardId.set(attempt.cardId, attempt);
    }
  }
  const queueByCardId = new Map(
    input.mappedQueue.queue.map(item => [item.cardId, item])
  );
  return input.bundle.cards.map(card => {
    const queueItem = queueByCardId.get(card.cardId);
    const latest = latestAttemptByCardId.get(card.cardId);
    const stage = input.bundle.stages.find(stage => stage.id === card.stageId);
    const examResult = input.exam?.resultByCardId[cardLabel(card.cardId)];
    const practiceMode = queueItem?.mode;
    const queueState = queueItem?.status ?? 'not_in_queue';
    const queueReasons = queueItem?.reasonCodes ?? [];
    return {
      id: cardLabel(card.cardId),
      cardId: card.cardId,
      stageId: card.stageId,
      stageLabel: stage
        ? `第 ${stage.order} 阶段 · ${stage.title}`
        : '未关联阶段',
      priority: card.priority,
      priorityLabel: PRIORITY_LABEL[card.priority] ?? '未标注优先级',
      rating: latest?.selfRating
        ? TRACE_RATING_LABEL[latest.selfRating]
        : '未练习',
      memory: queueItem
        ? TRACE_MEMORY_LABEL[queueItem.memoryLabel] ?? queueItem.memoryLabel
        : TRACE_MEMORY_LABEL.new,
      queueLabels: queueItem
        ? queueReasons.map(reason =>
            TRACE_QUEUE_REASON_LABEL[reason] ?? reason
          )
        : [],
      ...(queueItem?.recommendation
        ? {
            recommendation:
              queueItem.recommendation.kind === 'today'
                ? '建议今日完成'
                : '可提前复习',
          }
        : {}),
      scheduleLabel: queueItem
        ? formatTraceScheduleLabel({
            reasons: queueReasons,
            availableAt: queueItem.scheduleAt,
            availability: queueItem.availability,
            now: input.now,
            queueState,
            dynamicLabel: queueItem.scheduleLabel,
          })
        : '不在当前队列',
      queueState,
      queueStateLabel: QUEUE_STATE_LABEL[queueState] ?? '不在当前队列',
      ...(practiceMode
        ? {
            practiceMode,
            practiceModeLabel:
              PRACTICE_MODE_LABEL[practiceMode] ?? '未标注模式',
          }
        : {}),
      ...(examResult ? { examResultLabel: examResult } : {}),
    };
  });
};
