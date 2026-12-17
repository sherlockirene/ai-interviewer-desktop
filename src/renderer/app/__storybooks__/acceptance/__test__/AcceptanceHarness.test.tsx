// 中文：隔离页面体积，验证真实验收宿主的失败出口和卸载竞争。
// @vitest-environment jsdom
import { Component, type ReactNode } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from 'renderer/dev/storybook/fullApplicationAcceptanceRuntime';
import { AcceptanceHarness } from '../AcceptanceHarness';

vi.mock('../../../AppRoot', () => ({ AppRoot: () => null }));
vi.mock('../../../routes', async () => {
  const { Route } = await import('react-router-dom');
  const { createElement } = await import('react');
  return { AppRouteTree: createElement(Route, {path:'/', element:null}) };
});

/** 中文：模拟 Storybook 外层错误边界，记录宿主重新抛出的初始化失败。 */
class CaptureError extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() { return this.state.error ? this.state.error.message : this.props.children; }
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('验收宿主生命周期', () => {
  it('英文故事把英文语言传入隔离运行时', async () => {
    const install = vi
      .spyOn(runtime, 'installFullApplicationAcceptanceRuntime')
      .mockResolvedValueOnce(() => undefined);
    render(
      <AcceptanceHarness mode="dark" scenario="normal" language="en" />
    );
    await waitFor(() =>
      expect(install).toHaveBeenCalledWith(
        window,
        expect.objectContaining({
          initialSettings: expect.objectContaining({ language: 'en' }),
        })
      )
    );
  });
  it('英文验收宿主安装单一英文会话夹具', async () => {
    render(
      <AcceptanceHarness mode="dark" scenario="normal" language="en" />
    );
    await waitFor(async () => {
      const bridge = (window as Window & { App?: Window['App'] }).App;
      const sessions = await bridge?.interviewReplay.listSessions({
        limit: 10,
        order: 'desc',
      });
      expect(sessions).toHaveLength(1);
      expect(sessions?.[0]?.title).toBe(
        '[Full Demo] Platform B · Backend Engineer'
      );
    });
  });
  it('安装失败交给外层错误边界而不是静默空白', async () => {
    vi.spyOn(runtime, 'installFullApplicationAcceptanceRuntime').mockRejectedValueOnce(new Error('验收环境初始化失败'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(<CaptureError><AcceptanceHarness mode="dark" scenario="normal" /></CaptureError>);
    await waitFor(() => expect(view.container.textContent).toContain('验收环境初始化失败'));
  });
  it('卸载后迟到的安装结果只清理，不重新挂载应用', async () => {
    let release!: (cleanup: () => void) => void;
    const pending = new Promise<() => void>(resolve => { release = resolve; });
    vi.spyOn(runtime, 'installFullApplicationAcceptanceRuntime').mockReturnValueOnce(pending);
    const dispose = vi.fn();
    const view = render(<AcceptanceHarness mode="dark" scenario="normal" />);
    view.unmount();
    release(dispose);
    await waitFor(() => expect(dispose).toHaveBeenCalledOnce());
    expect(view.container.childElementCount).toBe(0);
  });
});
