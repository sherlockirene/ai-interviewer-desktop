// 自主强化候选选择与练习入口意图。
import type { ReinforcementCandidate } from 'renderer/application/domain/reviewPlan/ReinforcementCandidateService';
import type { OpenReviewPracticeSessionRequest } from './ReviewPlanOverviewLogic';

type SetPracticeParams = (params: Record<string, string>) => void;

/** 从真实候选证据中选择默认自主强化卡片。 */
export const selectReviewPlanReinforcementCardIds = (
  candidates: readonly ReinforcementCandidate[]
): string[] => {
  const recommended = candidates
    .filter(candidate => candidate.recommended)
    .map(candidate => candidate.cardId);
  return recommended.length > 0
    ? recommended
    : candidates[0]
      ? [candidates[0].cardId]
      : [];
};

/** 自主强化启动参数。 */
export interface StartReviewPlanReinforcementInput {
  /** 选择确认后关闭卡片选择器。 */
  close: () => void;
  /** 当前计划身份。 */
  planId: string;
  /** 当前不可变计划版本。 */
  planVersionId: string;
  /** 用户当前选中的卡片顺序。 */
  selectedCardIds: readonly string[];
  /** 工作区接管时的练习意图回调。 */
  onOpenPractice?: (request: OpenReviewPracticeSessionRequest) => void;
  /** 独立页面模式的 URL 参数回调。 */
  setParams?: SetPracticeParams;
}

/** 把自主强化选择转换为稳定练习会话，不更新 FSRS。 */
export const startReviewPlanReinforcement = ({
  close,
  onOpenPractice,
  planId,
  planVersionId,
  selectedCardIds,
  setParams,
}: StartReviewPlanReinforcementInput): void => {
  const firstCardId = selectedCardIds[0];
  if (!firstCardId) return;
  close();
  if (onOpenPractice) {
    onOpenPractice({
      kind: 'start',
      orderedCardIds: [...selectedCardIds],
      planId,
      planVersionId,
      practiceMode: 'reinforcement',
    });
    return;
  }
  setParams?.({
    cardId: firstCardId,
    mode: 'practice',
    planId,
    practiceMode: 'reinforcement',
    queueCards: selectedCardIds.join(','),
  });
};
