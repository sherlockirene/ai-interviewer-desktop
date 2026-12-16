// @vitest-environment jsdom
// 导航只重置主内容滚动，加载中冻结旧内容，不影响侧栏或输入区。
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { MainScreenShell } from '../MainScreenShell';

let root: ReturnType<typeof createRoot> | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

it('会话切换立即置顶，同会话内容变化不打断滚动', () => {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const draw = (key: string) =>
    root!.render(
      <MainScreenShell
        navigationKey={key}
        isReplayListCollapsed={false}
        sidebar={null}
        content={<p>{key}</p>}
        pendingQuestion={null}
        statusBar={null}
        dialogs={null}
        quickControls={null}
        notifications={null}
      />
    );
  act(() => draw('a'));
  const scroll = host.querySelector<HTMLElement>(
    '[data-testid="main-shell-content-scroll"]'
  )!;
  const scrollTo = vi.fn();
  scroll.scrollTo = scrollTo;
  scroll.scrollTop = 1200;
  act(() => draw('b'));
  expect(scrollTo).toHaveBeenCalledWith({
    top: 0,
    left: 0,
    behavior: 'instant',
  });
  scrollTo.mockClear();
  scroll.scrollTop = 500;
  act(() => draw('b'));
  expect(scrollTo).not.toHaveBeenCalled();
  expect(scroll.scrollTop).toBe(500);
});

it('切换 loading 中保留旧内容节点，不渲染中间报告，ready 后更新', () => {
  const rendered = vi.fn();
  const Content = ({ title }: { title: string }) => {
    rendered(title);
    useEffect(() => {}, []);
    return <button>{title}</button>;
  };
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const draw = (key: string, loading: boolean, title: string) =>
    root!.render(
      <MainScreenShell
        navigationKey={key}
        contentLoading={loading}
        isReplayListCollapsed={false}
        sidebar={null}
        content={<Content title={title} />}
        pendingQuestion={null}
        statusBar={null}
        dialogs={null}
        quickControls={null}
        notifications={null}
      />
    );
  act(() => draw('a', false, 'ready-a'));
  rendered.mockClear();
  act(() => draw('b', true, 'intermediate'));
  expect(rendered).not.toHaveBeenCalled();
  expect(host.textContent).toContain('ready-a');
  expect(
    host.querySelector('[data-replay-content-viewport]')?.hasAttribute('inert')
  ).toBe(true);
  act(() => draw('b', false, 'ready-b'));
  expect(host.textContent).toContain('ready-b');
});
