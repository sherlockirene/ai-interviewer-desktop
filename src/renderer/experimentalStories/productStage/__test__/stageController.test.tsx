// @vitest-environment jsdom
// 中文：验证真实消息与计时器下的接管、失败重试和页面中断。
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProductStageController } from '../useProductStageController';
import { estimateGuideReadingMs, stageNarration } from '../guideNarration';
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.replaceChildren(); });
function setup(autoPlay = true, failure = false) {
  const hook = renderHook(() => useProductStageController({ autoPlay, failure }));
  const iframe = document.createElement('iframe'); document.body.append(iframe);
  vi.spyOn(iframe.contentWindow!, 'postMessage').mockImplementation(() => undefined);
  hook.result.current.frame.current = iframe;
  const message = (type: string, extra = {}) => act(() => {
    window.dispatchEvent(new MessageEvent('message', { origin: location.origin, source: iframe.contentWindow, data: { version: 1, type, runId: type === 'ready' ? 0 : 1, ...extra } }));
  });
  return { ...hook, message };
}
describe('stage lifecycle', () => {
  it('cancels a queued exploration when Escape arrives before the application is ready', () => {
    const { result, message } = setup();
    act(() => result.current.explore());
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'})));
    message('ready');
    expect(result.current.status).toBe('exploring');
    expect(result.current.frame.current?.contentWindow?.postMessage).not.toHaveBeenCalledWith(expect.objectContaining({type:'navigate'}), expect.anything());
  });
  it('starts a requested exploration only after the frame reports ready', () => {
    const { result, message } = setup();
    act(() => result.current.explore());
    expect(result.current.status).toBe('loading');
    message('ready');
    expect(result.current.status).toBe('intro');
  });
  it('keeps the enlarged stage open when application input interrupts the guide', () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.intro());
    act(() => result.current.setExpanded(true));
    message('takeover');
    expect(result.current.expanded).toBe(true);
    expect(result.current.status).toBe('exploring');
  });
  it('pauses guide playback without leaving the current scene and clears pause on takeover', () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.intro());
    act(() => result.current.toggleGuidePause());
    expect(result.current.status).toBe('intro');
    expect(result.current.guidePaused).toBe(true);
    act(() => result.current.toggleGuidePause());
    expect(result.current.guidePaused).toBe(false);
    act(() => result.current.toggleGuidePause());
    act(() => result.current.takeover());
    expect(result.current.guidePaused).toBe(false);
    expect(result.current.status).toBe('exploring');
  });
  it('clears transition copy when the scene is ready and times the narration itself', () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.intro());
    expect(result.current.guideCueReady).toBe(false);
    message('guide-progress', {
      step: 'overview',
      caption: '正在打开示例面试…',
    });
    expect(result.current.guideCaption).toBe('正在打开示例面试…');
    message('target-ready', { step: 'overview', rect: {x:300,y:180,width:420,height:260} });
    expect(result.current.guideCueReady).toBe(true);
    expect(result.current.guideCaption).toBe('');
    expect(result.current.guideDurationMs).toBe(
      estimateGuideReadingMs(
        stageNarration.overview.title,
        stageNarration.overview.body
      )
    );
  });
  it('returns home after the three scenes, clears focus, and hands the page to the user', async () => {
    const { result, message } = setup();
    message('ready');
    act(() => result.current.intro());
    for (const step of ['overview', 'evidence', 'practice'] as const) {
      message('target-ready', {
        step,
        rect: { x: 300, y: 180, width: 420, height: 260 },
      });
      await act(() => vi.advanceTimersByTimeAsync(13000));
    }
    expect(result.current.status).toBe('intro');
    expect(result.current.frame.current?.contentWindow?.postMessage).toHaveBeenCalledWith(
      { version: 1, type: 'finish', runId: 1 },
      location.origin
    );
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        origin: location.origin,
        source: result.current.frame.current?.contentWindow,
        data: { version: 1, type: 'finished', runId: 1 },
      }));
      await Promise.resolve();
    });
    expect(result.current.status).toBe('complete');
    expect(result.current.guideRect).toBeNull();
    expect(result.current.camera).toEqual({ scale: 1, x: 0, y: 0 });
    act(() => window.dispatchEvent(new PointerEvent('pointerdown')));
    expect(result.current.status).toBe('exploring');
  });
  it('does not interrupt playback when the narration card receives input', () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.intro());
    const card = document.createElement('section');
    card.setAttribute('data-stage-guide-card', 'true');
    const button = document.createElement('button');
    card.append(button);
    document.body.append(card);
    act(() => button.dispatchEvent(new Event('pointerdown', { bubbles: true })));
    expect(result.current.status).toBe('intro');
    card.remove();
  });
  it('exits the enlarged stage when Escape comes from the owned application frame', () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.intro());
    act(() => result.current.setExpanded(true));
    message('exit');
    expect(result.current.expanded).toBe(false);
    expect(result.current.status).toBe('exploring');
  });
  it('keeps the full landing screen idle until exploration is requested', async () => {
    const { result, message } = setup();
    message('ready');
    await act(() => vi.advanceTimersByTimeAsync(15000));
    expect(result.current.status).toBe('ready');
    expect(result.current.camera).toEqual({ scale: 1, x: 0, y: 0 });
    expect(result.current.frame.current?.contentWindow?.postMessage).not.toHaveBeenCalledWith(expect.objectContaining({type: 'navigate'}), expect.anything());
  });
  it('keeps the full application visible when a chapter target arrives', async () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.choose('evidence'));
    message('target-ready', { step: 'evidence', rect: {x:300,y:200,width:400,height:200} });
    await act(async () => {});
    expect(result.current.camera).toEqual({scale:1,x:0,y:0});
    expect(result.current.focused).toBe(false);
  });
  it('makes the direct takeover path visibly enter exploration on narrow screens', () => {
    vi.stubGlobal('innerWidth', 600);
    const { result, message } = setup();
    message('ready');
    act(() => result.current.explore());
    expect(result.current.status).toBe('exploring');
    expect(result.current.hasExplored).toBe(true);
  });
  it('does not restart an intro after an early user takeover', () => {
    const { result, message } = setup();
    act(() => result.current.takeover()); message('ready');
    expect(result.current.status).toBe('exploring');
  });
  it('ignores a late camera result after user takeover', () => {
    const { result, message } = setup(); message('ready');
    act(() => result.current.intro());
    expect(result.current.status).toBe('intro');
    act(() => result.current.takeover());
    message('target-ready', { step: 'overview', rect: { x: 200, y: 100, width: 400, height: 300 } });
    expect(result.current.camera).toEqual({ scale: 1, x: 0, y: 0 });
    expect(result.current.status).toBe('exploring');
  });
  it('keeps a retry alive when the initial scene simulates failure', async () => {
    const { result } = setup(true, true);
    expect(result.current.status).toBe('error');
    act(() => result.current.retry());
    await act(() => vi.advanceTimersByTimeAsync(15001));
    expect(result.current.status).toBe('error');
  });
  it('aborts automatic navigation on wheel and clears pending timers', async () => {
    const { result, message, unmount } = setup(); message('ready');
    act(() => result.current.intro());
    act(() => window.dispatchEvent(new WheelEvent('wheel')));
    await act(() => vi.advanceTimersByTimeAsync(20000));
    expect(result.current.status).toBe('exploring');
    unmount();
    vi.runAllTicks();
    expect(vi.getTimerCount()).toBe(0);
  });
});
