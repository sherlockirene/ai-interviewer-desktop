// @vitest-environment jsdom
// TDD Tests for TeleprompterPanel component
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { render, act } from '@testing-library/react';

import type { AnswerPayload } from '../../AnswerArea.types';
import { TeleprompterPanel, TELEPROMPTER_PANEL_TEXT } from '../TeleprompterPanel';

describe('TeleprompterPanel', () => {
  const mockAnswer: AnswerPayload = {
    summary: 'Use **caching** to reduce latency.',
    keyPoints: ['Add a `CDN` layer.', 'Cache database queries.'],
    explanation: 'Caching reduces repeated work.',
    reasoning: 'The user asked about performance optimization.',
  };

  it('does not schedule a state update for streamed answer changes', () => {
    const source = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel.tsx'
      ),
      'utf8'
    );

    expect(source).not.toContain('contentVersion');
    expect(source).not.toContain('setContentVersion');
    expect(source).toMatch(
      /autoScroll,\s*scrollSpeed,\s*answerContentKey,\s*repeatScroll/
    );
  });

  it('renders summary content', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain(TELEPROMPTER_PANEL_TEXT.summary);
    expect(html).toContain('Use <strong>caching</strong> to reduce latency.');
  });

  it('exposes the scroll container via data-testid for frame-driven scroll', () => {
    // 宣传片导演层按此锚点驱动面板内滚动（inner scroll cue）。
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('data-testid="teleprompter-scroll"');
  });

  it('uses a content-sized scroll viewport when adaptive sizing is requested', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
        heightMode="adaptive"
      />
    );

    expect(html).toContain('h-auto');
    expect(html).toContain('min-h-[18rem]');
    expect(html).toContain('max-h-[min(44rem,calc(100vh-10rem))]');
    expect(html).toContain('overflow-y-auto');
    expect(html).not.toContain('h-full');
  });

  it('does not schedule a wall-clock scroll when a video Program drives the panel', () => {
    vi.useFakeTimers();
    const requestAnimationFrame = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrame);
    try {
      render(
        <TeleprompterPanel
          answer={mockAnswer}
          width={280}
          fontSize="base"
          lineHeight="comfortable"
          autoScroll={true}
          scrollDriver="program"
        />
      );

      act(() => {
        vi.advanceTimersByTime(1_100);
      });

      expect(requestAnimationFrame).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('renders key points', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain(TELEPROMPTER_PANEL_TEXT.keyPoints);
    expect(html).toContain('Add a');
    expect(html).toContain('CDN');
    expect(html).toContain('Cache database queries.');
  });

  it('renders explanation when provided', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain(TELEPROMPTER_PANEL_TEXT.explanation);
    expect(html).toContain('Caching reduces repeated work.');
  });

  it('does not render reasoning even when provided', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    // Reasoning should not be shown in teleprompter
    expect(html).not.toContain(TELEPROMPTER_PANEL_TEXT.reasoning);
    expect(html).not.toContain('The user asked about performance optimization.');
  });

  it('applies correct width style (200px)', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={200}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('width:200px');
  });

  it('applies correct width style (300px)', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={300}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('width:300px');
  });

  it('applies correct width style (400px)', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={400}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('width:400px');
  });

  it('applies small font size class', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="sm"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('text-sm');
  });

  it('applies base font size class', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('text-base');
  });

  it('applies large font size class', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="lg"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('text-lg');
  });

  it('applies compact line height class', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="compact"
      />
    );

    expect(html).toContain('leading-snug');
  });

  it('applies comfortable line height class', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('leading-relaxed');
  });

  it('applies relaxed line height class', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="relaxed"
      />
    );

    expect(html).toContain('leading-loose');
  });

  it('has vertical scroll capability', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('overflow-y-auto');
  });

  it('centers content horizontally', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('mx-auto');
  });

  it('renders empty state when answer is undefined', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={undefined}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain(TELEPROMPTER_PANEL_TEXT.empty.summary);
    expect(html).toContain(TELEPROMPTER_PANEL_TEXT.empty.keyPoints);
  });

  it('renders without explanation section when not provided', () => {
    const answerWithoutExplanation: AnswerPayload = {
      summary: 'Summary only.',
      keyPoints: ['Point 1'],
    };

    const html = renderToString(
      <TeleprompterPanel
        answer={answerWithoutExplanation}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('Summary only.');
    expect(html).not.toContain(TELEPROMPTER_PANEL_TEXT.explanation);
  });

  it('renders without reasoning section when not provided', () => {
    const answerWithoutReasoning: AnswerPayload = {
      summary: 'Summary only.',
      keyPoints: ['Point 1'],
    };

    const html = renderToString(
      <TeleprompterPanel
        answer={answerWithoutReasoning}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('Summary only.');
    expect(html).not.toContain(TELEPROMPTER_PANEL_TEXT.reasoning);
  });

  it('has transparent background for overlay mode compatibility', () => {
    const html = renderToString(
      <TeleprompterPanel
        answer={mockAnswer}
        width={280}
        fontSize="base"
        lineHeight="comfortable"
      />
    );

    expect(html).toContain('bg-transparent');
  });
});

