// @vitest-environment jsdom
// 验证 QA 流式父级更新时，问题区不会因为答案增量而重复执行。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewOverlayQuestionRegion } from '../InterviewOverlayQuestionRegion';

const { questionAreaRenderCount } = vi.hoisted(() => ({
  questionAreaRenderCount: vi.fn(),
}));

vi.mock('../../QuestionArea', () => ({
  QuestionArea: (props: { finalizedQuestion: string }) => {
    questionAreaRenderCount();
    return <div data-testid="question-area-probe">{props.finalizedQuestion}</div>;
  },
}));

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  questionAreaRenderCount.mockReset();
});

describe('InterviewOverlayQuestionRegion render isolation', () => {
  it('父级收到 QA 流式增量时不重复渲染问题区', () => {
    const onUserAction = vi.fn<(action: InterviewUserAction) => void>();
    const onQuestionChange = vi.fn<(value: string) => void>();
    const onGenerateAnswer = vi.fn<(question: string) => void>();
    const onStopAnswer = vi.fn<() => void>();
    const props = {
      finalizedQuestion: 'Question',
      onQuestionChange,
      onGenerateAnswer,
      onStopAnswer,
      isAwaiting: true,
      viewMode: 'standard' as const,
      cardId: 'card-1',
      cardQuestionText: 'Question',
      answerForActions: undefined,
      reviewActionKind: 'review' as const,
      onUserAction,
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<InterviewOverlayQuestionRegion {...props} />);
    });
    // 中文：模拟父级因 QA rawText 增量重新执行，但问题区输入保持不变。
    act(() => {
      root.render(<InterviewOverlayQuestionRegion {...props} />);
    });

    expect(questionAreaRenderCount).toHaveBeenCalledTimes(1);
  });

  it('活动卡片 ViewModel 因 QA 增量重建时仍不重复渲染问题区', () => {
    const onUserAction = vi.fn<(action: InterviewUserAction) => void>();
    const onQuestionChange = vi.fn<(value: string) => void>();
    const onGenerateAnswer = vi.fn<(question: string) => void>();
    const onStopAnswer = vi.fn<() => void>();
    const initialAnswer = {
      summary: '已保存摘要',
      keyPoints: ['已保存要点'],
      explanation: '已保存解释',
    };
    const initialCard = {
      cardId: 'card-1',
      questionText: 'Question',
      answer: initialAnswer,
      isActive: true,
    };
    const initialProps = {
      finalizedQuestion: 'Question',
      onQuestionChange,
      onGenerateAnswer,
      onStopAnswer,
      isAwaiting: true,
      viewMode: 'standard' as const,
      cardId: initialCard.cardId,
      cardQuestionText: initialCard.questionText,
      answerForActions: initialAnswer,
      reviewActionKind: 'review' as const,
      onUserAction,
    };
    const nextProps = {
      ...initialProps,
      // 中文：模拟流式投影重建活动卡片，只改变答案快照，不改变问题区内容。
      answerForActions: {
        ...initialAnswer,
        summary: '正在流式生成的摘要',
      },
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<InterviewOverlayQuestionRegion {...initialProps} />);
    });
    act(() => {
      root.render(<InterviewOverlayQuestionRegion {...nextProps} />);
    });

    expect(questionAreaRenderCount).toHaveBeenCalledTimes(1);
  });
});
