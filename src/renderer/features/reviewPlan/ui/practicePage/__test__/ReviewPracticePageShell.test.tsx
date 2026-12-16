// 独立专注复习页正常态的页面边界测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPracticePageShell } from '../ReviewPracticePageShell';

const roots: ReturnType<typeof createRoot>[] = [];

const renderShell = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const onReturnToOverview = vi.fn();
  act(() => {
    root.render(
      <ReviewPracticePageShell
        currentCardNumber={3}
        isReturning={false}
        onReturnToOverview={onReturnToOverview}
        planTitle="某B后端 · 系统设计强化"
        practiceModeLabel="正式复习"
        remainingMinutes={12}
        totalCardCount={5}
      >
        <div data-practice-content>问答卡片</div>
      </ReviewPracticePageShell>
    );
  });
  return { container, onReturnToOverview };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  Reflect.deleteProperty(window, 'App');
  document.body.innerHTML = '';
});

describe('ReviewPracticePageShell', () => {
  it('切换到下一题时滚回题目顶部，保持当前题内更新不改变滚动位置', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const render = (number: number, remaining: number) => root.render(
      <ReviewPracticePageShell currentCardNumber={number} isReturning={false}
        onReturnToOverview={() => undefined} planTitle="复习计划" practiceModeLabel="正式复习"
        remainingMinutes={remaining} totalCardCount={5}><div>题目</div></ReviewPracticePageShell>
    );
    act(() => render(1, 20));
    const content = container.querySelector<HTMLElement>('[data-review-practice-content]')!;
    content.scrollTop = 300;
    act(() => render(1, 19));
    expect(content.scrollTop).toBe(300);
    act(() => render(2, 19));
    expect(content.scrollTop).toBe(0);
  });

  it('只展示返回总览、计划名和稳定队列进度', () => {
    const { container, onReturnToOverview } = renderShell();

    expect(container.textContent).toContain('某B后端 · 系统设计强化');
    expect(container.textContent).toContain('3 / 5');
    expect(container.textContent).toContain('预计剩余 12 分钟');
    expect(container.querySelector('[data-review-workspace-sidebar]')).toBeNull();
    expect(container.querySelector('[data-return-to-interview]')).toBeNull();
    expect(container.textContent).not.toContain('暂停复习');
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-return-to-review-overview]')
        ?.click();
    });
    expect(onReturnToOverview).toHaveBeenCalledOnce();
  });

  it('根页面提供拖拽安全区且所有实际内容保持可交互', () => {
    const { container } = renderShell();

    expect(
      container.querySelector('[data-review-practice-page]')?.className
    ).toContain('app-drag');
    expect(
      container.querySelector('[data-review-practice-titlebar]')?.className
    ).toContain('pl-[78px]');
    expect(
      container.querySelector('[data-review-practice-content]')?.className
    ).toContain('app-no-drag');
  });

  it('内容容器填满可用高度并让短练习区自然居中', () => {
    const { container } = renderShell();
    const content = container.querySelector('[data-review-practice-content]');
    const stage = container.querySelector('[data-review-practice-stage]');

    expect(content?.firstElementChild?.className).toContain('min-h-full');
    expect(content?.firstElementChild?.className).toContain('flex-col');
    expect(stage?.className).toContain('my-auto');
  });

  it('桌面专注页为单题内容提供更充足但受限的阅读宽度', () => {
    const { container } = renderShell();
    const contentFrame = container.querySelector(
      '[data-review-practice-content] > div'
    );

    expect(contentFrame?.className).toContain('max-w-7xl');
  });

  it('标题栏题号带复习进度锚点，供镜头聚焦与帧驱动跳动', () => {
    const { container } = renderShell();
    const counter = container.querySelector('[data-review-progress-counter]');
    expect(counter).toBeTruthy();
    expect(counter?.textContent).toContain('3 / 5');
  });

  it('Windows 自绘标题栏下使用剩余视口并移除 macOS 标题栏缩进', () => {
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { runtime: { platform: 'win32' } },
    });
    const { container } = renderShell();
    const page = container.querySelector('[data-review-practice-page]');
    const header = container.querySelector('[data-review-practice-titlebar]');

    expect(page?.className).toContain('h-full');
    expect(page?.className).toContain('w-full');
    expect(header?.className).toContain('pl-3');
    expect(header?.className).not.toContain('pl-[78px]');
  });
});
