// @vitest-environment jsdom
// 中文：防止定位产品内容时 scrollIntoView 穿过 iframe 拉走营销首屏。
import { afterEach, expect, it, vi } from 'vitest';
import { scrollStageTarget } from '../stageScroll';
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});
it('moves through visible frames before reaching the target', async () => {
  const panel = document.createElement('div');
  panel.style.overflowY = 'auto';
  Object.defineProperties(panel, { scrollHeight: { value: 2000 }, clientHeight: { value: 600 } });
  const element = document.createElement('section');
  const ancestorScroll = vi.fn();
  element.scrollIntoView = ancestorScroll;
  panel.getBoundingClientRect = () => ({ top: 20 }) as DOMRect;
  element.getBoundingClientRect = () => ({ top: 900 }) as DOMRect;
  panel.append(element); document.body.append(panel);
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const animation = scrollStageTarget(element, undefined, 1000);
  expect(panel.scrollTop).toBe(0);
  frame?.(0);
  frame?.(500);
  expect(panel.scrollTop).toBeCloseTo(404);
  frame?.(1000);
  await animation;
  expect(panel.scrollTop).toBe(808);
  expect(ancestorScroll).not.toHaveBeenCalled();
});
it('slows long journeys enough to keep the path readable', async () => {
  const panel = document.createElement('div');
  panel.style.overflowY = 'auto';
  Object.defineProperties(panel, {
    scrollHeight: { value: 5000 },
    clientHeight: { value: 600 },
  });
  const element = document.createElement('section');
  panel.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
  element.getBoundingClientRect = () => ({ top: 3200 }) as DOMRect;
  panel.append(element);
  document.body.append(panel);
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const animation = scrollStageTarget(element);
  frame?.(0);
  frame?.(1500);
  expect(panel.scrollTop).toBeGreaterThan(0);
  expect(panel.scrollTop).toBeLessThan(3128);
  frame?.(2800);
  await animation;
  expect(panel.scrollTop).toBe(3128);
});
it('leaves an already visible target alone when there is no scroll container', async () => {
  const element = document.createElement('section');
  element.scrollIntoView = vi.fn(); document.body.append(element);
  await scrollStageTarget(element);
  expect(element.scrollIntoView).not.toHaveBeenCalled();
});
