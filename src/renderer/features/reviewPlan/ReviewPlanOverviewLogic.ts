import type { ReviewPlanProgressFacts } from 'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import { insertReviewPracticeReinforcement } from 'renderer/application/domain/reviewPlan/ReviewPracticeSessionService';
import type {
  DailyQueueItem,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
  ReviewPracticeQueueItem,
  ReviewPracticeSession,
} from 'shared/review-plan/types';

type InlineQueueSourceItem = Pick<
  DailyQueueItem,
  'id' | 'cardId' | 'practiceMode' | 'recommendation'
>;

/** 正式入口先锁定建议今日卡；没有建议卡时才开放可提前卡。 */
export const selectStartableReviewQueueItems = <
  T extends { recommendation?: { kind?: string } },
>(
  items: readonly T[]
): T[] => {
  const todayItems = items.filter(
    item => item.recommendation?.kind !== 'ahead'
  );
  return todayItems.length > 0 ? todayItems : [...items];
};

/** 内联复习与持久化会话共用冻结队列推进规则。 */
export const advanceInlineReviewPracticeQueue = ({
  queueItems,
  currentIndex,
  practiceMode,
  completedAttempt,
}: {
  /** 当前 URL 会话携带的冻结队列。 */
  queueItems: readonly ReviewPracticeQueueItem[];
  /** 当前卡在冻结队列中的位置。 */
  currentIndex: number;
  /** 当前 URL 会话模式。 */
  practiceMode: ReviewPracticeSession['practiceMode'];
  /** 当前完成态 Attempt。 */
  completedAttempt?: Pick<PracticeAttempt, 'id' | 'cardId' | 'selfRating'>;
}) => {
  const stableQueueItems = completedAttempt
    ? insertReviewPracticeReinforcement({
        queueItems,
        currentIndex,
        practiceMode,
        completedAttempt,
      })
    : [...queueItems];
  const nextIndex = currentIndex + 1;
  return {
    queueItems: stableQueueItems,
    nextIndex,
    nextItem: stableQueueItems[nextIndex],
  };
};

/** 从冻结卡片标识恢复内联队列，并保留重复卡的队尾补强语义。 */
export const buildInlineReviewQueueItems = ({
  queueItems,
  queueCardIds,
  currentIndex,
  currentPracticeMode,
  sessionPracticeMode,
}: {
  /** 页面最近一次生成的去重队列。 */
  queueItems: readonly InlineQueueSourceItem[];
  /** URL 会话冻结的卡片顺序，允许同一卡片出现一次补强项。 */
  queueCardIds: readonly string[];
  /** 当前卡片在冻结顺序中的位置。 */
  currentIndex: number;
  /** 当前卡片的真实练习模式。 */
  currentPracticeMode: ReviewPracticeSession['practiceMode'];
  /** URL 会话的统一模式；自主强化/巩固会话需传递给后续卡片。 */
  sessionPracticeMode?: ReviewPracticeSession['practiceMode'];
}): ReviewPracticeQueueItem[] => {
  const occurrenceByCardId = new Map<string, number>();
  return queueCardIds.map((cardId, index) => {
    const occurrence = occurrenceByCardId.get(cardId) ?? 0;
    occurrenceByCardId.set(cardId, occurrence + 1);
    const sourceItem = queueItems.find(item => item.cardId === cardId);
    const isCurrentItem = index === currentIndex;
    const isRepeatedItem = occurrence > 0;
    const isUniformSession =
      sessionPracticeMode === 'reinforcement' ||
      sessionPracticeMode === 'consolidation';
    const practiceMode = isCurrentItem
      ? currentPracticeMode
      : isUniformSession
        ? sessionPracticeMode
        : isRepeatedItem
          ? 'reinforcement'
          : (sourceItem?.practiceMode ?? 'scheduled');
    return {
      id:
        !isRepeatedItem && sourceItem?.id
          ? sourceItem.id
          : `inline:${index}:${cardId}`,
      cardId,
      practiceMode,
      ...(!isRepeatedItem && sourceItem?.recommendation
        ? { recommendation: sourceItem.recommendation }
        : {}),
    };
  });
};

/** 草稿恢复时只取草稿所在的今日或提前复习分段，避免跨段拼接队列。 */
export const selectResumableDraftReviewQueueItems = <
  T extends { cardId: string; recommendation?: { kind?: string } },
>(
  items: readonly T[],
  draftCardId: string
): T[] => {
  const draftItem = items.find(item => item.cardId === draftCardId);
  if (
    !draftItem &&
    items.some(item => item.recommendation?.kind !== 'ahead') &&
    items.some(item => item.recommendation?.kind === 'ahead')
  ) {
    // 草稿卡已从刷新快照消失时，混合分段无法可靠推断原会话所属批次。
    return [];
  }
  const isAheadDraft = draftItem
    ? draftItem.recommendation?.kind === 'ahead'
    : !items.some(item => item.recommendation?.kind !== 'ahead');
  const segmentItems = items.filter(
    item => (item.recommendation?.kind === 'ahead') === isAheadDraft
  );
  return segmentItems.length > 0
    ? [...segmentItems]
    : draftItem
      ? [draftItem]
      : [];
};

