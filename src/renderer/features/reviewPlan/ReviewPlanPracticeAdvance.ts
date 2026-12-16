import type {
  DailyQueueItem,
  PracticeAttempt,
  ReviewPlanVersionBundle,
  ReviewPracticeMode,
} from 'shared/review-plan/types';
import {
  advanceInlineReviewPracticeQueue,
  buildInlineReviewQueueItems,
} from './ReviewPlanOverviewLogic';
import type { SettleAndSaveReviewPlanExamInput } from './reviewPlanExamSettlement';
import {
  getReviewPlanExamCardFacts,
  settleAndSaveReviewPlanExam,
} from './reviewPlanExamSettlement';

type InlineQueueItem = Pick<
  DailyQueueItem,
  'id' | 'cardId' | 'practiceMode' | 'recommendation' | 'availability'
>;

type CompletedAttempt = Pick<PracticeAttempt, 'id' | 'cardId' | 'selfRating'> &
  Partial<Pick<PracticeAttempt, 'startedAt'>>;

/** 总览专注会话推进所需的副作用依赖。 */
export interface ReviewPlanPracticeAdvanceOptions {
  /** 当前 URL 会话卡片的真实练习模式。 */
  currentPracticeMode: ReviewPracticeMode;
  /** 当前卡片在冻结队列中的位置。 */
  currentQueueIndex: number;
  /** 考试结算需要的最小计划读写接口。 */
  facade: SettleAndSaveReviewPlanExamInput['facade'];
  /** 刷新计划事实。 */
  loadSafely: () => Promise<unknown>;
  /** 记录最近完成的 Attempt。 */
  onFreshAttempt: (attemptId: string) => void;
  /** URL 会话的统一模式。 */
  practiceMode: ReviewPracticeMode;
  /** 考试开始时间；普通复习不使用。 */
  practiceSessionStartedAt?: number;
  /** 当前锁定的计划版本。 */
  selectedBundle: ReviewPlanVersionBundle;
  /** 当前计划标识。 */
  selectedPlanId: string;
  /** 当前计划版本标识。 */
  selectedPlanVersionId: string;
  /** 本轮冻结的卡片顺序。 */
  selectedQueueCardIds: readonly string[];
  /** 更新地址中的冻结队列和当前卡片。 */
  setParams: (params: Readonly<Record<string, string>>) => void;
  /** 当前刷新快照中的可执行队列项。 */
  queueItems: readonly InlineQueueItem[];
}

/** 创建总览内联专注会话的统一推进动作。 */
export const createReviewPlanPracticeAdvance = ({
  currentPracticeMode,
  currentQueueIndex,
  facade,
  loadSafely,
  onFreshAttempt,
  practiceMode,
  practiceSessionStartedAt,
  selectedBundle,
  selectedPlanId,
  selectedPlanVersionId,
  selectedQueueCardIds,
  setParams,
  queueItems,
}: ReviewPlanPracticeAdvanceOptions) => {
  return async (
    _nextCardId: string | undefined,
    completedAttempt?: CompletedAttempt
  ): Promise<void> => {
    if (completedAttempt) onFreshAttempt(completedAttempt.id);

    if (currentPracticeMode === 'exam') {
      if (!completedAttempt) return;
      const nextIndex = currentQueueIndex + 1;
      const nextCardId = selectedQueueCardIds[nextIndex];
      if (nextCardId) {
        setParams({
          planId: selectedPlanId,
          mode: 'practice',
          practiceMode: 'exam',
          cardId: nextCardId,
          queueIndex: String(nextIndex),
          queueCards: selectedQueueCardIds.join(','),
          ...(practiceSessionStartedAt
            ? { sessionStartedAt: String(practiceSessionStartedAt) }
            : {}),
        });
        return;
      }
      const completedAt = Date.now();
      await settleAndSaveReviewPlanExam({
        facade,
        planId: selectedPlanId,
        planVersionId: selectedPlanVersionId,
        examId: `exam:${selectedPlanId}:${completedAt}`,
        completedAt,
        sessionStartedAt:
          practiceSessionStartedAt ?? completedAttempt.startedAt ?? completedAt,
        examCardIds: selectedQueueCardIds,
        ...getReviewPlanExamCardFacts(selectedBundle),
      });
      await loadSafely();
      setParams({ planId: selectedPlanId });
      return;
    }

    if (
      currentPracticeMode !== 'reinforcement' &&
      currentPracticeMode !== 'consolidation'
    )
      await loadSafely();

    const inlineQueueItems = buildInlineReviewQueueItems({
      queueItems: queueItems.filter(item => item.availability === 'ready'),
      queueCardIds: selectedQueueCardIds,
      currentIndex: currentQueueIndex,
      currentPracticeMode,
      sessionPracticeMode: practiceMode,
    });
    const {
      queueItems: stableQueueItems,
      nextIndex,
      nextItem,
    } = advanceInlineReviewPracticeQueue({
      queueItems: inlineQueueItems,
      currentIndex: currentQueueIndex,
      practiceMode: currentPracticeMode,
      completedAttempt,
    });
    const nextCardId = nextItem?.cardId;
    if (nextCardId) {
      const nextPracticeMode =
        nextItem.practiceMode === 'consolidation' ||
        nextItem.practiceMode === 'reinforcement'
          ? nextItem.practiceMode
          : undefined;
      setParams({
        planId: selectedPlanId,
        mode: 'practice',
        cardId: nextCardId,
        ...(nextPracticeMode ? { practiceMode: nextPracticeMode } : {}),
        queueIndex: String(nextIndex),
        queueCards: stableQueueItems.map(item => item.cardId).join(','),
      });
      return;
    }
    setParams({ planId: selectedPlanId });
  };
};
