// @vitest-environment jsdom
// 中文：整页设置不能卸载来源页；返回必须保留会话视图、输入和滚动位置。
import { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Link,
  MemoryRouter,
  RouterProvider,
  Routes,
  createMemoryRouter,
  createRoutesFromElements,
} from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPageHeader } from 'renderer/features/settings/ui/SettingsPage/sections/common/ui/SettingsPageHeader';

const cleanup = vi.fn();
function SourcePage() {
  const [count, setCount] = useState(0);
  useEffect(() => cleanup, []);
  return (
    <div data-testid="source">
      <button type="button" onClick={() => setCount(count + 1)}>
        {count}
      </button>
      <div data-testid="scroll" style={{ overflow: 'auto', height: 100 }} />
      <Link to="/settings">设置</Link>
    </div>
  );
}
vi.mock('lib/electron-router-dom', () => ({
  Router: ({ main }: { main: React.ReactNode }) => (
    <RouterProvider
      router={createMemoryRouter(createRoutesFromElements(main))}
    />
  ),
}));
vi.mock('renderer/pages/MainPage.container', () => ({
  MainPageContainer: () => <SourcePage />,
}));
vi.mock('renderer/pages/SettingsPage.container', () => ({
  SettingsPageContainer: () => (
    <SettingsPageHeader title="设置" description="" />
  ),
}));
vi.mock('renderer/pages/ReviewPlanWorkspace.container', () => ({
  ReviewPlanWorkspaceContainer: () => <SourcePage />,
}));
vi.mock('renderer/pages/ReviewPracticePage.container', () => ({
  ReviewPracticePageContainer: () => null,
}));
vi.mock('renderer/pages/AboutPage.container', () => ({
  AboutPageContainer: () => null,
}));
vi.mock('renderer/dev/smoke/pages/DevOnlyTestPage', () => ({
  DevOnlyTestPage: () => null,
}));
import { AppRouteTree, AppRoutes } from '../routes';

let root: ReturnType<typeof createRoot>;
// 中文：Node Request 不接受 jsdom 的 AbortSignal；此无 loader 测试仅适配构造器环境。
const NativeRequest = globalThis.Request;
beforeEach(() => {
  vi.stubGlobal(
    'Request',
    class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, { ...init, signal: undefined });
      }
    }
  );
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
describe('settings page navigation', () => {
  it('preserves the source DOM and returns without remounting running work', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<AppRoutes />));
    const source = host.querySelector('[data-testid="source"]');
    const scroll = host.querySelector('[data-testid="scroll"]') as HTMLElement;
    scroll.scrollTop = 75;
    await act(async () => host.querySelector('button')?.click());
    await act(async () => host.querySelector('a')?.click());
    expect(cleanup).not.toHaveBeenCalled();
    expect(source?.closest('[hidden]')).not.toBeNull();
    const back = host.querySelector(
      '[data-testid="settings-back"]'
    ) as HTMLButtonElement;
    expect(back).not.toBeNull();
    expect(back.closest('header')?.classList.contains('app-drag')).toBe(true);
    expect(back.classList.contains('app-no-drag')).toBe(true);
    await act(async () => back.click());
    expect(host.querySelector('[data-testid="source"]')).toBe(source);
    expect(source?.closest('[hidden]')).toBeNull();
    expect(scroll.scrollTop).toBe(75);
    expect(host.querySelector('button')?.textContent).toBe('1');
    expect(cleanup).not.toHaveBeenCalled();
  });

  it('在内存路由中复用正式应用路由树供完整 Story 使用', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () =>
      root.render(
        <RouterProvider
          router={createMemoryRouter(
            createRoutesFromElements(AppRouteTree),
            { initialEntries: ['/'] }
          )}
        />
      )
    );

    expect(host.querySelector('[data-testid="source"]')).not.toBeNull();
    await act(async () => host.querySelector('a')?.click());
    expect(host.querySelector('[data-testid="settings-back"]')).not.toBeNull();
  });

});
