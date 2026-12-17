// @vitest-environment jsdom
// 中文：首屏只能展示未选会话的正式工作台；探索指令到达后才能选择会话。
import { act, cleanup, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProductStageApplication } from '../ProductStageApplication';
const mocks = vi.hoisted(() => ({ select: vi.fn(), navigate: vi.fn(async (_path: string) => undefined), dismiss: vi.fn(), dispose: vi.fn(), install: vi.fn(async (..._args: unknown[]) => () => undefined) }));
vi.mock('../simulation/installMarketingSimulation', () => ({ installMarketingSimulation: async () => () => undefined }));
vi.mock('../ProductStageAppRoot', () => ({ ProductStageAppRoot: ({children}: {children: ReactNode}) => children }));
vi.mock('../ProductStageRoutes', () => ({ ProductStageRouteTree: null }));
vi.mock('renderer/dev/storybook/fullApplicationAcceptanceRuntime', () => ({ installFullApplicationAcceptanceRuntime: mocks.install }));
vi.mock('react-router-dom', () => ({
  createRoutesFromElements: () => [],
  createMemoryRouter: () => ({navigate:mocks.navigate, dispose:mocks.dispose}),
  RouterProvider: () => <div data-product-tour="session-list"><div data-product-tour="empty-interview">开启一次高质量面试。</div><div data-product-tour="quick-controls" data-collapsed="false"><button type="button" data-product-tour="quick-controls-toggle" onClick={event => { event.currentTarget.parentElement!.dataset.collapsed = 'true'; }}>折叠快捷控制</button></div><div data-product-tour="session-row" data-session-id="demo-platform-b-backend-001"><button type="button" onClick={mocks.select}>示例面试记录</button></div><button type="button" data-product-tour="review-plan-entry" onClick={() => { mocks.navigate('/review'); document.querySelector('[data-review-plan-return-placeholder]')?.setAttribute('data-product-tour', 'return-to-interview'); }}>进入复习计划</button><section data-product-tour="single-card-review" /><section data-product-tour="session-review"><div data-session-kpi-grid /><section data-session-study-plan /></section><div data-review-workspace-main><div data-review-action-reminder><button type="button" data-product-tour="dismiss-review-reminder" onClick={mocks.dismiss}>稍后处理</button></div><section data-product-tour="today-schedule" /><button type="button" data-review-plan-return-placeholder onClick={event => { event.currentTarget.removeAttribute('data-product-tour'); mocks.navigate('/'); }}>返回面试</button></div></div>,
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });
it('在隔离演示数据中预设许可状态，直接显示完整软件页面', async () => {
  render(<ProductStageApplication />);
  await waitFor(() => expect(mocks.install).toHaveBeenCalledOnce());
  expect(mocks.install.mock.calls[0][1]).toMatchObject({ initialSettings: { acceptedEulaVersion: '1.1' } });
});
it('允许完整页面预览使用浅色主题', async () => {
  render(<ProductStageApplication themeMode="light" />);
  await waitFor(() => expect(mocks.install).toHaveBeenCalledOnce());
  expect(mocks.install.mock.calls[0][1]).toMatchObject({ initialSettings: { themePreferences: { mode: 'light' } } });
});
it('posts ready from the real landing screen without selecting or navigating a session', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({x:0,y:0,width:1600,height:1000,top:0,left:0,bottom:1000,right:1600,toJSON:()=>({})});
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  expect(mocks.select).not.toHaveBeenCalled();
  expect(mocks.navigate).not.toHaveBeenCalled();
  await act(async () => {});
});
it('reports Escape as an exit action so app takeover does not collapse fullscreen', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({x:0,y:0,width:1600,height:1000,top:0,left:0,bottom:1000,right:1600,toJSON:()=>({})});
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'})));
  expect(post).toHaveBeenCalledWith({version:1,type:'exit',runId:0}, location.origin);
});
it('shows a guide pointer while the sample interview is being selected', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({x:0,y:0,width:1600,height:1000,top:0,left:0,bottom:1000,right:1600,toJSON:()=>({})});
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const { container } = render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  expect(mocks.select).not.toHaveBeenCalled();
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'navigate',runId:1,step:'overview'}})));
  await waitFor(() => expect(container.querySelector('[data-marketing-guide-cursor]')).toBeTruthy());
  await waitFor(() => expect(mocks.select).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'target-ready',runId:1,step:'overview'}),location.origin), { timeout: 5000 });
  await waitFor(() => expect(container.querySelector('[data-testid="marketing-guide-spotlight"]')).toBeTruthy());
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'navigate',runId:2,step:'evidence'}})));
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'target-ready',runId:2,step:'evidence'}),location.origin), { timeout: 5000 });
  expect(mocks.select).toHaveBeenCalledTimes(1);
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'takeover',runId:2}})));
  await waitFor(() => expect(container.querySelector('[data-testid="marketing-guide-spotlight"]')).toBeNull());
});
it('collapses quick controls and highlights the entire session report for the overview', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('[data-product-tour="session-review"]')) return {x:240,y:110,width:1340,height:850,top:110,left:240,bottom:960,right:1580,toJSON:()=>({})};
    return {x:0,y:0,width:1600,height:1000,top:0,left:0,bottom:1000,right:1600,toJSON:()=>({})};
  });
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const { container } = render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'navigate',runId:1,step:'overview'}})));
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'target-ready',runId:1,step:'overview',rect:{x:240,y:110,width:1340,height:850}}), location.origin), { timeout: 5000 });
  expect(container.querySelector('[data-product-tour="quick-controls"]')?.getAttribute('data-collapsed')).toBe('true');
  expect(container.querySelector('[data-product-tour="session-review"]')?.getAttribute('data-marketing-guide-target')).toBe('true');
  expect(container.querySelector('[data-session-kpi-grid]')?.hasAttribute('data-marketing-guide-target')).toBe(false);
});
it('returns to the main interview screen and clears the highlight when the tour finishes', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({x:120,y:100,width:1280,height:820,top:100,left:120,bottom:920,right:1400,toJSON:()=>({})});
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const { container } = render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'navigate',runId:1,step:'practice'}})));
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'target-ready',runId:1,step:'practice'}), location.origin), { timeout: 5000 });
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'finish',runId:1}})));
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'finished',runId:1}, location.origin), { timeout: 5000 });
  expect(mocks.navigate).toHaveBeenCalledWith('/');
  expect(container.querySelector('[data-product-tour="session-review"]')?.hasAttribute('data-marketing-guide-target')).toBe(false);
  expect(container.querySelector('[data-testid="marketing-guide-spotlight"]')).toBeNull();
}, 15000);
it('highlights the single-answer diagnosis without pretending the report card is a button', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('[data-product-tour="single-card-review"]')) return {x:440,y:220,width:900,height:620,top:220,left:440,bottom:840,right:1340,toJSON:()=>({})};
    return {x:0,y:0,width:1600,height:1000,top:0,left:0,bottom:1000,right:1600,toJSON:()=>({})};
  });
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const { container } = render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  const diagnosis = container.querySelector<HTMLElement>('[data-product-tour="single-card-review"]')!;
  const clickDiagnosis = vi.spyOn(diagnosis, 'click');
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'navigate',runId:1,step:'evidence'}})));
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'target-ready',runId:1,step:'evidence',rect:{x:440,y:220,width:900,height:620}}), location.origin), { timeout: 5000 });
  expect(diagnosis.getAttribute('data-marketing-guide-target')).toBe('true');
  expect(clickDiagnosis).not.toHaveBeenCalled();
});
it('clicks the review-plan entry before guiding to today’s schedule', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({x:0,y:0,width:1600,height:1000,top:0,left:0,bottom:1000,right:1600,toJSON:()=>({})});
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const { container } = render(<ProductStageApplication />);
  await waitFor(() => expect(post).toHaveBeenCalledWith({version:1,type:'ready',runId:0}, location.origin));
  const schedule = container.querySelector<HTMLElement>('[data-product-tour="today-schedule"]')!;
  const scheduleClick = vi.spyOn(schedule, 'click');
  act(() => window.dispatchEvent(new MessageEvent('message', {origin:location.origin,source:window.parent,data:{version:1,type:'navigate',runId:1,step:'practice'}})));
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'target-ready',runId:1,step:'practice'}),location.origin), { timeout: 5000 });
  expect(mocks.navigate).toHaveBeenCalledWith('/review');
  expect(mocks.select).toHaveBeenCalledTimes(1);
  expect(mocks.navigate.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.select.mock.invocationCallOrder[0]);
  expect(mocks.dismiss).toHaveBeenCalledOnce();
  expect(mocks.dismiss.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.navigate.mock.invocationCallOrder[0]);
  expect(scheduleClick).not.toHaveBeenCalled();
});
