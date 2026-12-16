import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import { resolveDailyQueuePracticeMode } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import type { ReviewPlanProgressAggregation } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import type {
  CardMemoryState,
  DailyQueueSnapshot,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanOverviewDisplayModel } from './reviewPlanDisplayModels';
import { reviewPlanModelText } from './reviewPlanModelText';
import {
  MEMORY_LABEL,
  QUEUE_REASON_LABEL,
  RATING_LABEL,
  describeCompletedSchedule,
  describeQueueArrangement,
  formatCompletedAtLabel,
  formatNextScheduleLabel,
  formatScheduleLabel,
  formatStageLabel,
} from './reviewPlanQueueDisplayFormatters';

export {
  describeCompletedSchedule,
  describeQueueArrangement,
  describeScheduleSummary,
  formatCompletedAtLabel,
  formatNextScheduleLabel,
  formatScheduleLabel,
  formatScheduleTime,
  formatStageLabel,
  MEMORY_LABEL,
  MEMORY_STAGE_LABEL,
  QUEUE_REASON_LABEL,
  RATING_LABEL,
} from './reviewPlanQueueDisplayFormatters';

export interface MapReviewPlanQueueInput {
  bundle: ReviewPlanVersionBundle;
  availableBundles: ReviewPlanVersionBundle[];
  queue?: DailyQueueSnapshot;
  memoryStates?: CardMemoryState[];
  progress: ReviewPlanProgressAggregation;
  cardTitles?: Readonly<Record<string, string>>;
  trainingPath?: ReviewPlanTrainingPath;
  now: number;
}

export interface MapReviewPlanQueueResult {
  queue: ReviewPlanOverviewDisplayModel['queue'];
  readyQueue: ReviewPlanOverviewDisplayModel['queue'];
  laterQueue: ReviewPlanOverviewDisplayModel['queue'];
  nextLaterAt?: number;
}

export const mapReviewPlanQueue = (
  input: MapReviewPlanQueueInput
): MapReviewPlanQueueResult => {
  const { bundle, progress, now } = input;
  const memoryByCardId = new Map(
    (input.memoryStates ?? []).map(memory => [memory.cardId, memory])
  );
  const pendingQueue = (input.queue?.items ?? [])
    .filter(item => item.planIds.includes(bundle.plan.id))
    .filter(item => !progress.completedTodayQueueItemIds.has(item.id))
    .filter(
      item =>
        item.availability !== 'ready' ||
        !progress.completedTodayScheduledCardIds.has(item.cardId) ||
        item.reasonCodes.includes('stage_priority')
    )
    .sort((left, right) => left.rank - right.rank)
    .map(item => {
      const memory = memoryByCardId.get(item.cardId);
      // 基线阶段的 stage_priority 只是保证未作答卡可执行，不代表卡片需要补强。
      // 保留原因码参与队列逻辑，但不把内部路由语义展示给用户。
      const visibleReasonCodes = item.reasonCodes.filter(
        reason =>
          !(
            input.trainingPath?.stage === 'baseline' &&
            reason === 'stage_priority'
          )
      );
      return {
        id: item.id,
        cardId: item.cardId,
        title:
          input.cardTitles?.[item.cardId] ??
          reviewPlanModelText('queue.missingCardTitle', '题目内容暂不可用'),
        reasonCodes: visibleReasonCodes,
        reasonLabels: visibleReasonCodes.map(
          reason => QUEUE_REASON_LABEL[reason]
        ),
        estimatedMinutes: item.estimatedMinutes,
        recommendation: item.recommendation,
        scheduleLabel: formatScheduleLabel(
          item.reasonCodes,
          item.availableAt,
          now,
          item.availability
        ),
        scheduleAt: item.availableAt,
        availability: item.availability,
        status: 'pending' as const,
        stageLabel: formatStageLabel(bundle, item.stageIds),
        memoryLabel: MEMORY_LABEL[memory?.state ?? 'new'],
        arrangementExplanation: describeQueueArrangement({
          reasons: item.reasonCodes,
          planIds: item.planIds,
          availableAt: item.availableAt,
          availability: item.availability,
          availableBundles: input.availableBundles,
          now,
        }),
        mode:
          item.practiceMode ?? resolveDailyQueuePracticeMode(item.reasonCodes),
      };
    });
  const latestCompletedTodayAttemptByCardId = new Map(
    progress.completedAttempts
      .filter(
        attempt =>
          (attempt.practiceMode ?? 'scheduled') === 'scheduled' &&
          progress.completedTodayCardIds.has(attempt.cardId)
      )
      .map(attempt => [attempt.cardId, attempt] as const)
  );
  const completedQueue = [...latestCompletedTodayAttemptByCardId.values()].map(
    attempt => {
      const memory = memoryByCardId.get(attempt.cardId);
      const planCard = bundle.cards.find(
        card => card.cardId === attempt.cardId
      );
      const sourceQueueItem = input.queue?.items.find(
        item => item.cardId === attempt.cardId
      );
      return {
        id: `completed:${attempt.id}`,
        cardId: attempt.cardId,
        title:
          input.cardTitles?.[attempt.cardId] ??
          attempt.cardSnapshot.questionText ??
          reviewPlanModelText('queue.missingCardTitle', '题目内容暂不可用'),
        reasonCodes: [],
        reasonLabels: [],
        estimatedMinutes: sourceQueueItem?.estimatedMinutes ?? 4,
        scheduleLabel: formatNextScheduleLabel(memory?.dueAt),
        scheduleAt: memory?.dueAt,
        availability: 'ready' as const,
        status: 'completed_today' as const,
        selfRatingLabel: attempt.selfRating
          ? RATING_LABEL[attempt.selfRating]
          : undefined,
        completedAtLabel: formatCompletedAtLabel(
          attempt.completedAt ?? attempt.startedAt,
          now
        ),
        stageLabel: formatStageLabel(
          bundle,
          planCard ? [planCard.stageId] : []
        ),
        memoryLabel: MEMORY_LABEL[memory?.state ?? 'new'],
        arrangementExplanation: describeCompletedSchedule({
          dueAt: memory?.dueAt,
          now,
          selfRatingLabel: attempt.selfRating
            ? RATING_LABEL[attempt.selfRating]
            : undefined,
        }),
        mode: 'scheduled' as const,
      };
    }
  );
  const pendingCardIds = new Set(pendingQueue.map(item => item.cardId));
  const queue: ReviewPlanOverviewDisplayModel['queue'] = [
    ...pendingQueue,
    ...completedQueue.filter(item => !pendingCardIds.has(item.cardId)),
  ];
  const readyQueue = queue.filter(
    item => item.availability === 'ready' && item.status === 'pending'
  );
  const laterQueue = queue.filter(
    item => item.availability === 'later' && item.status === 'pending'
  );
  const nextLaterItem = [...laterQueue].sort(
    (left, right) =>
      (input.queue?.items.find(item => item.id === left.id)?.availableAt ??
        Number.MAX_SAFE_INTEGER) -
      (input.queue?.items.find(item => item.id === right.id)?.availableAt ??
        Number.MAX_SAFE_INTEGER)
  )[0];
  const nextLaterAt = nextLaterItem
    ? input.queue?.items.find(item => item.id === nextLaterItem.id)?.availableAt
    : undefined;
  return { queue, readyQueue, laterQueue, nextLaterAt };
};
