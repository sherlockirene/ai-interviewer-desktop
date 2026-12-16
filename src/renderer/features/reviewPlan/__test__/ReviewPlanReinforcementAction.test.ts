import { describe, expect, it, vi } from 'vitest';
import type { ReinforcementCandidate } from 'renderer/application/domain/reviewPlan/ReinforcementCandidateService';
import {
  selectReviewPlanReinforcementCardIds,
  startReviewPlanReinforcement,
} from '../ReviewPlanReinforcementAction';

const candidates: ReinforcementCandidate[] = [
  {
    cardId: 'card-1',
    detail: '重点表达',
    recommended: false,
    reasons: [],
    title: '卡片一',
  },
  {
    cardId: 'card-2',
    detail: '薄弱项',
    recommended: true,
    reasons: ['最近自评需巩固'],
    title: '卡片二',
  },
];

describe('ReviewPlanReinforcementAction', () => {
  it('优先选择有真实证据推荐的卡片，没有推荐时回退首张候选', () => {
    expect(selectReviewPlanReinforcementCardIds(candidates)).toEqual(['card-2']);
    expect(
      selectReviewPlanReinforcementCardIds(
        candidates.map(candidate => ({ ...candidate, recommended: false }))
      )
    ).toEqual(['card-1']);
  });

  it('统一把自主强化选择转换为练习意图并关闭选择器', () => {
    const close = vi.fn();
    const onOpenPractice = vi.fn();

    startReviewPlanReinforcement({
      close,
      onOpenPractice,
      planId: 'plan-1',
      planVersionId: 'version-1',
      selectedCardIds: ['card-2', 'card-1'],
    });

    expect(close).toHaveBeenCalledTimes(1);
    expect(onOpenPractice).toHaveBeenCalledWith({
      kind: 'start',
      orderedCardIds: ['card-2', 'card-1'],
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'reinforcement',
    });
  });

  it('独立页面没有卡片时不关闭弹窗；有卡片时写入稳定 URL 队列', () => {
    const close = vi.fn();
    const setParams = vi.fn();

    startReviewPlanReinforcement({
      close,
      planId: 'plan-1',
      planVersionId: 'version-1',
      selectedCardIds: [],
      setParams,
    });
    expect(close).not.toHaveBeenCalled();
    expect(setParams).not.toHaveBeenCalled();

    startReviewPlanReinforcement({
      close,
      planId: 'plan-1',
      planVersionId: 'version-1',
      selectedCardIds: ['card-1'],
      setParams,
    });
    expect(close).toHaveBeenCalledTimes(1);
    expect(setParams).toHaveBeenCalledWith({
      cardId: 'card-1',
      mode: 'practice',
      planId: 'plan-1',
      practiceMode: 'reinforcement',
      queueCards: 'card-1',
    });
  });
});
