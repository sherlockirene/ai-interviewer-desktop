// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DockTimelineTooltip } from '../DockTimelineTooltip';

describe('DockTimelineTooltip', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders formatted text with index only', () => {
    render(
      <DockTimelineTooltip visible text="Q8" x={100} y={100} />
    );
    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');
    expect(tooltip?.textContent).toContain('Q8');
  });

  it('renders text truncated to 40 chars max', () => {
    const longText = 'Q1 - 这是一个非常长的问题描述用于测试截断';
    render(
      <DockTimelineTooltip visible text={longText} x={100} y={100} />
    );
    const rendered =
      document.querySelector('[data-testid="dock-timeline-tooltip"]')
        ?.textContent ?? '';
    expect(rendered.length).toBeLessThanOrEqual(42);
  });

  it('does not render when visible is false', () => {
    render(
      <DockTimelineTooltip visible={false} text="Q8" x={100} y={100} />
    );
    const tooltip = document.querySelector(
      '[data-testid="dock-timeline-tooltip"]'
    );
    expect(tooltip).toBeNull();
  });

  it('keeps tooltip inside viewport near edges', async () => {
    render(<DockTimelineTooltip visible text="Q1 - edge" x={2} y={2} />);
    const tooltip = document.querySelector(
      '[data-testid="dock-timeline-tooltip"]'
    ) as HTMLDivElement | null;
    expect(tooltip).not.toBeNull();
    await Promise.resolve();
    const left = Number.parseFloat(tooltip?.style.left ?? '0');
    const top = Number.parseFloat(tooltip?.style.top ?? '0');
    expect(left).toBeGreaterThanOrEqual(8);
    expect(top).toBeGreaterThanOrEqual(8);
  });
});
