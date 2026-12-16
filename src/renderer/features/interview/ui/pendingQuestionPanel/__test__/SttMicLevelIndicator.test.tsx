// @vitest-environment jsdom
// SttMicLevelIndicator 合同：小麦克风 + 电平条，条高随 0–1 电平变化；
// 无障碍标签暴露"正在聆听"语义。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { SttMicLevelIndicator } from '../SttMicLevelIndicator';

const roots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
});

const renderIndicator = (level: number, label = '正在聆听') => {
  const container = document.createElement('div');
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(<SttMicLevelIndicator level={level} label={label} />);
  });
  return container;
};

const barHeights = (container: HTMLElement): number[] =>
  Array.from(
    container.querySelectorAll<HTMLElement>('[data-stt-level-bar]')
  ).map(bar => Number.parseFloat(bar.style.height));

describe('SttMicLevelIndicator', () => {
  it('renders mic glyph with level bars and exposes the label', () => {
    const container = renderIndicator(0.5, '正在聆听');
    const indicator = container.querySelector<HTMLElement>(
      '[data-testid="stt-mic-level-indicator"]'
    );
    expect(indicator).not.toBeNull();
    expect(indicator?.getAttribute('aria-label')).toBe('正在聆听');
    expect(
      container.querySelectorAll('[data-stt-level-bar]').length
    ).toBeGreaterThanOrEqual(3);
  });

  it('grows bar heights as the audio level rises', () => {
    const quiet = barHeights(renderIndicator(0));
    const loud = barHeights(renderIndicator(1));
    expect(quiet.length).toBe(loud.length);
    for (const [index, quietHeight] of quiet.entries()) {
      expect(loud[index]).toBeGreaterThan(quietHeight);
    }
  });

  it('clamps out-of-range levels into the 0-1 window', () => {
    const over = renderIndicator(1.8);
    const under = renderIndicator(-0.5);
    expect(
      over
        .querySelector('[data-testid="stt-mic-level-indicator"]')
        ?.getAttribute('data-stt-level')
    ).toBe('1.00');
    expect(
      under
        .querySelector('[data-testid="stt-mic-level-indicator"]')
        ?.getAttribute('data-stt-level')
    ).toBe('0.00');
  });
});
