import { resolveDailyQueuePracticeMode } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import type {
  DailyQueueItem,
  PracticeAttempt,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import {
  type OpenReviewPracticeSessionRequest,
  buildReviewPracticeResumeRequest,
  canUseResumableReviewPlanSession,
  selectResumableDraftReviewQueueItems,
} from './ReviewPlanOverviewLogic';

type ResumableQueueItem = Pick<
  DailyQueueItem,
  'id' | 'cardId' | 'reasonCodes' | 'recommendation' | 'practiceMode'
>;

/** 继续复习动作所需的稳定会话和草稿事实。 */
export interface ReviewPlanResumeActionOptions {
  /** 计划结构是否具备继续复习的最小完整度。 */
  completenessReady: boolean;
  /** 关闭总览中的提醒弹窗。 */
  dismissReminder: () => void;
  /** 工作区接管时打开持久化专注会话。 */
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
  /** 当前计划是否允许继续正式复习。 */
  planIsExecutable: boolean;
  /** 当前可执行快照，草稿恢复时只取所属分段。 */
  readyQueueItems?: readonly ResumableQueueItem[];
  /** 尚未完成的正式草稿。 */
  resumableAttempt?: PracticeAttempt;
  /** 当前是否有通过阶段门禁的活动会话。 */
  resumableSessionCanResume: boolean;
  /** 当前持久化活动会话。 */
  resumableSession?: ReviewPracticeSession;
  /** 当前计划标识。 */
  selectedPlanId: string;
  /** 当前不可变计划版本标识。 */
  selectedPlanVersionId: string;
  /** 无工作区接管时更新总览地址。 */
  setParams: (params: Readonly<Record<string, string>>) => void;
}

/** 创建总览的继续复习动作，优先恢复稳定会话，其次恢复正式草稿。 */
export const createReviewPlanResumeAction = ({
  completenessReady,
  dismissReminder,
  onOpenPractice,
  planIsExecutable,
  readyQueueItems = [],
  resumableAttempt,
  resumableSessionCanResume,
  resumableSession,
  selectedPlanId,
  selectedPlanVersionId,
  setParams,
}: ReviewPlanResumeActionOptions) => {
  return (): void => {
    const canResumeSelectedSession =
      canUseResumableReviewPlanSession({
        hasResumableSession: Boolean(resumableSession),
        resumableSessionCanResume,
        planIsExecutable,
        hasResumableAttempt: Boolean(resumableAttempt),
      }) && completenessReady;
    if (!canResumeSelectedSession) return;

    if (resumableSessionCanResume && resumableSession) {
      dismissReminder();
      if (onOpenPractice) {
        onOpenPractice(
          buildReviewPracticeResumeRequest({ session: resumableSession })
        );
        return;
      }
      const currentItem =
        resumableSession.queueItems[resumableSession.currentIndex];
      if (!currentItem) return;
      setParams({
        planId: selectedPlanId,
        mode: 'practice',
        ...(resumableSession.practiceMode !== 'scheduled'
          ? { practiceMode: resumableSession.practiceMode }
          : {}),
        cardId: currentItem.cardId,
        queueIndex: String(resumableSession.currentIndex),
        queueCards: resumableSession.queueItems
          .map(item => item.cardId)
          .join(','),
      });
      return;
    }

    if (!resumableAttempt) return;
    const resumableQueueItems = selectResumableDraftReviewQueueItems(
      readyQueueItems,
      resumableAttempt.cardId
    );
    const resumableCardIds = resumableQueueItems.map(item => item.cardId);
    const sessionCardIds = resumableCardIds.includes(resumableAttempt.cardId)
      ? resumableCardIds
      : [resumableAttempt.cardId, ...resumableCardIds];
    dismissReminder();
    if (onOpenPractice) {
      onOpenPractice({
        kind: 'resume',
        planId: selectedPlanId,
        planVersionId: selectedPlanVersionId,
        practiceMode: 'scheduled',
        orderedCardIds: sessionCardIds,
        orderedQueueItems: resumableQueueItems.map(item => ({
          id: item.id,
          cardId: item.cardId,
          practiceMode:
            item.practiceMode ??
            resolveDailyQueuePracticeMode(item.reasonCodes),
          recommendation: item.recommendation,
        })),
        currentAttemptId: resumableAttempt.id,
      });
      return;
    }
    setParams({
      planId: selectedPlanId,
      mode: 'practice',
      cardId: resumableAttempt.cardId,
      queueCards: sessionCardIds.join(','),
    });
  };
};
