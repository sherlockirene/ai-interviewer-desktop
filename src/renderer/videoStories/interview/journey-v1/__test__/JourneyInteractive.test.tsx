// JourneyInteractive 边界测试：顶部阶段条可见，点击阶段按钮真实切换状态
// （回归“点什么都没反应”），证实接入 usePrototypeJourney 状态机。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { JourneyInteractive } from '../JourneyInteractive';
import { JOURNEY_PHASES } from '../state';

const roots: ReturnType<typeof createRoot>[] = [];

const renderInteractive = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(<JourneyInteractive />);
  });
  return container;
};

const phaseBar = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('nav[aria-label="原型阶段"]');

const buttonByLabel = (container: HTMLElement, label: string) =>
  Array.from(phaseBar(container)?.querySelectorAll('button') ?? []).find(
    node => node.textContent?.trim() === label
  );

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('JourneyInteractive', () => {
  it('渲染顶部阶段跳转条，覆盖全部批准阶段', () => {
    const container = renderInteractive();
    const nav = phaseBar(container);
    expect(nav).not.toBeNull();
    expect(nav?.querySelectorAll('button')).toHaveLength(JOURNEY_PHASES.length);
  });

  it('点击阶段按钮后切换到对应阶段（不再“点什么都没反应”）', () => {
    const container = renderInteractive();
    const home = buttonByLabel(container, '首页');
    const sessionReview = buttonByLabel(container, '整轮复盘');
    expect(home?.className).toContain('text-sky-100');
    expect(sessionReview?.className).not.toContain('text-sky-100');

    act(() => {
      sessionReview?.click();
    });

    expect(
      buttonByLabel(container, '整轮复盘')?.className
    ).toContain('text-sky-100');
    expect(buttonByLabel(container, '首页')?.className).not.toContain(
      'text-sky-100'
    );
  });
});
