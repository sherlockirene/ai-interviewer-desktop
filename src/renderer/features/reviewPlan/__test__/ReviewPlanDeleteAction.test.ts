import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { deleteReviewPlan } from '../ReviewPlanDeleteAction';

const createBundle = (
  planId: string,
  status: ReviewPlanVersionBundle['plan']['status']
) =>
  ({
    plan: { id: planId, status },
  }) as unknown as ReviewPlanVersionBundle;

const createFacade = (deletePlan: ReviewPlanFacade['deletePlan']) =>
  ({ deletePlan }) as unknown as Pick<ReviewPlanFacade, 'deletePlan'>;

describe('deleteReviewPlan', () => {
  it('删除成功后切换到下一个未归档计划、关闭对话框并刷新', async () => {
    const onSelectPlan = vi.fn();
    const close = vi.fn();
    const reload = vi.fn().mockResolvedValue(undefined);

    await deleteReviewPlan({
      bundles: [
        createBundle('plan-1', 'active'),
        createBundle('plan-2', 'active'),
        createBundle('plan-3', 'archived'),
      ],
      close,
      facade: createFacade(vi.fn().mockResolvedValue(true)),
      onReload: reload,
      onSelectPlan,
      planId: 'plan-1',
      setParams: vi.fn(),
    });

    expect(onSelectPlan).toHaveBeenCalledWith('plan-2');
    expect(close).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('没有其他计划时清理计划参数并刷新', async () => {
    const setParams = vi.fn();
    const close = vi.fn();

    await deleteReviewPlan({
      bundles: [createBundle('plan-1', 'active')],
      close,
      facade: createFacade(vi.fn().mockResolvedValue(true)),
      onReload: async () => undefined,
      planId: 'plan-1',
      setParams,
    });

    expect(setParams).toHaveBeenCalledWith({});
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('将删除失败映射为用户可理解的稳定错误', async () => {
    const setError = vi.fn();
    const failure = vi.fn().mockRejectedValue(new Error('review_plan_delete_in_progress'));

    await deleteReviewPlan({
      bundles: [createBundle('plan-1', 'active')],
      close: vi.fn(),
      facade: createFacade(failure),
      onReload: async () => undefined,
      planId: 'plan-1',
      setError,
      setParams: vi.fn(),
    });

    expect(setError).toHaveBeenCalledWith(
      '计划仍有生成或调整工作流正在执行，请等待完成或先取消工作流后再删除。'
    );
  });
});