/** 总览请求进入独立专注页所需的稳定业务输入。 */
export interface OpenReviewPracticeSessionRequest {
  /** 继续现有会话或明确开始新会话。 */
  kind: 'resume' | 'start' | 'exam';
  /** 来源长期计划。 */
  planId: string;
  /** 开始时锁定的不可变版本。 */
  planVersionId: string;
  /** 正式排期、自主强化、巩固一轮或模拟考试。 */
  practiceMode: 'scheduled' | 'reinforcement' | 'consolidation' | 'exam';
  /** 当前确定的稳定卡片顺序。 */
  orderedCardIds: string[];
  /** 当前队列为每张卡提供的练习模式；考试动作不使用此字段。 */
  orderedQueueItems?: ReviewPracticeQueueItem[];
  /** 旧草稿恢复时绑定的 Attempt。 */
  currentAttemptId?: string;
  /** 模拟考试锁定的卡片集合；考试不从 DailyQueueItem 读取。 */
  examCardIds?: string[];
}

/** 将已持久化活动会话转换为恢复意图；不会按当前页面队列重建顺序。 */
export const buildReviewPracticeResumeRequest = (input: {
  /** SQLite 中尚未完成的稳定会话。 */
  session: ReviewPracticeSession;
}): OpenReviewPracticeSessionRequest => ({
  kind: 'resume',
  planId: input.session.planId,
  planVersionId: input.session.planVersionId,
  practiceMode: input.session.practiceMode,
  orderedCardIds: input.session.queueItems.map(item => item.cardId),
  orderedQueueItems: input.session.queueItems,
  ...(input.session.practiceMode === 'exam'
    ? {
        examCardIds: input.session.queueItems.map(item => item.cardId),
      }
    : {}),
  ...(input.session.currentAttemptId
    ? { currentAttemptId: input.session.currentAttemptId }
    : {}),
});

/** 阶段无立即任务或模拟考试通过后，都可开始不改变阶段的巩固一轮。 */
export const canStartReviewPlanConsolidation = (input: {
  /** 计划当前持久化状态。 */
  planStatus: ReviewPlanVersionBundle['plan']['status'];
  /** 计划结构是否足以创建练习会话。 */
  structureReady: boolean;
  /** 训练路径当前阶段。 */
  trainingStage?: 'baseline' | 'focus' | 'exam' | 'completed';
  /** 总览当前动作。 */
  nextAction?: string;
}): boolean =>
  (input.planStatus === 'active' || input.planStatus === 'completed') &&
  input.structureReady &&
  ((input.trainingStage === 'completed' &&
    (input.nextAction === 'completed' ||
      input.nextAction === 'consolidation')) ||
    ((input.trainingStage === 'baseline' || input.trainingStage === 'focus') &&
      input.nextAction === 'consolidation'));

/** 已完成计划只允许恢复未完成的巩固会话，避免重开考试或正式复习。 */
export const canResumeReviewPlanSession = (input: {
  /** 计划当前持久化状态。 */
  planStatus: ReviewPlanVersionBundle['plan']['status'];
  /** 稳定会话的练习模式。 */
  practiceMode: ReviewPracticeSession['practiceMode'];
  /** 训练路径当前阶段；巩固会话只能在通关后恢复。 */
  trainingStage?: 'baseline' | 'focus' | 'exam' | 'completed';
}): boolean =>
  input.practiceMode === 'consolidation'
    ? (input.planStatus === 'active' || input.planStatus === 'completed') &&
      input.trainingStage === 'completed'
    : input.planStatus === 'active';

/** 判断总览的“继续复习”是否真的可以使用持久化会话。 */
export const canUseResumableReviewPlanSession = (input: {
  /** 当前是否存在持久化活动会话。 */
  hasResumableSession: boolean;
  /** 活动会话是否通过当前阶段门禁。 */
  resumableSessionCanResume: boolean;
  /** 当前计划是否允许开始正式复习。 */
  planIsExecutable: boolean;
  /** 是否存在可恢复的正式复习草稿。 */
  hasResumableAttempt: boolean;
}): boolean =>
  (input.hasResumableSession && input.resumableSessionCanResume) ||
  (input.planIsExecutable && input.hasResumableAttempt);

/** 按最近更新时间选择一个计划的最新生成任务。 */
export const findLatestGenerationJob = (
  /** 待筛选的持久化生成任务。 */ jobs: ReviewPlanGenerationJob[],
  /** 可选计划标识；缺省时在全部任务中选择。 */ planId?: string
): ReviewPlanGenerationJob | undefined =>
  jobs
    .filter(job => !planId || job.planId === planId)
    .sort(
      (left, right) =>
        right.updatedAt - left.updatedAt ||
        right.createdAt - left.createdAt ||
        right.id.localeCompare(left.id)
    )[0];

/** 页面刷新后供专注复习继续决策的最新真相源。 */
export interface ReviewPlanPageLoadResult {
  /** 最新持久化今日队列。 */
  queue: DailyQueueSnapshot;
  /** 最新练习、复盘和记忆事实。 */
  progress: ReviewPlanProgressFacts;
  /** 按计划索引的未完成稳定会话。 */
  activePracticeSessionsByPlanId: ReadonlyMap<string, ReviewPracticeSession>;
}
