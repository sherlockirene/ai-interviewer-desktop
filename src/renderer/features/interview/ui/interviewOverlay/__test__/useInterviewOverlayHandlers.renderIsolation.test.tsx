// @vitest-environment jsdom
// 验证 InterviewOverlay 动作入口不会因无关的流式状态更新而更换引用。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';
import { useInterviewOverlayHandlers } from '../useInterviewOverlayHandlers';

type TestInput = {
  /** 中文：当前复用的活动卡片 ID。 */
  activeCardId: string | null;
  /** 中文：当前卡片的问题文本。 */
  activeQuestionText: string;
  /** 中文：待提交问题的来源。 */
  pendingSource?: 'stt' | 'user';
  /** 中文：当前面试业务模式。 */
  interviewMode: 'interviewee' | 'interviewer';
  /** 中文：把用户意图交给业务层的统一回调。 */
  onUserAction: (action: InterviewUserAction) => void;
};

const createInput = (overrides: Partial<TestInput> = {}): TestInput => ({
  activeCardId: 'card-1',
  activeQuestionText: 'Question',
  pendingSource: 'user',
  interviewMode: 'interviewee',
  onUserAction: vi.fn(),
  ...overrides,
});

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useInterviewOverlayHandlers render isolation', () => {
  it('在无关输入变化时保持动作入口引用稳定', () => {
    const snapshots: Array<ReturnType<typeof useInterviewOverlayHandlers>> = [];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const Host = ({ input }: { input: TestInput }) => {
      const handlers = useInterviewOverlayHandlers(input);
      snapshots.push(handlers);
      return null;
    };

    const firstInput = createInput();
    const secondInput = createInput({
      activeQuestionText: 'Question',
      pendingSource: 'stt',
    });
    act(() => {
      root.render(<Host input={firstInput} />);
    });
    act(() => {
      root.render(<Host input={secondInput} />);
    });

    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].handleGenerateAnswer).toBe(
      snapshots[0].handleGenerateAnswer
    );
    expect(snapshots[1].handleStopAnswer).toBe(snapshots[0].handleStopAnswer);
    expect(snapshots[1].handlePendingGetAnswer).toBe(
      snapshots[0].handlePendingGetAnswer
    );
    expect(snapshots[1].handlePendingQuestionChange).toBe(
      snapshots[0].handlePendingQuestionChange
    );
  });

  it('稳定动作入口执行时读取最新输入', () => {
    const firstAction = vi.fn();
    const secondAction = vi.fn();
    const handlersRef: {
      current: ReturnType<typeof useInterviewOverlayHandlers> | null;
    } = { current: null };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const Host = ({ input }: { input: TestInput }) => {
      handlersRef.current = useInterviewOverlayHandlers(input);
      return null;
    };

    act(() => {
      root.render(<Host input={createInput({ onUserAction: firstAction })} />);
    });
    const stableGenerate = handlersRef.current?.handleGenerateAnswer;

    act(() => {
      root.render(
        <Host
          input={createInput({
            activeCardId: 'card-2',
            onUserAction: secondAction,
          })}
        />
      );
    });

    act(() => {
      stableGenerate?.('Latest question');
    });

    expect(firstAction).not.toHaveBeenCalled();
    expect(secondAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: 'Latest question',
      cardId: 'card-2',
    });
  });
});
