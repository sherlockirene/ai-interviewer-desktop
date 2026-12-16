// 总览进入专注页时的队列游标、练习模式和准入状态。
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import { resolveDailyQueuePracticeMode } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import { requiresAiReviewForStage } from 'renderer/application/domain/reviewPlan/reviewPlanAiReviewRequirement';
import type { ReviewPlanProgressAggregation } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import type {
  DailyQueueSnapshot,
  ReviewPlanVersionBundle,
  ReviewPracticeMode,
  ReviewPracticeSession,
} from 'shared/review-plan/types';

/** 总览专注页路由状态选择参数。 */
export interface ReviewPlanOverviewPracticeRouteStateInput {
  /** 当前选中的计划。 */
  selected?: ReviewPlanVersionBundle;
  /** 当前训练路径评估。 */
  selectedTrainingPath?: ReviewPlanTrainingPath;
  /** 当前自然日队列。 */
  queue?: DailyQueueSnapshot;
  /** 当前队列中可执行卡片。 */
  readyCardIds: string[];
  /** URL 中冻结的队列卡片。 */
  queueCardsParam?: string;
  /** URL 中冻结的游标。 */
  queueIndexParam?: string | null;
  /** 当前 URL 卡片。 */
  practiceCardId?: string | null;
  /** 当前 URL 练习模式。 */
  practiceMode: ReviewPracticeMode;
  /** 当前计划是否可执行。 */
  selectedPlanIsExecutable: boolean;
  /** 可恢复会话是否通过阶段校验。 */
  resumableSessionCanResume: boolean;
  /** 当前计划活动会话。 */
  resumableSession?: ReviewPracticeSession;
  /** 当前计划最近的正式复习草稿卡片。 */
  resumableAttemptCardId?: string;
  /** 当前计划进度聚合。 */
  selectedPlanProgress?: ReviewPlanProgressAggregation;
  /** 当前 URL 展示模式。 */
  mode?: string | null;
}

/** 统一选择专注页需要的队列游标和模式准入。 */
export const selectReviewPlanOverviewPracticeRouteState = ({
  selected,
  selectedTrainingPath,
  queue,
  readyCardIds,
  queueCardsParam,
  queueIndexParam,
  practiceCardId,
  practiceMode,
  selectedPlanIsExecutable,
  resumableSessionCanResume,
  resumableSession,
  resumableAttemptCardId,
  selectedPlanProgress,
  mode,
}: ReviewPlanOverviewPracticeRouteStateInput) => {
  const persistedSessionQueueCardIds = (queueCardsParam ?? '')
    .split(',')
    .filter(cardId => selected?.cards.some(card => card.cardId === cardId));
  const persistedExamCardIds =
    selectedTrainingPath?.examCardIds.filter(cardId =>
      persistedSessionQueueCardIds.includes(cardId)
    ) ?? [];
  const selectedQueueCardIds = selected
    ? practiceMode === 'exam' && selectedTrainingPath?.examCardIds.length
      ? persistedExamCardIds.length === selectedTrainingPath.examCardIds.length
        ? persistedExamCardIds
        : selectedTrainingPath.examCardIds
      : persistedSessionQueueCardIds.length > 0
        ? persistedSessionQueueCardIds
        : readyCardIds.length > 0
          ? readyCardIds
          : practiceCardId
            ? [practiceCardId]
            : []
    : [];
  const parsedQueueIndex = queueIndexParam
    ? Number.parseInt(queueIndexParam, 10)
    : Number.NaN;
  // 旧地址没有 queueIndex 时按首次出现的位置兼容；有重复补强卡时以索引锁定真实游标。
  const currentQueueIndex =
    Number.isInteger(parsedQueueIndex) &&
    parsedQueueIndex >= 0 &&
    parsedQueueIndex < selectedQueueCardIds.length
      ? parsedQueueIndex
      : practiceCardId
        ? selectedQueueCardIds.indexOf(practiceCardId)
        : -1;
  const selectedQueueItem = practiceCardId
    ? queue?.items.find(
        item => item.cardId === practiceCardId && item.availability === 'ready'
      )
    : undefined;
  const currentPracticeMode: ReviewPracticeMode =
    practiceMode === 'exam'
      ? 'exam'
      : practiceMode === 'consolidation'
        ? 'consolidation'
        : practiceMode === 'reinforcement'
          ? 'reinforcement'
          : (selectedQueueItem?.practiceMode ??
            (selectedQueueItem
              ? resolveDailyQueuePracticeMode(selectedQueueItem.reasonCodes)
              : 'scheduled'));
  const activeStageId = selectedPlanProgress?.stageProgress.find(
    item => item.status === 'active'
  )?.stage.id;
  const requiresAiReview = requiresAiReviewForStage(
    selected?.stages.find(stage => stage.id === activeStageId)
  );
  const isSelectedPlanCard = Boolean(
    practiceCardId &&
      selected?.cards.some(card => card.cardId === practiceCardId)
  );
  const resumableSessionCardId =
    resumableSessionCanResume && resumableSession
      ? resumableSession.queueItems[resumableSession.currentIndex]?.cardId
      : undefined;
  const canOpenScheduledPractice = Boolean(
    selectedPlanIsExecutable &&
      practiceCardId &&
      (readyCardIds.includes(practiceCardId) ||
        resumableAttemptCardId === practiceCardId ||
        resumableSessionCardId === practiceCardId)
  );
  const canOpenExamPractice = Boolean(
    selectedPlanIsExecutable &&
      practiceMode === 'exam' &&
      practiceCardId &&
      selectedTrainingPath?.action === 'exam' &&
      selectedTrainingPath.examCardIds.includes(practiceCardId)
  );
  const canOpenReinforcementPractice = Boolean(
    selectedPlanIsExecutable &&
      practiceCardId &&
      persistedSessionQueueCardIds.includes(practiceCardId)
  );
  const canOpenConsolidationPractice = canOpenReinforcementPractice;
  const canOpenPractice =
    practiceMode === 'consolidation'
      ? canOpenConsolidationPractice
      : practiceMode === 'reinforcement'
        ? canOpenReinforcementPractice
        : practiceMode === 'exam'
          ? canOpenExamPractice
          : canOpenScheduledPractice;

  return {
    persistedSessionQueueCardIds,
    selectedQueueCardIds,
    currentQueueIndex,
    selectedQueueItem,
    currentPracticeMode,
    activeStageId,
    requiresAiReview,
    isSelectedPlanCard,
    resumableSessionCardId,
    canOpenScheduledPractice,
    canOpenExamPractice,
    canOpenReinforcementPractice,
    canOpenConsolidationPractice,
    canOpenPractice,
    isDetail: mode === 'detail' && isSelectedPlanCard,
  };
};
