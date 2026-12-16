// Unit tests for StatusBar rendering logic.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
} from '@testing-library/react';

import { createAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';

import { StatusBar } from '../StatusBar';
import { STATUS_BAR_TEXT } from '../statusBarMessages';

afterEach(cleanup);

describe('StatusBar', () => {
  it('长期记忆错误原因显示在状态项的提示中', () => {
    render(<StatusBar micState="idle" sttState="idle" longTermMemoryState="error" longTermMemoryDetail="Embedding unavailable" />);
    const status = screen.getByText('Long-term memory unavailable').parentElement!;
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.mouseEnter(status);
    expect(screen.getByRole('tooltip').textContent).toBe('Embedding unavailable');
    fireEvent.mouseLeave(status);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(status);
    expect(screen.getByRole('tooltip').textContent).toBe('Embedding unavailable');
    fireEvent.blur(status);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
  it('从公共任务注册表显示任意 AI 任务的运行态，不依赖 QA aiState', () => {
    const registry = createAiTaskUserFacingStateRegistry();
    render(
      <StatusBar
        micState="idle"
        sttState="idle"
        userFacingStateRegistry={registry}
      />
    );

    act(() => {
      registry.start({
        sessionId: 'session-1',
        taskType: 'review-plan-generation',
        target: 'plan',
        requestId: 'request-1',
      });
    });

    expect(screen.getByText('复习计划生成中')).toBeDefined();
  });

  it('没有公共 AI 任务终态时忽略旧 aiState 错误回退', () => {
    const registry = createAiTaskUserFacingStateRegistry();
    render(
      <StatusBar
        {...({ aiState: 'error' } as { aiState: string })}
        micState="idle"
        sttState="idle"
        userFacingStateRegistry={registry}
      />
    );

    expect(screen.getByText(/AI idle/i)).toBeDefined();
    expect(screen.queryByText(/AI error/i)).toBeNull();
  });

  it('在引导按钮左侧提供常驻复习入口', () => {
    const onOpenReviewPlans = vi.fn();
    render(
      <StatusBar
        micState="idle"
        onOpenReviewPlans={onOpenReviewPlans}
        showTourRestart
        sttState="idle"
      />
    );

    const review = screen.getByTestId('review-plan-entry-button');
    const tour = screen.getByTestId('tour-restart-button');
    expect(
      review.compareDocumentPosition(tour) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(review);
    expect(onOpenReviewPlans).toHaveBeenCalledTimes(1);
  });

  it('将外部下载状态项显示在长期记忆状态之后', () => {
    const localModelStatus = <span data-testid="local-model-download-slot" />;
    const props = {
      micState: 'idle' as const,
      sttState: 'idle' as const,
      longTermMemoryState: 'on' as const,
      afterLongTermMemoryStatus: localModelStatus,
    } as unknown as Parameters<typeof StatusBar>[0];
    render(<StatusBar {...props} />);

    const longTermMemoryStatus = screen.getByText('Long-term memory available');
    const localModelIndicator = screen.getByTestId('local-model-download-slot');
    expect(
      longTermMemoryStatus.compareDocumentPosition(localModelIndicator) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('shows default hint text when no hints prop is provided', () => {
    const { container } = render(
      <StatusBar
        micState="idle"
        sttState="idle"
      />
    );

    expect(container.textContent).toContain(STATUS_BAR_TEXT.hint.label);
  });

  it('shows first hint from hints array', () => {
    const hints = ['Cmd+Shift+O: Toggle Overlay', 'Cmd+Shift+P: Pin Window'];
    const { container } = render(
      <StatusBar
        micState="idle"
        sttState="idle"
        hints={hints}
      />
    );

    expect(container.textContent).toContain('Cmd+Shift+O: Toggle Overlay');
    expect(container.textContent).not.toContain('Cmd+Shift+P: Pin Window');
  });

  it('cycles to next hint on click', () => {
    const hints = ['Hint A', 'Hint B', 'Hint C'];
    render(
      <StatusBar
        micState="idle"
        sttState="idle"
        hints={hints}
      />
    );

    // Click the hint text to cycle
    const hintElement = screen.getByText('Hint A');
    fireEvent.click(hintElement);

    expect(screen.getByText('Hint B')).toBeDefined();

    // Click again
    fireEvent.click(screen.getByText('Hint B'));
    expect(screen.getByText('Hint C')).toBeDefined();

    // Click again to wrap around
    fireEvent.click(screen.getByText('Hint C'));
    expect(screen.getByText('Hint A')).toBeDefined();
  });

  it('shows default hint when hints array is empty', () => {
    const { container } = render(
      <StatusBar
        micState="idle"
        sttState="idle"
        hints={[]}
      />
    );

    expect(container.textContent).toContain(STATUS_BAR_TEXT.hint.label);
  });

  it('renders hint as a button element with type="button"', () => {
    const { container } = render(
      <StatusBar
        micState="idle"
        sttState="idle"
        hints={['Hint A']}
      />
    );

    const buttons = container.querySelectorAll('button');
    const hintButton = Array.from(buttons).find(
      (btn) => btn.getAttribute('title') === 'Click to cycle hints'
    );
    expect(hintButton).toBeDefined();
    expect(hintButton!.tagName).toBe('BUTTON');
    expect(hintButton!.getAttribute('type')).toBe('button');
  });
});
