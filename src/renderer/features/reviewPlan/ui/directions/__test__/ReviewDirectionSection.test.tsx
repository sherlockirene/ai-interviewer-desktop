// 复习方向建议正常态的信息层级与去向选择交互测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import type {
  ReviewDirectionDisplayModel,
  ReviewDirectionSectionDisplayModel,
} from '../../../model/reviewPlanDisplayModels';
import {
  PlanDestinationDialog,
  type PlanDestinationSelection,
} from '../PlanDestinationDialog';
import { PlanTrainingSettings } from '../PlanTrainingSettings';
import { ReviewDirectionSection } from '../ReviewDirectionSection';

const roots: ReturnType<typeof createRoot>[] = [];

const directions: ReviewDirectionDisplayModel[] = [
  {
    id: 'direction-evidence',
    title: '让回答更有证据支撑',
    reason: '多道回答给出了判断，但缺少数字、结果和个人贡献。',
    expectedOutcome: '形成可以复用的事实链，让关键结论更可信。',
    focusDimensions: ['说服力', '完整度'],
    priority: 'high',
    relatedCardCount: 4,
  },
  {
    id: 'direction-structure',
    title: '压缩铺垫并先讲结论',
    reason: '回答中的背景信息偏长，关键决策出现得较晚。',
    expectedOutcome: '在一分钟内清楚表达结论、依据和行动。',
    focusDimensions: ['清晰度', '切题度'],
    priority: 'medium',
    relatedCardCount: 3,
  },
  {
    id: 'direction-boundary',
    title: '补齐方案边界与取舍',
    reason: '能够描述方案，但对失败路径和限制条件解释不足。',
    expectedOutcome: '面对深入追问时可以解释选择依据和风险。',
    focusDimensions: ['可靠性', '完整度'],
    priority: 'medium',
    relatedCardCount: 2,
  },
];

const model: ReviewDirectionSectionDisplayModel = {
  status: 'ready',
  sourceLabel: '本轮整轮复盘 · 8 道有效题',
  directions,
  existingPlans: [
    { id: 'plan-backend', title: '后端面试冲刺', statusLabel: '进行中' },
    { id: 'plan-expression', title: '项目表达强化', statusLabel: '已暂停' },
  ],
  provenance: {
    source: 'ai',
    label: 'AI 方向建议',
    explanation: '根据本轮单题复盘证据与整轮趋势归纳，尚未创建计划。',
  },
};

const creationDraft: ReviewPlanCreationDraft = {
  source: {
    kind: 'ai_direction',
    proposalId: directions[0].id,
    sessionId: 'session-byte',
    reviewFingerprint: 'review-fingerprint',
  },
  direction: {
    title: directions[0].title,
    reason: directions[0].reason,
    expectedOutcome: directions[0].expectedOutcome,
    focusDimensions: directions[0].focusDimensions,
    priority: directions[0].priority,
    provenance: 'ai',
  },
  candidateCards: [
    {
      cardId: 'card-1',
      order: 1,
      questionTitle: '介绍缓存与数据库一致性方案',
      reviewFocus: '补齐失败窗口与补偿机制',
      priority: 'high',
      totalScore: 58,
    },
    {
      cardId: 'card-2',
      order: 2,
      questionTitle: '如何验证消息最终一致性',
      reviewFocus: '加入可观测指标与异常验证',
      priority: 'medium',
      totalScore: 72,
    },
  ],
  selectedCardIds: ['card-1'],
  destination: { kind: 'new_plan' },
  userOverrides: {},
};

const render = (element: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return container;
};

