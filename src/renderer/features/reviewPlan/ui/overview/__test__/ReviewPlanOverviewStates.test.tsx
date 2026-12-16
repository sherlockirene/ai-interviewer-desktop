// 复习总览在同一 Ready 布局中的非正常态与恢复操作测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanOverviewDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { buildReviewPlanOverviewViewState } from '../../../model/reviewPlanOverviewViewState';
import { ReviewPlanOverview } from '../ReviewPlanOverview';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import {
  reviewPlanGeneratingFixture,
  reviewPlanGenerationFailedFixture,
  reviewPlanSystemFallbackFixture,
  reviewPlanUsableIncompleteFixture,
} from '../__storybooks__/reviewPlanOverviewStateFixtures';

const readyPlan = reviewPlanOverviewReadyFixture.plan;

if (!readyPlan) {
  throw new Error('复习总览正常态 fixture 必须包含计划');
}

vi.mock('renderer/shared/ui/primitives/charts/SessionTrendChart', () => ({
  SessionTrendChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} />
  ),
}));

vi.mock('renderer/shared/ui/primitives/charts/SignalDistributionChart', () => ({
  SignalDistributionChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} />
  ),
}));

const roots: ReturnType<typeof createRoot>[] = [];

const renderOverview = (
  /** 当前状态使用的展示模型。 */ model: ReviewPlanOverviewDisplayModel,
  /** 需要断言的可选恢复回调。 */ callbacks: {
    hasResumableAttempt?: boolean;
    onArchivePlan?: () => void;
    onCreatePlan?: () => void;
    onDeletePlan?: () => void;
    onCompletePlan?: () => void;
    onOpenAdjustment?: () => void;
    onPausePlan?: () => void;
    onRegeneratePlan?: () => void;
    onResumePlan?: () => void;
    onRestorePlan?: () => void;
    onResumeReview?: () => void;
    onRetryEvaluation?: () => void;
    onStartReview?: () => void;
  } = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReviewPlanOverview
        model={model}
        viewState={buildReviewPlanOverviewViewState({
          hasResumableAttempt: callbacks.hasResumableAttempt,
          model,
        })}
        onArchivePlan={callbacks.onArchivePlan}
        onCreatePlan={callbacks.onCreatePlan}
        onDeletePlan={callbacks.onDeletePlan}
        onCompletePlan={callbacks.onCompletePlan}
        onOpenAdjustment={callbacks.onOpenAdjustment}
        onOpenCard={vi.fn()}
        onPausePlan={callbacks.onPausePlan}
        onRegeneratePlan={callbacks.onRegeneratePlan}
        onResumePlan={callbacks.onResumePlan}
        onRestorePlan={callbacks.onRestorePlan}
        onResumeReview={callbacks.onResumeReview}
        onRetryEvaluation={callbacks.onRetryEvaluation}
        onSelectPlan={vi.fn()}
        onStartReview={callbacks.onStartReview ?? vi.fn()}
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanOverview abnormal states', () => {
  it('keeps plan completeness visible for a complete active plan', () => {
    const container = renderOverview(reviewPlanOverviewReadyFixture);

    expect(
      container.querySelector('[data-plan-completeness="100"]')
    ).toBeTruthy();
    expect(container.textContent).toContain('结构字段完整度 100%');
  });

  it('顶部工作量统计唯一当前队列中的正式与阶段任务', () => {
    const container = renderOverview(reviewPlanOverviewReadyFixture);
    const workload = container.querySelector(
      '[data-formal-queue-workload]'
    );

    expect(workload?.textContent).toBe('2 张 · 预计 8 分钟');
  });

  it('完整计划也常驻提供安全重新生成入口', () => {
    const onRegeneratePlan = vi.fn();
    const container = renderOverview(reviewPlanOverviewReadyFixture, {
      onRegeneratePlan,
    });

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-regenerate-review-plan]')
        ?.click()
    );

    expect(onRegeneratePlan).toHaveBeenCalledTimes(1);
  });

  it('活动系统兜底计划显示明确失败来源和重新生成入口', () => {
    const onRegeneratePlan = vi.fn();
    const container = renderOverview(reviewPlanSystemFallbackFixture, {
      onRegeneratePlan,
    });

    expect(container.textContent).toContain(
      'AI 生成失败，已创建系统兜底计划'
    );
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-regenerate-review-plan]')
        ?.click()
    );
    expect(onRegeneratePlan).toHaveBeenCalledTimes(1);
  });

  it('lets an active plan enter the paused state from the same overview', () => {
    const onPausePlan = vi.fn();
    const container = renderOverview(reviewPlanOverviewReadyFixture, {
      onPausePlan,
    });

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-pause-review-plan]')
        ?.click()
    );
    expect(onPausePlan).toHaveBeenCalledTimes(1);
  });

  it('允许归档当前计划并将归档计划单独分组', () => {
    const onArchivePlan = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      availablePlans: [
        ...reviewPlanOverviewReadyFixture.availablePlans,
        {
          id: 'plan-archived',
          title: '历史专项计划',
          status: 'archived',
          statusLabel: '已归档',
        },
      ],
    };
    const container = renderOverview(model, { onArchivePlan });

    expect(container.querySelector('optgroup[label="使用中的计划"]')).toBeTruthy();
    expect(container.querySelector('optgroup[label="已归档计划"]')).toBeTruthy();
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-archive-review-plan]')
        ?.click()
    );
    expect(onArchivePlan).toHaveBeenCalledTimes(1);
  });

  it('归档计划只提供恢复入口', () => {
    const onRestorePlan = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      plan: {
        ...readyPlan,
        status: 'archived',
        statusLabel: '已归档',
      },
      queue: [],
      queueState: 'paused',
    };
    const container = renderOverview(model, { onRestorePlan });

    expect(container.querySelector('[data-archive-review-plan]')).toBeNull();
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-restore-review-plan]')
        ?.click()
    );
    expect(onRestorePlan).toHaveBeenCalledTimes(1);
  });

  it('提供永久删除计划的独立入口', () => {
    const onDeletePlan = vi.fn();
    const container = renderOverview(reviewPlanOverviewReadyFixture, {
      onDeletePlan,
    });

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-delete-review-plan]')
        ?.click()
    );
    expect(onDeletePlan).toHaveBeenCalledTimes(1);
  });

  it('全部主阶段达标后由用户明确完成计划', () => {
    const onCompletePlan = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      plan: {
        ...readyPlan,
        currentStageLabel: '全部阶段目标已达成',
        completionAvailable: true,
      },
    };
    const container = renderOverview(model, { onCompletePlan });

    const completeButton = container.querySelector<HTMLButtonElement>(
      '[data-complete-review-plan]'
    );
    expect(completeButton?.textContent).toContain('完成计划');
    act(() => completeButton?.click());
    expect(onCompletePlan).toHaveBeenCalledTimes(1);
  });

  it('keeps a usable incomplete plan executable and offers safe regeneration', () => {
    const onRegeneratePlan = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      completeness: {
        status: 'available',
        percentage: 84,
        level: 'usable',
        missingLabels: ['训练依据', '卡片安排原因'],
      },
    };
    const container = renderOverview(model, { onRegeneratePlan });

    expect(container.textContent).toContain('结构字段完整度 84%');
    expect(container.textContent).toContain('训练依据、卡片安排原因');
    expect(container.querySelector('[data-start-plan-review]')).toBeTruthy();
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-regenerate-review-plan]')
        ?.click()
    );
    expect(onRegeneratePlan).toHaveBeenCalledTimes(1);
  });

  it('关键缺失时明确说明结构完整但当前不可执行', () => {
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      completeness: {
        status: 'available',
        percentage: 97,
        level: 'blocked',
        missingLabels: ['卡片阶段归属'],
      },
    };
    const container = renderOverview(model);

    expect(container.textContent).toContain(
      '结构字段完整度 97% · 当前不可执行'
    );
  });

  it('在原阶段布局中保留已有详情并标明缺失范围', () => {
    const container = renderOverview(reviewPlanUsableIncompleteFixture);

    expect(container.textContent).toContain('当前阶段拆解');
    expect(container.textContent).toContain('有效练习');
    expect(container.textContent).toContain('如何保证缓存与数据库一致性？');
    expect(container.textContent).toContain('阶段详情不完整');
    expect(container.textContent).toContain('缺少 2 项条件进度');
    expect(container.textContent).toContain('已有内容仍可用于复习');
  });

  it('计划生成中保留未来负荷位置且不继承 Ready 的预测数字', () => {
    const container = renderOverview(reviewPlanGeneratingFixture);

    expect(container.textContent).toContain('未来 7 天负载');
    expect(container.textContent).toContain('正在建立未来负荷');
    expect(container.textContent).not.toContain('7 天确定到期18 卡次');
    expect(container.textContent).not.toContain('明天18 分钟');
    expect(container.textContent).toContain('等待训练阶段');
  });

  it('计划生成失败时在原位解释负荷不可用且不编造日期', () => {
    const container = renderOverview(reviewPlanGenerationFailedFixture);

    expect(container.textContent).toContain('未来 7 天负载');
    expect(container.textContent).toContain('未来负荷暂不可用');
    expect(container.textContent).toContain('当前没有可验证的排期数据');
    expect(container.textContent).toContain('不会补造到期日期或新卡引入日期');
  });

  it('blocks review when the current generated plan has critical gaps', () => {
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      completeness: {
        status: 'available',
        percentage: 58,
        level: 'blocked',
        missingLabels: ['训练阶段', '计划成功标准'],
      },
    };
    const container = renderOverview(model, {
      onRegeneratePlan: vi.fn(),
    });

    expect(container.textContent).toContain('结构字段完整度 58%');
    expect(container.querySelector('[data-start-plan-review]')).toBeNull();
    expect(
      container.querySelector('[data-regenerate-review-plan]')
    ).toBeTruthy();
  });

  it('preserves local report data when AI evaluation is partial', () => {
    const onRetryEvaluation = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      status: 'partial',
      statusMessage:
        'AI 洞察部分缺失；聚合指标、FSRS 排期和已有诊断仍然有效。',
      diagnoses: reviewPlanOverviewReadyFixture.diagnoses.filter(
        diagnosis => diagnosis.provenance !== 'ai'
      ),
    };
    const container = renderOverview(model, { onRetryEvaluation });

    expect(container.textContent).toContain(model.statusMessage);
    expect(container.textContent).toContain('计划表现');
    expect(container.textContent).toContain('今日安排');
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-retry-plan-evaluation]')
        ?.click()
    );
    expect(onRetryEvaluation).toHaveBeenCalledTimes(1);
  });

  it('keeps the formal entry visible and disabled when today has no schedule', () => {
    const onStartReview = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      queue: [],
      queueState: 'empty',
      queueMessage: '今天没有到期或需要提前安排的卡片，可以安心休息。',
    };
    const container = renderOverview(model, {
      onStartReview,
    });
    const emptyAction = container.querySelector<HTMLButtonElement>(
      '[data-start-plan-review]'
    );

    expect(container.textContent).toContain(model.queueMessage);
    expect(emptyAction?.textContent).toContain('今日暂无排期');
    expect(emptyAction?.disabled).toBe(true);
    expect(container.textContent).not.toContain('检测到未完成回答');
    act(() => emptyAction?.click());
    expect(onStartReview).not.toHaveBeenCalled();
  });

  it('distinguishes cards waiting to become due from a truly empty queue', () => {
    const onStartReview = vi.fn();
    const laterCard = {
      ...reviewPlanOverviewReadyFixture.queue[0],
      id: 'queue-later',
      cardId: 'card-later',
      availability: 'later' as const,
      scheduleLabel: '今天 15:30',
      scheduleAt: Date.parse('2026-07-26T15:30:00+08:00'),
    };
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      queue: [laterCard],
      queueState: 'waiting',
      queueMessage: '当前没有需要立即复习的卡片，下一张将在今天 15:30 可练。',
    };
    const container = renderOverview(model, { onStartReview });
    const waitingAction = container.querySelector<HTMLButtonElement>(
      '[data-start-plan-review]'
    );

    expect(container.textContent).toContain(model.queueMessage);
    expect(waitingAction?.textContent).toContain('等待下一张到期');
    expect(waitingAction?.disabled).toBe(true);
    act(() => waitingAction?.click());
    expect(onStartReview).not.toHaveBeenCalled();
  });

  it('today queue empty still preserves unfinished draft resume entry', () => {
    const onResumeReview = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      queue: [],
      queueState: 'empty',
      queueMessage: '今天没有新的到期卡片，但仍保留一份未完成回答。',
    };
    const container = renderOverview(model, {
      hasResumableAttempt: true,
      onResumeReview,
    });

    const resumeAction = container.querySelector<HTMLButtonElement>(
      '[data-resume-plan-review]'
    );
    expect(resumeAction).not.toBeNull();
    expect(resumeAction?.textContent).toContain('继续本轮复习');
    act(() => resumeAction?.click());
    expect(onResumeReview).toHaveBeenCalledOnce();
  });

  it('makes overdue cards and their immediate action explicit', () => {
    const onStartReview = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      queueState: 'overdue',
      queueMessage: '有 2 张卡片已经逾期，建议优先完成后再继续新内容。',
      queue: reviewPlanOverviewReadyFixture.queue.map((item, index) =>
        index < 2
          ? { ...item, reasonLabels: ['已经逾期', ...item.reasonLabels] }
          : item
      ),
    };
    const container = renderOverview(model, { onStartReview });

    expect(container.textContent).toContain(model.queueMessage);
    expect(container.textContent).toContain('继续今日复习');
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-start-plan-review]')
        ?.click()
    );
    expect(onStartReview).toHaveBeenCalledTimes(1);
  });

  it('retains the report while a paused plan waits for an explicit resume', () => {
    const onResumePlan = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      plan: {
        ...readyPlan,
        status: 'paused',
        statusLabel: '已暂停',
      },
      queue: [],
      queueState: 'paused',
      queueMessage: '暂停期间不会产生今日队列，历史报告和复习记录仍然保留。',
    };
    const container = renderOverview(model, { onResumePlan });

    expect(container.textContent).toContain('计划表现');
    expect(container.textContent).toContain(model.queueMessage);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-resume-review-plan]')
        ?.click()
    );
    expect(onResumePlan).toHaveBeenCalledTimes(1);
  });

  it('keeps a completed report and offers a new plan instead of more queue work', () => {
    const onCreatePlan = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      plan: {
        ...readyPlan,
        status: 'completed',
        statusLabel: '已完成',
        currentStageLabel: '全部阶段已完成',
      },
      queue: [],
      queueState: 'completed',
      queueMessage: '当前计划目标已完成，报告和成长记录将继续保留。',
    };
    const container = renderOverview(model, { onCreatePlan });

    expect(container.textContent).toContain('计划表现');
    expect(
      container.querySelector<HTMLButtonElement>('[data-start-plan-review]')
        ?.textContent
    ).toContain('今日复习已完成');
    expect(container.textContent).toContain('新建复习计划');
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-create-review-plan]')
        ?.click()
    );
    expect(onCreatePlan).toHaveBeenCalledTimes(1);
  });

  it('hides pending adjustment entry while keeping the current version visible', () => {
    const onOpenAdjustment = vi.fn();
    const model: ReviewPlanOverviewDisplayModel = {
      ...reviewPlanOverviewReadyFixture,
      adjustment: {
        status: 'approval_required',
        summary: '建议新增一个失败恢复补救阶段，确认前不会修改当前计划。',
      },
    };
    const container = renderOverview(model, { onOpenAdjustment });

    expect(container.textContent).toContain('计划表现');
    expect(container.textContent).not.toContain(model.adjustment.summary);
    expect(container.textContent).not.toContain('查看并确认调整');
    expect(container.querySelector('[data-adjust-review-plan]')).toBeNull();
    expect(container.querySelector('[data-open-plan-adjustment]')).toBeNull();
    expect(onOpenAdjustment).not.toHaveBeenCalled();
  });
});
