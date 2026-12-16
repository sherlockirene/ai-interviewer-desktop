// 全局计划生成遮罩的阶段说明与不可关闭行为测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanGenerationJob } from 'shared/review-plan/types';
import { ReviewPlanGenerationOverlay } from '../ReviewPlanGenerationOverlay';

const roots: ReturnType<typeof createRoot>[] = [];

const job = (
  /** 当前持久化生成阶段。 */ status: ReviewPlanGenerationJob['status']
): ReviewPlanGenerationJob => ({
  id: 'job-1',
  requestId: 'request-1',
  planId: 'plan-1',
  destination: { kind: 'new_plan' },
  direction: {
    title: '本轮重点复习',
    reason: '本轮多题缺少失败闭环',
    expectedOutcome: '形成完整稳定的回答',
    focusDimensions: ['完整度'],
    priority: 'high',
    provenance: 'deterministic',
  },
  directionInputFingerprint: 'review-1',
  cards: [
    {
      cardId: 'card-1',
      questionTitle: '缓存一致性',
      reviewFocus: '失败窗口',
      priority: 'high',
    },
  ],
  status,
  attempt: status === 'repairing' ? 1 : 0,
  missingLabels: status === 'repairing' ? ['训练阶段'] : [],
  createdAt: 1,
  updatedAt: 2,
});

const render = (element: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return { container, root };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanGenerationOverlay', () => {
  it('将生成进度遮罩挂载到全局 document.body', () => {
    render(<ReviewPlanGenerationOverlay job={job('generating')} />);

    const content = document.body.querySelector(
      '[data-review-plan-generation-overlay]'
    );
    const overlay = content?.closest('dialog')?.parentElement;
    expect(overlay?.parentElement).toBe(document.body);
  });

  it('根据持久化任务阶段展示准备、生成、校验和修复说明', () => {
    const { root } = render(
      <ReviewPlanGenerationOverlay job={job('queued')} />
    );
    expect(document.body.textContent).toContain('正在准备本轮证据');

    act(() => root.render(<ReviewPlanGenerationOverlay job={job('generating')} />));
    expect(document.body.textContent).toContain('正在生成完整复习计划');

    act(() => root.render(<ReviewPlanGenerationOverlay job={job('validating')} />));
    expect(document.body.textContent).toContain('正在校验计划结构');

    act(() => root.render(<ReviewPlanGenerationOverlay job={job('repairing')} />));
    expect(document.body.textContent).toContain('正在补齐计划缺失项');
    expect(document.body.textContent).toContain('训练阶段');
  });

  it('生成阶段提供取消入口且 Escape 仍不会移除全局遮罩', () => {
    const onCancel = vi.fn();
    render(
      <ReviewPlanGenerationOverlay job={job('generating')} onCancel={onCancel} />
    );

    expect(document.body.querySelector('[data-review-plan-generation-overlay]')).toBeTruthy();
    const cancelButton = document.body.querySelector<HTMLButtonElement>(
      '[data-cancel-review-plan-generation]'
    );
    expect(cancelButton).toBeTruthy();
    cancelButton?.click();
    expect(onCancel).toHaveBeenCalledTimes(1);
    act(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    );
    expect(document.body.querySelector('[data-review-plan-generation-overlay]')).toBeTruthy();
  });
});
