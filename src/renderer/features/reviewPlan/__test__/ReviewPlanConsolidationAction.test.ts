import { describe, expect, it, vi } from 'vitest';
import { startReviewPlanConsolidation } from '../ReviewPlanConsolidationAction';

describe('startReviewPlanConsolidation', () => {
  it('通关后按全卡随机顺序启动一轮巩固', () => {
    const onOpenPractice = vi.fn();

    startReviewPlanConsolidation({
      cardIds: ['card-1', 'card-2', 'card-3'],
      dismissReminder: vi.fn(),
      nextAction: 'completed',
      onOpenPractice,
      planId: 'plan-1',
      planStatus: 'completed',
      planVersionId: 'version-1',
      structureReady: true,
      trainingStage: 'completed',
    });

    expect(onOpenPractice).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'start',
        planId: 'plan-1',
        planVersionId: 'version-1',
        practiceMode: 'consolidation',
      })
    );
    const request = onOpenPractice.mock.calls[0]?.[0];
    expect(request.orderedCardIds).toHaveLength(3);
    expect(new Set(request.orderedCardIds)).toEqual(
      new Set(['card-1', 'card-2', 'card-3'])
    );
  });

  it('存在未完成巩固会话时优先恢复，不重新生成随机顺序', () => {
    const resumeReview = vi.fn();
    const onOpenPractice = vi.fn();

    startReviewPlanConsolidation({
      cardIds: ['card-1', 'card-2'],
      dismissReminder: vi.fn(),
      nextAction: 'consolidation',
      onOpenPractice,
      planId: 'plan-1',
      planStatus: 'active',
      planVersionId: 'version-1',
      resumableConsolidation: true,
      resumeReview,
      structureReady: true,
      trainingStage: 'completed',
    });

    expect(resumeReview).toHaveBeenCalledTimes(1);
    expect(onOpenPractice).not.toHaveBeenCalled();
  });

  it('未满足通关或结构门禁时不创建巩固会话', () => {
    const onOpenPractice = vi.fn();
    const setParams = vi.fn();

    startReviewPlanConsolidation({
      cardIds: ['card-1'],
      dismissReminder: vi.fn(),
      nextAction: 'practice',
      onOpenPractice,
      planId: 'plan-1',
      planStatus: 'active',
      planVersionId: 'version-1',
      setParams,
      structureReady: false,
      trainingStage: 'focus',
    });

    expect(onOpenPractice).not.toHaveBeenCalled();
    expect(setParams).not.toHaveBeenCalled();
  });
});
