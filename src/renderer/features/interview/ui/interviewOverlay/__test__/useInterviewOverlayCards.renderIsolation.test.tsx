// @vitest-environment jsdom
// 验证卡片 ViewModel 重建时，问题区使用的命令入口保持稳定。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { useInterviewOverlayCards } from '../useInterviewOverlayCards';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const createViewState = (summary: string): InterviewViewState => ({
  status: 'awaiting_ai',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'Question',
        answer: {
          summary,
          keyPoints: [],
          explanation: '',
        },
        isActive: true,
      },
    ],
    activeCardId: 'card-1',
    totalCount: 1,
    hasMore: false,
  },
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useInterviewOverlayCards render isolation', () => {
  it('活动卡片 ViewModel 重建时保持问题修改入口稳定', () => {
    const onUserAction = vi.fn();
    const callbacks: Array<{
      /** 中文：修改当前问题文本的稳定命令入口。 */
      question: (value: string) => void;
      /** 中文：按时间线索引切换卡片的稳定命令入口。 */
      select: (index: number) => void;
    }> = [];
    const Probe = ({ viewState }: { viewState: InterviewViewState }) => {
      const result = useInterviewOverlayCards({
        viewState,
        onUserAction,
      });
      callbacks.push({
        question: result.handleQuestionChange,
        select: result.handleSelectCardByIndex,
      });
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<Probe viewState={createViewState('saved')} />);
    });
    act(() => {
      root.render(<Probe viewState={createViewState('streaming')} />);
    });

    expect(callbacks[1]?.question).toBe(callbacks[0]?.question);
    expect(callbacks[1]?.select).toBe(callbacks[0]?.select);
  });
});
