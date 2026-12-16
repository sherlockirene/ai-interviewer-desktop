// 专注复习揭晓区域必须突出主动作，并把可选 AI 复盘降为轻量辅助项。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PracticeRevealControls } from '../PracticeRevealControls';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PracticeRevealControls', () => {
  it('使用轻量分隔布局突出揭晓按钮且不再嵌套装饰卡片', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => {
      root.render(
        <PracticeRevealControls
          generateAiReview
          onReveal={vi.fn()}
          onSetGenerateAiReview={vi.fn()}
        />
      );
    });

    const controls = container.querySelector(
      '[data-practice-reveal-controls]'
    );
    const primary = container.querySelector('[data-practice-reveal-primary]');
    const divider = container.querySelector('[data-practice-reveal-divider]');
    const button = container.querySelector('[data-reveal-practice-reference]');
    const reviewOption = container.querySelector(
      '[data-practice-review-option]'
    );

    expect(controls).not.toBeNull();
    expect(controls?.getAttribute('class')).not.toContain('rounded-xl');
    expect(controls?.getAttribute('class')).not.toContain('border');
    expect(controls?.getAttribute('class')).not.toContain('bg-gradient');
    expect(controls?.getAttribute('class')).not.toContain('flex-1');
    expect(controls?.getAttribute('class')).toContain('pt-6');
    expect(controls?.getAttribute('class')).toContain('pb-3');
    expect(divider).toBeNull();
    expect(primary?.contains(button)).toBe(true);
    expect(primary?.getAttribute('class')).toContain('justify-center');
    expect(button?.getAttribute('class')).not.toContain('shadow');
    expect(button?.getAttribute('class')).toContain('practice-reveal-button');
    expect(reviewOption?.getAttribute('class')).not.toContain('border');
    expect(reviewOption?.getAttribute('class')).toContain('w-fit');
    expect(reviewOption?.textContent?.trim()).toBe('同时生成本次 AI 复盘');
    expect(
      button?.compareDocumentPosition(reviewOption as Node) ?? 0
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('没有有效回答文字时禁用并取消 AI 复盘选择', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => {
      root.render(
        <PracticeRevealControls
          canGenerateAiReview={false}
          generateAiReview
          onReveal={vi.fn()}
          onSetGenerateAiReview={vi.fn()}
        />
      );
    });

    const checkbox = container.querySelector<HTMLInputElement>(
      '[data-generate-practice-review]'
    );
    expect(checkbox?.disabled).toBe(true);
    expect(checkbox?.checked).toBe(false);
    expect(container.textContent).toContain('填写回答文字后可生成 AI 复盘');
  });
});