describe('repeat scroll', () => {
  const defaultAnswer: AnswerPayload = {
    summary: 'Test summary for repeat behavior.',
    keyPoints: ['Point 1', 'Point 2'],
  };

  const defaultProps = {
    answer: defaultAnswer,
    width: 280 as number,
    fontSize: 'base' as const,
    lineHeight: 'comfortable' as const,
  };

  const simulateLongAnswer = (container: HTMLElement) => {
    const scrollContainer = container.querySelector(
      '[data-testid="teleprompter-scroll"]'
    );
    if (!scrollContainer) {
      throw new Error('Teleprompter scroll container was not rendered');
    }
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(scrollContainer, 'clientHeight', {
      configurable: true,
      value: 300,
    });
    (scrollContainer as HTMLElement).scrollTop = 700;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
      return setTimeout(() => cb(performance.now()), 16) as unknown as number;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => {
      clearTimeout(id as unknown as NodeJS.Timeout);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not repeat when repeatScroll is false', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');

    const { container } = render(
      <TeleprompterPanel
        {...defaultProps}
        autoScroll={true}
        repeatScroll={false}
      />,
    );
    simulateLongAnswer(container);

    // Advance past initial 1s delay + one RAF frame to reach bottom
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    // The repeat countdown uses setInterval with 100ms intervals.
    // No such interval should have been created when repeatScroll is false.
    const repeatIntervals = setIntervalSpy.mock.calls.filter(
      ([, delay]) => delay === 100,
    );
    expect(repeatIntervals).toHaveLength(0);
  });

  it('auto-scrolls only when answer content exceeds the viewport', () => {
    const { container } = render(
      <TeleprompterPanel {...defaultProps} autoScroll={true} />
    );
    const scrollContainer = container.querySelector(
      '[data-testid="teleprompter-scroll"]'
    ) as HTMLElement;
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(scrollContainer, 'clientHeight', {
      configurable: true,
      value: 300,
    });

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(scrollContainer.scrollTop).toBeGreaterThan(0);
  });

  it('does not start auto-repeat when answer content fits the viewport', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const { container } = render(
      <TeleprompterPanel
        {...defaultProps}
        autoScroll={true}
        repeatScroll={true}
      />
    );
    const scrollContainer = container.querySelector(
      '[data-testid="teleprompter-scroll"]'
    );
    expect(scrollContainer).not.toBeNull();
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      value: 100,
    });
    Object.defineProperty(scrollContainer, 'clientHeight', {
      configurable: true,
      value: 100,
    });

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    const repeatIntervals = setIntervalSpy.mock.calls.filter(
      ([, delay]) => delay === 100
    );
    expect(repeatIntervals).toHaveLength(0);
  });

  it('cancels countdown on card switch', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    const { container, rerender } = render(
      <TeleprompterPanel
        {...defaultProps}
        autoScroll={true}
        repeatScroll={true}
        repeatDelay={4}
      />,
    );
    simulateLongAnswer(container);

    // Advance past initial delay + RAF → scroll step reaches bottom → starts countdown
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    // Verify the repeat countdown interval was created (100ms interval)
    const repeatCallIndex = setIntervalSpy.mock.calls.findIndex(
      ([, delay]) => delay === 100,
    );
    expect(repeatCallIndex).toBeGreaterThanOrEqual(0);
    const repeatIntervalId = setIntervalSpy.mock.results[repeatCallIndex]!.value;

    // Reset spies to isolate the card-switch action
    clearIntervalSpy.mockClear();

    // Simulate card switch: change the answer prop
    act(() => {
      rerender(
        <TeleprompterPanel
          {...defaultProps}
          answer={{ summary: 'New card answer.', keyPoints: ['New point.'] }}
          autoScroll={true}
          repeatScroll={true}
          repeatDelay={4}
        />,
      );
    });

    // The countdown interval should have been cleared
    expect(clearIntervalSpy).toHaveBeenCalledWith(repeatIntervalId);
  });

  it('keeps countdown when answer content is unchanged but reference changes', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    const { container, rerender } = render(
      <TeleprompterPanel
        {...defaultProps}
        autoScroll={true}
        repeatScroll={true}
        repeatDelay={4}
      />
    );
    simulateLongAnswer(container);

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    const repeatCallIndex = setIntervalSpy.mock.calls.findIndex(
      ([, delay]) => delay === 100
    );
    expect(repeatCallIndex).toBeGreaterThanOrEqual(0);
    clearIntervalSpy.mockClear();

    act(() => {
      rerender(
        <TeleprompterPanel
          {...defaultProps}
          answer={{ ...defaultAnswer, keyPoints: [...defaultAnswer.keyPoints] }}
          autoScroll={true}
          repeatScroll={true}
          repeatDelay={4}
        />
      );
    });

    expect(clearIntervalSpy).not.toHaveBeenCalled();
  });

  it('cancels countdown on autoScroll toggle off', () => {
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    const { container, rerender } = render(
      <TeleprompterPanel
        {...defaultProps}
        autoScroll={true}
        repeatScroll={true}
        repeatDelay={4}
      />,
    );
    simulateLongAnswer(container);

    // Advance past initial delay + RAF → scroll step reaches bottom → starts countdown
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    // Verify the repeat countdown interval was created
    const repeatCallIndex = setIntervalSpy.mock.calls.findIndex(
      ([, delay]) => delay === 100,
    );
    expect(repeatCallIndex).toBeGreaterThanOrEqual(0);
    const repeatIntervalId = setIntervalSpy.mock.results[repeatCallIndex]!.value;

    // Reset spies to isolate the toggle action
    clearIntervalSpy.mockClear();

    // Toggle autoScroll off
    act(() => {
      rerender(
        <TeleprompterPanel
          {...defaultProps}
          autoScroll={false}
          repeatScroll={true}
          repeatDelay={4}
        />,
      );
    });

    // The countdown interval should have been cleared
    expect(clearIntervalSpy).toHaveBeenCalledWith(repeatIntervalId);
  });
});
