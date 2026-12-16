import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import { resolveDailyQueuePracticeMode } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  DailyQueueItem,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { OpenReviewPracticeSessionRequest } from './ReviewPlanOverviewLogic';

type StartableQueueItem = Pick<
  DailyQueueItem,
  'id' | 'cardId' | 'practiceMode' | 'reasonCodes' | 'recommendation'
>;

/** 开始复习动作所需的计划与队列事实。 */
export interface ReviewPlanStartActionOptions {
  /** 关闭总览中的提醒弹窗。 */
  dismissReminder: () => void;
  /** 仅用于把旧正式草稿标记为放弃。 */
  facade: Pick<ReviewPlanFacade, 'savePracticeAttempt'>;
  /** 当前计划尚未完成的正式草稿。 */
  formalDrafts: readonly PracticeAttempt[];
  /** 工作区接管时持久化并打开独立专注页。 */
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
  /** 当前锁定的计划版本。 */
  selectedBundle: ReviewPlanVersionBundle;
  /** 当前计划是否允许开始复习。 */
  selectedPlanIsExecutable: boolean;
  /** 当前训练路径动作和考试卡片全集。 */
  selectedTrainingPath?: Pick<ReviewPlanTrainingPath, 'action' | 'examCardIds'>;
  /** 无工作区接管时更新总览地址。 */
  setParams: (params: Readonly<Record<string, string>>) => void;
  /** 当前入口允许锁定的卡片顺序。 */
  startableCardIds: readonly string[];
  /** 当前入口对应的队列项，保留每张卡的来源模式。 */
  startableQueueItems: readonly StartableQueueItem[];
  /** 便于测试和统一会话时间边界。 */
  now?: () => number;
}

/** 创建正式复习、阶段强化或模拟考试的统一开始动作。 */
export const createReviewPlanStartAction = ({
  dismissReminder,
  facade,
  formalDrafts,
  onOpenPractice,
  selectedBundle,
  selectedPlanIsExecutable,
  selectedTrainingPath,
  setParams,
  startableCardIds,
  startableQueueItems,
  now = () => Date.now(),
}: ReviewPlanStartActionOptions) => {
  return async (): Promise<void> => {
    if (!selectedPlanIsExecutable) return;
    const isExam = selectedTrainingPath?.action === 'exam';
    const sessionCardIds = isExam
      ? (selectedTrainingPath?.examCardIds ?? [])
      : [...startableCardIds];
    const sessionQueueItems = isExam
      ? undefined
      : startableQueueItems.map(item => ({
          id: item.id,
          cardId: item.cardId,
          practiceMode:
            item.practiceMode ??
            resolveDailyQueuePracticeMode(item.reasonCodes),
          recommendation: item.recommendation,
        }));
    const sessionPracticeMode = isExam
      ? 'exam'
      : sessionQueueItems?.length &&
          sessionQueueItems.every(item => item.practiceMode === 'reinforcement')
        ? 'reinforcement'
        : 'scheduled';
    const firstCardId = sessionCardIds[0];
    if (!firstCardId) return;
    const sessionStartedAt = now();
    for (const draft of formalDrafts) {
      await facade.savePracticeAttempt({ ...draft, status: 'abandoned' });
    }
    dismissReminder();
    if (onOpenPractice) {
      onOpenPractice({
        kind: isExam ? 'exam' : 'start',
        planId: selectedBundle.plan.id,
        planVersionId: selectedBundle.version.id,
        practiceMode: sessionPracticeMode,
        orderedCardIds: sessionCardIds,
        orderedQueueItems: sessionQueueItems,
        ...(isExam ? { examCardIds: sessionCardIds } : {}),
      });
      return;
    }
    setParams({
      planId: selectedBundle.plan.id,
      mode: 'practice',
      ...(sessionPracticeMode !== 'scheduled'
        ? { practiceMode: sessionPracticeMode }
        : {}),
      cardId: firstCardId,
      queueCards: sessionCardIds.join(','),
      sessionStartedAt: String(sessionStartedAt),
    });
  };
};
