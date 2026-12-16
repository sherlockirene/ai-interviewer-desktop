// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

// calcScale 需要从模块中导出用于单独测试
import { calcScale } from '../useResolutionScale';

describe('calcScale', () => {
  const originalScreen = { ...window.screen };
  const originalDPR = window.devicePixelRatio;

  afterEach(() => {
    Object.defineProperty(window, 'screen', {
      value: originalScreen,
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', {
      value: originalDPR,
      configurable: true,
    });
  });

  it('returns 1.5 for 4K at 100% DPI', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 2160 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(calcScale()).toBeCloseTo(1.5);
  });

  it('returns 1.0 for 1440p', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 1440 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(calcScale()).toBeCloseTo(1.0);
  });

  it('keeps 1080p at the minimum 1.0 scale', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 1080 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    expect(calcScale()).toBeCloseTo(1.0);
  });

  it('ignores DPR because macOS already reports scaled CSS screen height', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 1080 },
      configurable: true,
    });
    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
    expect(calcScale()).toBeCloseTo(1.0);
  });

  it('returns 1 when screen.height is 0 (jsdom fallback)', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: 0 },
      configurable: true,
    });
    expect(calcScale()).toBe(1);
  });

  it('returns 1 when screen.height is negative', () => {
    Object.defineProperty(window, 'screen', {
      value: { ...originalScreen, height: -1 },
      configurable: true,
    });
    expect(calcScale()).toBe(1);
  });
});
