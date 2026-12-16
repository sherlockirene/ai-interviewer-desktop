// 通关后巩固一轮的门禁、随机顺序和导航动作。
import { orderReviewPlanCards } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import {
  type OpenReviewPracticeSessionRequest,
  canStartReviewPlanConsolidation,
} from './ReviewPlanOverviewLogic';

type SetPracticeParams = (params: Record<string, string>) => void;

/** 巩固一轮动作所需的当前训练路径和页面入口。 */
export interface ReviewPlanConsolidationActionInput {
  /** 当前计划卡片全集；巩固一轮不受当前 FSRS 队列限制。 */
  cardIds: readonly string[];
  /** 当前计划身份。 */
  planId: string;
  /** 当前不可变计划版本。 */
  planVersionId: string;
  /** 计划生命周期状态。 */
  planStatus: ReviewPlanVersionBundle['plan']['status'];
  /** 计划结构是否足以创建会话。 */
  structureReady: boolean;
  /** 训练路径当前阶段。 */
  trainingStage?: 'baseline' | 'focus' | 'exam' | 'completed';
  /** 总览当前唯一动作。 */
  nextAction?: string;
  /** 是否存在可恢复的巩固会话。 */
  resumableConsolidation?: boolean;
  /** 恢复已有巩固会话。 */
  resumeReview?: () => void;
  /** 关闭总览提醒。 */
  dismissReminder: () => void;
  /** 工作区接管时的练习意图回调。 */
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
  /** 独立页面模式的 URL 参数回调。 */
  setParams?: SetPracticeParams;
}

/** 启动或恢复一轮随机巩固；不改变 FSRS 和训练路径事实。 */
export const startReviewPlanConsolidation = ({
  cardIds,
  dismissReminder,
  nextAction,
  onOpenPractice,
  planId,
  planStatus,
  planVersionId,
  resumableConsolidation = false,
  resumeReview,
  setParams,
  structureReady,
  trainingStage,
}: ReviewPlanConsolidationActionInput): void => {
  if (resumableConsolidation && resumeReview) {
    resumeReview();
    return;
  }
  if (
    !canStartReviewPlanConsolidation({
      nextAction,
      planStatus,
      structureReady,
      trainingStage,
    })
  ) {
    return;
  }

  const orderedCardIds = orderReviewPlanCards(
    [...cardIds],
    `consolidation:${planId}:${Date.now()}`
  );
  const firstCardId = orderedCardIds[0];
  if (!firstCardId) return;
  dismissReminder();

  if (onOpenPractice) {
    onOpenPractice({
      kind: 'start',
      orderedCardIds,
      planId,
      planVersionId,
      practiceMode: 'consolidation',
    });
    return;
  }
  setParams?.({
    cardId: firstCardId,
    mode: 'practice',
    planId,
    practiceMode: 'consolidation',
    queueCards: orderedCardIds.join(','),
    queueIndex: '0',
  });
};