const renderDialog = (element: React.ReactNode) => {
  render(element);
  return document.body;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewDirectionSection', () => {
  it('完整展示证据化方向、预期收益、维度和卡片范围', () => {
    const container = render(
      <ReviewDirectionSection
        model={model}
        onSelectDirection={vi.fn()}
      />
    );

    expect(container.textContent).toContain('建议优先从这些方向开始');
    expect(container.textContent).toContain(model.sourceLabel);
    expect(container.textContent).toContain(model.provenance.label);
    expect(container.textContent).toContain(model.provenance.explanation);
    expect(container.querySelectorAll('[data-review-direction]')).toHaveLength(3);
    expect(container.textContent).toContain(directions[0].reason);
    expect(container.textContent).toContain(directions[0].expectedOutcome);
    expect(container.textContent).toContain('说服力');
    expect(container.textContent).toContain('关联 4 张卡片');
  });

  it('方向区不再嵌套父卡材质，建议项保持独立弱卡', () => {
    const container = render(
      <ReviewDirectionSection
        model={model}
        onSelectDirection={vi.fn()}
      />
    );

    const section = container.querySelector('[data-review-direction-section]');
    expect(section?.className).toContain('space-y-4');
    expect(section?.className).toContain('p-4');
    expect(section?.className).not.toContain('rounded-md');
    expect(section?.className).not.toContain('border');
    expect(section?.className).not.toContain('bg-');

    const directionCard = container.querySelector('[data-review-direction]');
    expect(directionCard?.className).toContain(
      'bg-[var(--ui-surface-raised)]'
    );
    expect(directionCard?.className).toContain('rounded-lg');
    expect(directionCard?.className).not.toContain('border');
  });

  it('方向操作按钮用主题色呈现明确的悬停反馈', () => {
    const container = render(
      <ReviewDirectionSection
        model={model}
        onSelectDirection={vi.fn()}
      />
    );

    const button = container.querySelector('[data-select-review-direction]');
    expect(button?.className).toContain('bg-[var(--ui-selected-surface)]');
    expect(button?.className).toContain('border-[var(--ui-selected-border)]');
    expect(button?.className).toContain('text-[var(--ui-action)]');
    expect(button?.className).toContain('hover:bg-[var(--ui-action-hover)]');
    expect(button?.className).toContain(
      'hover:text-[var(--ui-action-foreground)]'
    );
  });

  it('选择方向时只回传稳定方向标识', () => {
    const onSelectDirection = vi.fn();
    const container = render(
      <ReviewDirectionSection
        model={model}
        onSelectDirection={onSelectDirection}
      />
    );

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-select-review-direction="direction-structure"]'
        )
        ?.click()
    );

    expect(onSelectDirection).toHaveBeenCalledWith('direction-structure');
  });

  it('将所有方向操作固定在卡片底部并复用整轮复盘维度颜色', () => {
    const container = render(
      <ReviewDirectionSection
        model={model}
        onSelectDirection={vi.fn()}
      />
    );

    const actionSlots = container.querySelectorAll(
      '[data-review-direction-action]'
    );
    expect(actionSlots).toHaveLength(3);
    for (const slot of actionSlots) {
      expect(slot.className).toContain('mt-auto');
    }

    const expectedColors = new Map([
      ['切题度', 'var(--chart-2)'],
      ['可靠性', 'var(--chart-1)'],
      ['完整度', 'var(--chart-3)'],
      ['说服力', 'var(--chart-4)'],
      ['清晰度', 'var(--chart-5)'],
    ]);
    for (const [dimension, color] of expectedColors) {
      const tag = container.querySelector<HTMLElement>(
        `[data-review-dimension="${dimension}"]`
      );
      expect(tag?.style.color).toBe(color);
      expect(tag?.style.backgroundColor).toContain('color-mix');
      expect(tag?.style.borderColor).toContain('color-mix');
    }
  });

  it('没有有效方向时允许基于本轮有效卡片自行创建计划', () => {
    const onCreateManualPlan = vi.fn();
    const container = render(
      <ReviewDirectionSection
        model={{ ...model, directions: [], status: 'empty' }}
        onCreateManualPlan={onCreateManualPlan}
        onSelectDirection={vi.fn()}
      />
    );

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-create-manual-review-plan]')
        ?.click()
    );

    expect(container.textContent).toContain('自行创建复习计划');
    expect(onCreateManualPlan).toHaveBeenCalledOnce();
  });

  it('创建设置只编辑天数和强度，并展示程序派生的每日建议投入', () => {
    const onChange = vi.fn();
    const container = render(
      <PlanTrainingSettings
        recommendedDurationDays={3}
        userOverrides={{}}
        recommendedDailyMinutes={32}
        onChange={onChange}
      />
    );

    const settings = container.querySelector('[data-plan-training-settings]');
    expect(settings?.className).toContain('bg-[var(--ui-surface-raised)]');
    expect(settings?.className).not.toContain('border');
    expect(container.querySelector('[data-plan-goal-input]')).toBeNull();
    expect(
      container.querySelector('[data-plan-daily-minutes-input]')
    ).toBeNull();
    expect(container.textContent).toContain('每日建议约 32 分钟');
    expect(
      container.querySelector<HTMLInputElement>('[data-plan-duration-input]')
        ?.value
    ).toBe('3');
    expect(
      container.querySelector<HTMLSelectElement>('[data-plan-intensity-input]')
        ?.value
    ).toBe('standard');

    const durationInput = container.querySelector<HTMLInputElement>(
      '[data-plan-duration-input]'
    );
    const intensityInput = container.querySelector<HTMLSelectElement>(
      '[data-plan-intensity-input]'
    );
    expect(durationInput).not.toBeNull();
    expect(intensityInput).not.toBeNull();
    fireEvent.change(durationInput!, { target: { value: '10' } });
    fireEvent.change(intensityInput!, { target: { value: 'intensive' } });

    expect(onChange).toHaveBeenNthCalledWith(1, { durationDays: 10 });
    expect(onChange).toHaveBeenNthCalledWith(2, { intensity: 'intensive' });
  });
});

