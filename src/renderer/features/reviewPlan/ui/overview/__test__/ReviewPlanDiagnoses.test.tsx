// 跨练习诊断必须紧凑聚合多卡证据并支持下钻。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanDiagnosisDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { ReviewPlanDiagnoses } from '../ReviewPlanDiagnoses';

const roots: ReturnType<typeof createRoot>[] = [];

const diagnosis: ReviewPlanDiagnosisDisplayModel = {
  id: 'repeated-difficulty',
  title: '5 张卡连续复习仍然吃力',
  detail: '最近两次正式复习都选择了“重来”或“困难”。',
  provenance: 'aggregate',
  tone: 'focus',
  relatedCards: Array.from({ length: 5 }, (_, index) => ({
    cardId: `card-${index + 1}`,
    title: `第 ${index + 1} 道关键题`,
    ratingPathLabel: index === 0 ? '困难 → 重来' : '重来 → 困难',
  })),
};

const renderDiagnoses = (onOpenCard = vi.fn()) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReviewPlanDiagnoses
        diagnoses={[diagnosis]}
        onOpenCard={onOpenCard}
      />
    )
  );
  return { container, onOpenCard };
};

const renderAiState = (
  /** AI 诊断生命周期。 */ aiStatus:
    | 'not_requested'
    | 'pending'
    | 'partial'
    | 'ready'
    | 'failed'
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const onRetry = vi.fn();
  act(() =>
    root.render(
      <ReviewPlanDiagnoses
        aiStatus={aiStatus}
        diagnoses={[
          {
            ...diagnosis,
            id: 'ai-insight',
            provenance: 'ai',
            confidenceLabel: '中置信度 · 仅覆盖部分练习。',
            completenessLabel: '输入覆盖 2/4 张卡 · 输出部分可用',
            suggestedAction: '优先复习证据题',
          },
        ]}
        onRetryEvaluation={onRetry}
      />
    )
  );
  return { container, onRetry };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanDiagnoses', () => {
  it('聚合诊断保持三列等宽并允许长题目自然换行', () => {
    const { container } = renderDiagnoses();
    const article = container.querySelector<HTMLElement>(
      '[data-review-plan-diagnosis="repeated-difficulty"]'
    );
    const title = container.querySelector<HTMLElement>(
      '[data-diagnosis-card-title="card-1"]'
    );

    expect(article?.className).not.toContain('lg:col-span-2');
    expect(article?.className).toContain('min-w-0');
    expect(title?.className).toContain('whitespace-normal');
    expect(title?.className).toContain('break-words');
    expect(title?.className).not.toContain('truncate');
  });

  it('仅有一条诊断时保持紧凑卡宽，不横向拉伸内容', () => {
    const { container } = renderDiagnoses();
    const grid = container.querySelector<HTMLElement>(
      '[data-review-plan-diagnosis-grid]'
    );
    const card = container.querySelector<HTMLElement>(
      '[data-review-plan-diagnosis="repeated-difficulty"]'
    );

    expect(grid?.className).toContain('lg:grid-cols-3');
    expect(card?.className).toContain('min-h-32');
    expect(card?.className).not.toContain('flex-row');
  });

  it('诊断卡按内容自适应高度并共享卡片材质', () => {
    const { container } = renderDiagnoses();
    const article = container.querySelector(
      '[data-review-plan-diagnosis="repeated-difficulty"]'
    );

    expect(article?.parentElement?.className).toContain('items-start');
    expect(article?.className).not.toContain('h-full');
    expect(article?.className).toContain('min-h-32');
    expect(article?.className).not.toContain('bg-[var(--ui-status-error-surface)]');
  });

  it('默认展示三张相关卡并可展开其余卡片', () => {
    const { container } = renderDiagnoses();

    expect(
      container.querySelectorAll('[data-diagnosis-related-card]')
    ).toHaveLength(3);
    expect(container.textContent).toContain('展开其余 2 张');

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-expand-diagnosis-cards]')
        ?.click()
    );

    expect(
      container.querySelectorAll('[data-diagnosis-related-card]')
    ).toHaveLength(5);
    expect(container.textContent).toContain('收起');
  });

  it('点击具体题目进入对应卡片成长详情', () => {
    const { container, onOpenCard } = renderDiagnoses();

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-diagnosis-related-card="card-1"]'
        )
        ?.click()
    );

    expect(onOpenCard).toHaveBeenCalledWith('card-1');
  });

  it('AI洞察显示置信度、完整度和建议动作', () => {
    const { container } = renderAiState('partial');
    expect(container.textContent).toContain('AI 分析');
    expect(container.textContent).toContain('中置信度');
    expect(container.textContent).toContain('输入覆盖 2/4 张卡');
    expect(container.textContent).toContain('优先复习证据题');
  });

  it.each(['not_requested', 'ready'] as const)(
    'AI状态%s时仍保留重新生成入口',
    status => {
      const { container, onRetry } = renderAiState(status);
      const retry = container.querySelector<HTMLButtonElement>(
        '[data-retry-plan-ai-diagnosis]'
      );
      expect(retry).toBeTruthy();
      act(() => retry?.click());
      expect(onRetry).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    ['partial', '模型只分析了部分证据'],
    ['failed', 'AI 洞察生成失败'],
    ['pending', '正在生成 AI 洞察'],
  ] as const)('AI状态%s保留原诊断布局并给出明确说明', (status, message) => {
    const { container, onRetry } = renderAiState(status);
    expect(container.textContent).toContain(message);
    expect(container.querySelector('[data-review-plan-diagnosis]')).toBeTruthy();
    const retry = container.querySelector<HTMLButtonElement>(
      '[data-retry-plan-ai-diagnosis]'
    );
    if (status === 'pending') expect(retry).toBeNull();
    else {
      act(() => retry?.click());
      expect(onRetry).toHaveBeenCalledTimes(1);
    }
  });
});
