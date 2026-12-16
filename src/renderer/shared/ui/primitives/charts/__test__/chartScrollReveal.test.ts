// 正式卡片自身参与显现时，滚动进度仍按各自未变换的布局位置计算。
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachChartScrollReveal } from '../chartScrollReveal';

const timelineDescriptor = Object.getOwnPropertyDescriptor(
  window,
  'ScrollTimeline'
);

describe('attachChartScrollReveal layout targets', () => {
  afterEach(() => {
    document.body.replaceChildren();
    if (timelineDescriptor)
      Object.defineProperty(window, 'ScrollTimeline', timelineDescriptor);
    else Reflect.deleteProperty(window, 'ScrollTimeline');
  });

  it('为同一网格中的卡片使用独立位置，并抵消显现位移', () => {
    Object.defineProperty(window, 'ScrollTimeline', {
      configurable: true,
      value: class {
        constructor(_options: { source: Element; axis: 'block' }) {}
      },
    });

    const scrollRoot = document.createElement('main');
    scrollRoot.dataset.chartViewportRoot = '';
    Object.defineProperties(scrollRoot, {
      clientHeight: { configurable: true, value: 600 },
      offsetHeight: { configurable: true, value: 600 },
      scrollHeight: { configurable: true, value: 1800 },
      scrollTop: { configurable: true, value: 0, writable: true },
    });
    vi.spyOn(scrollRoot, 'getBoundingClientRect').mockReturnValue({
      bottom: 600,
      height: 600,
      left: 0,
      right: 900,
      toJSON: () => ({}),
      top: 100,
      width: 900,
      x: 0,
      y: 100,
    });
    const grid = document.createElement('div');
    const firstCard = document.createElement('section');
    const secondCard = document.createElement('section');
    firstCard.style.transform = 'matrix(1, 0, 0, 1, 0, 14)';
    secondCard.style.transform = 'matrix(1, 0, 0, 1, 0, 14)';
    vi.spyOn(firstCard, 'getBoundingClientRect').mockReturnValue({
      bottom: 814,
      height: 200,
      left: 0,
      right: 400,
      toJSON: () => ({}),
      top: 614,
      width: 400,
      x: 0,
      y: 614,
    });
    vi.spyOn(secondCard, 'getBoundingClientRect').mockReturnValue({
      bottom: 1214,
      height: 200,
      left: 400,
      right: 800,
      toJSON: () => ({}),
      top: 1014,
      width: 400,
      x: 400,
      y: 1014,
    });
    const createAnimation = () =>
      Object.assign(
        {
          cancel: vi.fn(),
          currentTime: 0,
          pause: vi.fn(),
        },
        { rangeEnd: '', rangeStart: '' }
      );
    const firstAnimation = createAnimation();
    const secondAnimation = createAnimation();
    Object.defineProperty(firstCard, 'animate', {
      configurable: true,
      value: vi.fn(() => firstAnimation as unknown as Animation),
    });
    Object.defineProperty(secondCard, 'animate', {
      configurable: true,
      value: vi.fn(() => secondAnimation as unknown as Animation),
    });
    grid.append(firstCard, secondCard);
    scrollRoot.append(grid);
    document.body.append(scrollRoot);

    const firstBinding = attachChartScrollReveal(firstCard, {
      layoutTarget: true,
    });
    const secondBinding = attachChartScrollReveal(secondCard, {
      layoutTarget: true,
    });

    expect(firstAnimation.rangeStart).toBe('-52px');
    expect(secondAnimation.rangeStart).toBe('348px');
    expect(firstAnimation.rangeStart).not.toBe(secondAnimation.rangeStart);

    firstBinding?.dispose();
    secondBinding?.dispose();
  });
});