describe('PlanDestinationDialog', () => {
  it('将创建计划窗口挂载到全局 document.body', () => {
    render(
      <PlanDestinationDialog
        direction={directions[0]}
        existingPlans={model.existingPlans}
        isOpen
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    const content = document.body.querySelector(
      '[data-plan-destination-dialog]'
    );
    const overlay = content?.closest('dialog')?.parentElement;
    expect(overlay?.parentElement).toBe(document.body);
  });

  it('默认推荐新建计划并明确确认前不创建计划', () => {
    const onConfirm = vi.fn<(selection: PlanDestinationSelection) => void>();
    const container = renderDialog(
      <PlanDestinationDialog
        direction={directions[0]}
        existingPlans={model.existingPlans}
        isOpen
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    expect(container.textContent).toContain(directions[0].title);
    expect(container.textContent).toContain('创建新计划');
    expect(container.textContent).toContain('加入已有计划');
    expect(container.textContent).toContain('确认前不会创建或修改任何计划');
    expect(
      container
        .querySelector<HTMLInputElement>('[data-plan-destination="new_plan"]')
        ?.checked
    ).toBe(true);

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-confirm-plan-destination]')
        ?.click()
    );
    expect(onConfirm).toHaveBeenCalledWith({ kind: 'new_plan' });
  });

  it('加入已有计划时回传所选计划并保留调整确认语义', () => {
    const onConfirm = vi.fn<(selection: PlanDestinationSelection) => void>();
    const container = renderDialog(
      <PlanDestinationDialog
        direction={directions[0]}
        existingPlans={model.existingPlans}
        isOpen
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    act(() =>
      container
        .querySelector<HTMLInputElement>(
          '[data-plan-destination="existing_plan"]'
        )
        ?.click()
    );
    act(() =>
      container
        .querySelector<HTMLInputElement>(
          '[data-existing-plan="plan-expression"]'
        )
        ?.click()
    );

    expect(container.textContent).toContain('重大变更仍会再次征求确认');
    expect(
      container
        .querySelector<HTMLInputElement>(
          '[data-existing-plan="plan-expression"]'
        )
        ?.checked
    ).toBe(true);

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-confirm-plan-destination]')
        ?.click()
    );
    expect(onConfirm).toHaveBeenCalledWith({
      kind: 'existing_plan',
      planId: 'plan-expression',
    });
  });

  it('展示本轮候选卡片并允许用户增减最终选卡', () => {
    const onCardSelectionChange = vi.fn();
    const container = renderDialog(
      <PlanDestinationDialog
        direction={directions[0]}
        draft={creationDraft}
        existingPlans={model.existingPlans}
        isOpen
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        onCardSelectionChange={onCardSelectionChange}
      />
    );

    expect(container.textContent).toContain('已选 1 / 2 张本轮卡片');
    expect(container.textContent).toContain(
      creationDraft.candidateCards[0].questionTitle
    );
    expect(container.textContent).toContain(
      creationDraft.candidateCards[1].questionTitle
    );
    const selection = container.querySelector('[data-plan-card-selection]');
    expect(selection?.className).toContain('bg-[var(--ui-surface-raised)]');
    expect(selection?.className).not.toContain('border');
    const candidateCards = Array.from(
      container.querySelectorAll<HTMLElement>('[data-plan-card]')
    );
    expect(candidateCards).toHaveLength(2);
    expect(candidateCards[0].className).toContain(
      'border-[var(--ui-selected-border)]'
    );
    expect(candidateCards[0].className).toContain(
      'bg-[var(--ui-selected-surface)]'
    );
    expect(candidateCards[1].className).toContain('border-transparent');

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-toggle-plan-card="card-2"]'
        )
        ?.click()
    );

    expect(onCardSelectionChange).toHaveBeenCalledWith('card-2', true);
  });

  it('没有选择任何卡片时禁止确认生成计划', () => {
    const container = renderDialog(
      <PlanDestinationDialog
        direction={directions[0]}
        draft={{ ...creationDraft, selectedCardIds: [] }}
        existingPlans={model.existingPlans}
        isOpen
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        onCardSelectionChange={vi.fn()}
      />
    );

    expect(container.textContent).toContain('至少选择 1 张本轮有效卡片');
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-confirm-plan-destination]'
      )?.disabled
    ).toBe(true);
  });

  it('只允许调整确认周期和训练强度，分钟数由程序派生', () => {
    const onUserOverridesChange = vi.fn();
    const container = renderDialog(
      <PlanDestinationDialog
        direction={directions[0]}
        draft={creationDraft}
        existingPlans={model.existingPlans}
        isOpen
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        onUserOverridesChange={onUserOverridesChange}
      />
    );

    expect(container.textContent).toContain('训练设置');
    expect(container.textContent).toContain('每日建议约 4 分钟');
    expect(
      container.querySelector<HTMLInputElement>('[data-plan-duration-input]')
        ?.value
    ).toBe('3');
    expect(container.querySelector('[data-plan-goal-input]')).toBeNull();
    expect(
      container.querySelector('[data-plan-daily-minutes-input]')
    ).toBeNull();

    const durationInput = container.querySelector<HTMLInputElement>(
      '[data-plan-duration-input]'
    );
    if (!durationInput) throw new Error('duration_input_missing');
    fireEvent.change(durationInput, { target: { value: '10' } });
    expect(onUserOverridesChange).toHaveBeenCalledWith({
      ...creationDraft.userOverrides,
      durationDays: 10,
    });

    const select = container.querySelector<HTMLSelectElement>(
      '[data-plan-intensity-input]'
    );
    if (!select) throw new Error('intensity_input_missing');
    fireEvent.change(select, { target: { value: 'intensive' } });
    expect(onUserOverridesChange).toHaveBeenCalledWith({
      ...creationDraft.userOverrides,
      intensity: 'intensive',
    });
  });

});
