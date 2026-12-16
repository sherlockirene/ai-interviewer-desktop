vi.mock('renderer/application/runtime/factories/createReviewQuestionSpeechRuntime', async () => {
  const fixture = await import('renderer/__test__/questionSpeechRuntimeFixture');
  return { createReviewQuestionSpeechRuntime: () => ({ ...fixture.createQuestionSpeechRuntime(),
    prefetch: vi.fn(async () => undefined), regenerate: vi.fn(async () => undefined), stopPrefetch: vi.fn() }) };
});
import { speechFixture } from 'renderer/__test__/questionSpeechRuntimeFixture';
vi.mock('renderer/application/runtime/factories/createQuestionSpeechRuntime', async () => {
  const fixture = await import('renderer/__test__/questionSpeechRuntimeFixture');
  return { createQuestionSpeechRuntime: fixture.createQuestionSpeechRuntime };
});
// @vitest-environment jsdom
// 生产专注复习容器必须从真相源加载卡片并交给既有 PracticeCard。
import 'renderer/__test__/useChineseTestLanguage';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { PracticeBufferedResult } from 'renderer/application/domain/reviewPlan/PracticeSpeechService';
import type { PracticeSpeechDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import type { PracticeAttempt } from 'shared/review-plan/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const setPracticeAnswerText = (editor: HTMLElement, text: string) => {
  editor.textContent = text;
  fireEvent.input(editor);
};

const facade = vi.hoisted(() => ({
  getPracticeCard: vi.fn(async (cardId = 'card-1') => ({
    cardId,
    sourceSessionId: 'session-1',
    questionText: '如何保证缓存一致性？',
    summary: '先确定一致性目标，再设计失败补偿。',
    keyPoints: ['数据库提交后可靠删除缓存。'],
    explanation: '重点是说明并发窗口、重试幂等和最终兜底。',
    metadata: {},
    contentVersion: 3,
  })),
  listPracticeAttempts: vi.fn(async (): Promise<PracticeAttempt[]> => []),
  getArtifact: vi.fn(async () => null),
  listCardMemoryStates: vi.fn(async () => [
    {
      cardId: 'card-1',
      state: 'review' as const,
      dueAt: Date.parse('2026-08-14T09:30:00+08:00'),
      stability: 1,
      difficulty: 5,
      elapsedDays: 0,
      scheduledDays: 1,
      learningSteps: 0,
      repetitions: 1,
      lapses: 0,
      schedulerVersion: 'test',
      version: 1,
    },
  ]),
}));

const draft = vi.hoisted(() => ({
  id: 'attempt-current',
  cardId: 'card-1',
  planId: 'plan-1',
  answerText: '',
  audioBindings: [],
  cardSnapshot: {
    cardId: 'card-1',
    contentVersion: 3,
    questionText: '如何保证缓存一致性？',
    capturedAt: 1,
  },
  status: 'draft' as const,
  startedAt: 1,
}));

const practiceService = vi.hoisted(() => ({
  openDraft: vi.fn(async (_input?: unknown) => draft),
  saveAnswer: vi.fn(async (attempt: typeof draft, answerText: string) => ({
    ...attempt,
    answerText,
  })),
  appendSpeech: vi.fn(
    async (
      attempt: typeof draft,
      input: { text: string; bindings: typeof draft.audioBindings }
    ) => ({
      ...attempt,
      answerText: input.text || attempt.answerText,
      audioBindings: [...attempt.audioBindings, ...input.bindings],
    })
  ),
  generateReview: vi.fn(async ({ attempt }: { attempt: typeof draft }) => ({
    attempt: { ...attempt, aiReviewArtifactId: 'artifact-review-1' },
    review: {
      version: 2 as const,
      status: 'ready' as const,
      inputCompleteness: 'with_candidate_answer' as const,
      inputHash: 'hash-1',
      intent: '考察一致性闭环',
      expectedCapabilities: ['并发控制'],
      reviewFocus: '补齐失败补偿',
      overall: { summary: '方向正确，但失败闭环不足。' },
    },
  })),
  complete: vi.fn(async (attempt: typeof draft, selfRating: string) => ({
    ...attempt,
    selfRating,
    status: 'completed' as const,
    completedAt: 2,
  })),
  abandon: vi.fn(async (attempt: typeof draft) => ({
    ...attempt,
    status: 'abandoned' as const,
  })),
}));

const speechService = vi.hoisted(() => ({
  transcriptListener: undefined as
    | ((event: { kind: 'partial' | 'final'; text: string }) => void)
    | undefined,
  detect: vi.fn(async (): Promise<PracticeSpeechDisplayModel> => ({
    mode: 'continuous_session' as const,
    availability: 'available' as const,
    captureStatus: 'idle' as const,
    recognitionStatus: 'idle' as const,
    devices: [{ id: 'mic-1', label: 'MacBook 麦克风', selected: true }],
  })),
  subscribeTranscript: vi.fn(
    (listener: (event: { kind: 'partial' | 'final'; text: string }) => void) => {
      speechService.transcriptListener = listener;
      return vi.fn();
    }
  ),
  selectDevice: vi.fn(async () => undefined),
  start: vi.fn(async () => undefined),
  stop: vi.fn(
    async (): Promise<PracticeBufferedResult> => ({ text: '', bindings: [] })
  ),
  submitBuffered: vi.fn(async () => ({ text: '', bindings: [] })),
  clearBuffered: vi.fn(async () => undefined),
  previewBuffered: vi.fn(async () => undefined),
}));

vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({
  getReviewPlanRuntime: () => ({
    facade,
    createPracticeAttemptService: () => practiceService,
    createPracticeSpeechService: () => speechService,
  }),
}));

vi.mock(
  'renderer/features/interview/ui/replayReview/ReplayReviewPanel',
  () => ({
    ReplayReviewPanel: ({ cardHeaderAction, cardReview }: any) => (
      <section data-review-status={cardReview?.status ?? 'none'}>
        {cardHeaderAction}
        {cardReview?.overall?.summary}
      </section>
    ),
  })
);

import { ReviewPracticeSessionContainer } from '../ReviewPracticeSession.container';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  speechService.transcriptListener = undefined;
});

beforeEach(() => {
  useSettingsStore.setState({ practiceAutoAnswerEnabled: false, ttsAutoReadEnabled: true });
  draft.answerText = '我会先更新数据库。';
  draft.audioBindings = [];
  speechFixture.callbacks.length = 0;
});

describe('ReviewPracticeSessionContainer', () => {
  it('考试只朗读题干，结束/停止/失败/重播不推进队列或写入 Attempt', async () => {
    const advance = vi.fn();
    const view = render(<ReviewPracticeSessionContainer
      cardId="card-1" planId="plan-1" practiceMode="exam"
      queueCardIds={['card-1', 'card-2']} onAdvance={advance} />);
    await screen.findByText('如何保证缓存一致性？');
    expect(screen.getByRole('switch', { name: '自动朗读题目' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: '自动朗读题目' }).closest('[data-question-area-surface]')).not.toBeNull();
    await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledOnce());
    expect(speechFixture.synthesize.mock.calls[0][0].intent).toEqual({ text: '如何保证缓存一致性？' });
    act(() => speechFixture.callbacks.at(-1)?.('ended'));
    const button = screen.getByRole('button', { name: '朗读 / 重播题目' });
    fireEvent.click(button);
    await screen.findByRole('button', { name: '停止朗读' });
    fireEvent.click(screen.getByRole('button', { name: '停止朗读' }));
    fireEvent.click(button!);
    await waitFor(() => expect(speechFixture.callbacks.length).toBeGreaterThanOrEqual(3));
    act(() => speechFixture.callbacks.at(-1)?.('error'));
    expect(speechFixture.synthesize).toHaveBeenCalledOnce();
    expect(advance).not.toHaveBeenCalled();
    expect(practiceService.saveAnswer).not.toHaveBeenCalled();
    expect(practiceService.appendSpeech).not.toHaveBeenCalled();
    expect(practiceService.complete).not.toHaveBeenCalled();
    view.unmount();
  });

  it('正式复习与考试一样，在答案揭晓前自动朗读并提供持久开关', async () => {
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('switch', { name: '自动朗读题目' });
    await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledOnce());
  });

  it('朗读期间手动开始作答时先停止朗读再启动采集', async () => {
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    await screen.findByRole('button', { name: '开启语音输入' });
    speechFixture.stop.mockClear();
    speechService.start.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '开启语音输入' }));
    await waitFor(() => expect(speechService.start).toHaveBeenCalledOnce());
    expect(speechFixture.stop.mock.invocationCallOrder[0]).toBeLessThan(speechService.start.mock.invocationCallOrder[0]);
  });

  it('开启自动作答后，朗读自然结束才开始采集', async () => {
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    fireEvent.focus(screen.getByRole('button', { name: /^(开启|停止)语音输入$/ }));
    fireEvent.click(screen.getByRole('switch', { name: '自动语音输入' }));
    expect(speechService.start).not.toHaveBeenCalled();
    act(() => speechFixture.callbacks.at(-1)?.('ended'));
    await waitFor(() => expect(speechService.start).toHaveBeenCalledOnce());
  });

  it('手动停止朗读不会自动开始采集', async () => {
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    fireEvent.focus(screen.getByRole('button', { name: /^(开启|停止)语音输入$/ }));
    fireEvent.click(screen.getByRole('switch', { name: '自动语音输入' }));
    fireEvent.click(screen.getByRole('button', { name: '停止朗读' }));
    expect(speechService.start).not.toHaveBeenCalled();
  });

  it('朗读结束后再开启自动作答，当前题立即开始采集', async () => {
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    act(() => speechFixture.callbacks.at(-1)?.('ended'));
    fireEvent.focus(screen.getByRole('button', { name: /^(开启|停止)语音输入$/ }));
    fireEvent.click(screen.getByRole('switch', { name: '自动语音输入' }));
    await waitFor(() => expect(speechService.start).toHaveBeenCalledOnce());
  });

  it('揭晓过程中朗读结束不会启动自动采集', async () => {
    let finishSave!: () => void;
    practiceService.saveAnswer.mockImplementationOnce(async attempt => {
      await new Promise<void>(resolve => { finishSave = resolve; });
      return attempt;
    });
    useSettingsStore.setState({ practiceAutoAnswerEnabled: true });
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    fireEvent.click(screen.getByRole('button', { name: '查看参考答案' }));
    await waitFor(() => expect(practiceService.saveAnswer).toHaveBeenCalled());
    act(() => speechFixture.callbacks.at(-1)?.('ended'));
    expect(speechService.start).not.toHaveBeenCalled();
    await act(async () => { finishSave(); });
  });

  it('揭晓等待保存时立即显示加载并防止重复提交，保存完成后才揭晓', async () => {
    let finishSave!: () => void;
    practiceService.saveAnswer.mockImplementationOnce(async attempt => {
      await new Promise<void>(resolve => { finishSave = resolve; });
      return attempt;
    });
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    fireEvent.click(await screen.findByRole('button', { name: '查看参考答案' }));
    const loading = await screen.findByRole('button', { name: '正在保存…' });
    expect((loading as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(loading);
    await waitFor(() => expect(practiceService.saveAnswer).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('先确定一致性目标，再设计失败补偿。')).toBeNull();
    await act(async () => { finishSave(); });
    expect(await screen.findByText('先确定一致性目标，再设计失败补偿。')).toBeTruthy();
  });

  it('回答输入后提高揭晓按钮层级，清空后恢复', async () => {
    draft.answerText = '';
    const view = render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    const editor = await screen.findByRole('textbox', { name: '你的回答' });
    const card = view.container.querySelector('[data-practice-reference-visibility="hidden"]');
    expect(card?.getAttribute('data-reveal-emphasis')).toBe('false');
    setPracticeAnswerText(editor, '先检查缓存');
    expect(card?.getAttribute('data-reveal-emphasis')).toBe('true');
    setPracticeAnswerText(editor, '');
    expect(card?.getAttribute('data-reveal-emphasis')).toBe('false');
  });

  it('揭晓前保存失败时保留页面并允许重试', async () => {
    practiceService.saveAnswer.mockRejectedValueOnce(new Error('保存失败'));
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    fireEvent.click(await screen.findByRole('button', { name: '查看参考答案' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '查看参考答案' }));
    expect(await screen.findByText('先确定一致性目标，再设计失败补偿。')).toBeTruthy();
  });

  it('停止语音失败时不揭晓并允许重试', async () => {
    speechService.stop.mockRejectedValueOnce(new Error('停止失败'));
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    fireEvent.click(await screen.findByRole('button', { name: '开启语音输入' }));
    await screen.findByRole('button', { name: '停止语音输入' });
    fireEvent.click(screen.getByRole('button', { name: '查看参考答案' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(practiceService.saveAnswer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '查看参考答案' }));
    expect(await screen.findByText('先确定一致性目标，再设计失败补偿。')).toBeTruthy();
  });

  it('停止作答时按钮立即显示加载并等待停止完成，避免重复停止', async () => {
    let finishStop!: (result: PracticeBufferedResult) => void;
    speechService.stop.mockImplementationOnce(() => new Promise(resolve => { finishStop = resolve; }));
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    fireEvent.click(await screen.findByRole('button', { name: '开启语音输入' }));
    fireEvent.click(await screen.findByRole('button', { name: '停止语音输入' }));
    const stopping = await screen.findByRole('button', { name: '正在结束语音输入…' });
    expect((stopping as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(stopping);
    expect(speechService.stop).toHaveBeenCalledTimes(1);
    await act(async () => { finishStop({ text: '', bindings: [] }); });
    expect(await screen.findByRole('button', { name: '开启语音输入' })).toBeTruthy();
  });

  it('换题时旧朗读结束事件不会让新题提前开启麦克风', async () => {
    useSettingsStore.setState({ practiceAutoAnswerEnabled: true });
    const view = render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1', 'card-2']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    const oldEnd = speechFixture.callbacks.at(-1)!;
    view.rerender(<ReviewPracticeSessionContainer cardId="card-2" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1', 'card-2']} />);
    await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledTimes(2));
    act(() => oldEnd('ended'));
    expect(speechService.start).not.toHaveBeenCalled();
    act(() => speechFixture.callbacks.at(-1)?.('ended'));
    await waitFor(() => expect(speechService.start).toHaveBeenCalledOnce());
  });

  it('换题后朗读中的状态不沿用上一题已停止作答的提示', async () => {
    const view = render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1', 'card-2']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    fireEvent.click(screen.getByRole('button', { name: '开启语音输入' }));
    fireEvent.click(await screen.findByRole('button', { name: '停止语音输入' }));
    await screen.findByText('已停止作答');
    view.rerender(<ReviewPracticeSessionContainer cardId="card-2" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1', 'card-2']} />);
    await screen.findByRole('button', { name: '停止朗读' });
    expect(await screen.findByText('正在朗读，随时可以开始作答')).toBeTruthy();
  });

  it('关闭自动朗读后，开启自动作答会在设备就绪时开始采集', async () => {
    useSettingsStore.setState({ ttsAutoReadEnabled: false });
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    await screen.findByRole('button', { name: '开启语音输入' });
    fireEvent.focus(screen.getByRole('button', { name: /^(开启|停止)语音输入$/ }));
    fireEvent.click(screen.getByRole('switch', { name: '自动语音输入' }));
    await waitFor(() => expect(speechService.start).toHaveBeenCalledOnce());
  });

  it('用户手动结束作答后，自动作答不会在同一题重新开启', async () => {
    useSettingsStore.setState({ ttsAutoReadEnabled: false, practiceAutoAnswerEnabled: true });
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    const stop = await screen.findByRole('button', { name: '停止语音输入' });
    await waitFor(() => expect(speechService.start).toHaveBeenCalledOnce());
    fireEvent.click(stop);
    await waitFor(() => expect(speechService.stop).toHaveBeenCalledOnce());
    expect(await screen.findByText('已停止作答')).toBeTruthy();
    await act(async () => Promise.resolve());
    expect(speechService.start).toHaveBeenCalledOnce();
  });

  it('没有可用麦克风时明确提示，朗读状态不能覆盖错误', async () => {
    speechService.detect.mockResolvedValueOnce({ mode: 'continuous_session', availability: 'device_missing', captureStatus: 'unavailable', recognitionStatus: 'idle', devices: [] });
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    expect(await screen.findByText('无法使用麦克风')).toBeTruthy();
  });

  it('麦克风启动失败时展示错误并允许重试', async () => {
    speechService.start.mockRejectedValueOnce(new Error('denied'));
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    fireEvent.click(await screen.findByRole('button', { name: '开启语音输入' }));
    expect(await screen.findByText('无法开始语音练习，请检查权限和输入设备。')).toBeTruthy();
    expect((screen.getByRole('button', { name: '开启语音输入' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('手动作答期间开启自动模式，手动停止后不会重复启动', async () => {
    useSettingsStore.setState({ ttsAutoReadEnabled: false });
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" practiceMode="scheduled" queueCardIds={['card-1']} />);
    fireEvent.click(await screen.findByRole('button', { name: '开启语音输入' }));
    await screen.findByRole('button', { name: '停止语音输入' });
    fireEvent.focus(screen.getByRole('button', { name: /^(开启|停止)语音输入$/ }));
    fireEvent.click(screen.getByRole('switch', { name: '自动语音输入' }));
    fireEvent.click(screen.getByRole('button', { name: '停止语音输入' }));
    await waitFor(() => expect(speechService.stop).toHaveBeenCalledOnce());
    await act(async () => Promise.resolve());
    expect(speechService.start).toHaveBeenCalledOnce();
  });

  it('只读详情复用历次回答且不创建新的练习草稿', async () => {
    facade.listPracticeAttempts.mockResolvedValueOnce([
      {
        ...draft,
        id: 'attempt-completed',
        status: 'completed',
        selfRating: 'good',
        completedAt: 2,
      },
    ]);

    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        interactionMode="detail"
        planId="plan-1"
        queueCardIds={[]}
      />
    );

    expect(await screen.findByText('如何保证缓存一致性？')).toBeTruthy();
    expect(screen.getByText('先确定一致性目标，再设计失败补偿。')).toBeTruthy();
    expect(screen.getByText('累计练习')).toBeTruthy();
    expect(screen.getAllByText('1 次').length).toBeGreaterThan(0);
    expect(practiceService.openDraft).not.toHaveBeenCalled();
    expect(speechService.detect).not.toHaveBeenCalled();
    expect(screen.queryByText('查看参考答案')).toBeNull();
    expect(screen.queryByText('保存并下一张')).toBeNull();
  });

  it('新建 Attempt 时写入当前不可变计划版本', async () => {
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        planVersionId="version-7"
        queueCardIds={['card-1']}
      />
    );

    await screen.findByText('如何保证缓存一致性？');
    expect(practiceService.openDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        planId: 'plan-1',
        planVersionId: 'version-7',
      })
    );
  });

  it('当前阶段依赖 AI 分数时解释取消复盘对阶段进度的影响', async () => {
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        planVersionId="version-1"
        queueCardIds={['card-1']}
        requiresAiReviewForStage
      />
    );

    expect(
      await screen.findByText(
        '当前阶段包含 AI 评分目标；取消后仍可保存，但本次不会推进该条件。'
      )
    ).toBeTruthy();
  });

  it('加载真实卡片并在揭晓后展示其完整参考答案', async () => {
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );

    expect(await screen.findByText('如何保证缓存一致性？')).toBeTruthy();
    expect(
      screen.queryByText('先确定一致性目标，再设计失败补偿。')
    ).toBeNull();

    fireEvent.click(screen.getByText('查看参考答案'));

    expect(
      await screen.findByText('先确定一致性目标，再设计失败补偿。')
    ).toBeTruthy();
    expect(screen.getByText('数据库提交后可靠删除缓存。')).toBeTruthy();
    expect(await screen.findByText('方向正确，但失败闭环不足。')).toBeTruthy();
    expect(
      document.querySelector('[data-card-growth-detail="card-1"]')
    ).not.toBeNull();
    expect(
      document.querySelector(
        '[data-card-growth-detail="card-1"] [data-growth-activity-calendar]'
      )?.getAttribute('data-next-review-at')
    ).toBe(String(Date.parse('2026-08-14T09:30:00+08:00')));
  });

  it('揭晓后先显示入池基线，再等待 AI 复盘完成', async () => {
    let resolveReview: ((value: any) => void) | undefined;
    practiceService.generateReview.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveReview = resolve;
        })
    );
    render(
      <ReviewPracticeSessionContainer
        baselineScore={64}
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );

    await screen.findByText('如何保证缓存一致性？');
    fireEvent.click(screen.getByText('查看参考答案'));
    await waitFor(() =>
      expect(document.querySelector('[data-growth-score-panel]')).toBeTruthy()
    );
    expect(
      document
        .querySelector('[data-card-growth-trend]')
        ?.getAttribute('data-card-growth-baseline')
    ).toBe('64');
    expect(document.querySelector('[data-review-status="generating"]')).toBeTruthy();

    await waitFor(() => expect(resolveReview).toBeTypeOf('function'));
    await act(async () => {
      resolveReview?.({
        attempt: { ...draft, aiReviewArtifactId: 'artifact-review-1' },
        review: {
          version: 2,
          status: 'ready',
          inputCompleteness: 'with_candidate_answer',
          inputHash: 'hash-1',
          intent: '考察一致性闭环',
          expectedCapabilities: [],
          reviewFocus: '补齐失败补偿',
        },
      });
    });
    await waitFor(() =>
      expect(document.querySelector('[data-review-status="ready"]')).toBeTruthy()
    );
  });

  it('自主强化把独立练习模式传给 Attempt 服务', async () => {
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        practiceMode="reinforcement"
        queueCardIds={['card-1']}
      />
    );

    await screen.findByText('如何保证缓存一致性？');
    expect(practiceService.openDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        planId: 'plan-1',
        practiceMode: 'reinforcement',
      })
    );
  });

  it('揭晓后编辑本次回答并重新复盘时覆盖同一 Attempt', async () => {
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    fireEvent.click(screen.getByText('查看参考答案'));
    await screen.findByText('方向正确，但失败闭环不足。');

    const editor = screen.getByRole('textbox');
    fireEvent.change(editor, { target: { value: '补充失败重试与对账。' } });
    fireEvent.blur(editor);
    fireEvent.click(screen.getByRole('button', { name: /重新生成/ }));

    await waitFor(() =>
      expect(practiceService.generateReview).toHaveBeenLastCalledWith(
        expect.objectContaining({
          attempt: expect.objectContaining({
            id: 'attempt-current',
            answerText: '补充失败重试与对账。',
          }),
        })
      )
    );
    expect(facade.listPracticeAttempts).toHaveBeenCalledTimes(1);
  });

  it('自动保存回答并在揭晓时复用单卡 AI 复盘链路', async () => {
    draft.answerText = '';
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    const editor = await screen.findByRole('textbox');
    setPracticeAnswerText(editor, '我会先更新数据库。');
    fireEvent.blur(editor);
    await waitFor(() =>
      expect(practiceService.saveAnswer).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'attempt-current' }),
        '我会先更新数据库。'
      )
    );

    fireEvent.click(screen.getByText('查看参考答案'));
    await waitFor(() =>
      expect(practiceService.generateReview).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt: expect.objectContaining({
            answerText: '我会先更新数据库。',
          }),
        })
      )
    );
    expect(await screen.findByText('方向正确，但失败闭环不足。')).toBeTruthy();
  });

  it('STT 最终文本写入回答后立即允许生成 AI 复盘', async () => {
    draft.answerText = '';
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    expect(
      (
        screen.getByRole('checkbox', {
          name: /填写回答文字后可生成 AI 复盘/,
        }) as HTMLInputElement
      ).disabled
    ).toBe(true);

    await act(async () => {
      speechService.transcriptListener?.({
        kind: 'final',
        text: '通过事务消息与补偿任务保证最终一致性。',
      });
    });

    await waitFor(() =>
      expect(
        (
          screen.getByRole('checkbox', {
            name: '同时生成本次 AI 复盘',
          }) as HTMLInputElement
        ).disabled
      ).toBe(false)
    );
    expect(
      (
        screen.getByRole('checkbox', {
          name: '同时生成本次 AI 复盘',
        }) as HTMLInputElement
      ).checked
    ).toBe(true);
  });

  it('输入中的回答与语音 final 合并后立即显示在编辑框', async () => {
    draft.answerText = '';
    practiceService.appendSpeech.mockImplementationOnce(async (attempt, input) => ({
      ...attempt,
      answerText: `${attempt.answerText}${input.text}`,
      audioBindings: [...attempt.audioBindings, ...input.bindings],
    }));
    render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" queueCardIds={['card-1']} />);
    const editor = await screen.findByRole('textbox');
    setPracticeAnswerText(editor, '手写回答。');
    await act(async () => {
      speechService.transcriptListener?.({ kind: 'final', text: '语音补充。' });
    });
    await waitFor(() => expect(editor.textContent).toBe('手写回答。语音补充。'));
  });

  it('即使取消 AI 复盘，也会在揭晓参考答案前强制保存最新草稿', async () => {
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    const editor = await screen.findByRole('textbox');
    setPracticeAnswerText(editor, '尚未触发失焦的最新回答。');
    fireEvent.click(
      screen.getByRole('checkbox', { name: '同时生成本次 AI 复盘' })
    );
    fireEvent.click(screen.getByText('查看参考答案'));

    await waitFor(() =>
      expect(practiceService.saveAnswer).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'attempt-current' }),
        '尚未触发失焦的最新回答。'
      )
    );
    expect(practiceService.generateReview).not.toHaveBeenCalled();
  });

  it('空回答揭晓时不发起 AI 复盘，仍可选择自评并进入下一张', async () => {
    draft.answerText = '';
    const onAdvance = vi.fn();
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        onAdvance={onAdvance}
        planId="plan-1"
        queueCardIds={['card-1', 'card-2']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');

    expect(
      (
        screen.getByRole('checkbox', {
          name: /填写回答文字后可生成 AI 复盘/,
        }) as HTMLInputElement
      ).disabled
    ).toBe(true);
    fireEvent.click(screen.getByText('查看参考答案'));

    expect(practiceService.generateReview).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /重来/ }));
    fireEvent.click(screen.getByRole('button', { name: /保存并下一张/ }));
    await waitFor(() => expect(practiceService.complete).toHaveBeenCalled());
    expect(onAdvance).toHaveBeenCalledWith(
      'card-2',
      expect.objectContaining({
        id: 'attempt-current',
        status: 'completed',
      })
    );
  });

  it('空回答可明确按 Again 更新正式排期后进入下一张', async () => {
    draft.answerText = '';
    const onAdvance = vi.fn();
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        onAdvance={onAdvance}
        planId="plan-1"
        queueCardIds={['card-1', 'card-2']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    fireEvent.click(screen.getByText('查看参考答案'));
    fireEvent.click(await screen.findByRole('button', { name: /重来/ }));
    fireEvent.click(screen.getByRole('button', { name: /保存并下一张/ }));

    await waitFor(() =>
      expect(practiceService.complete).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'attempt-current' }),
        'again'
      )
    );
    expect(onAdvance).toHaveBeenCalledWith(
      'card-2',
      expect.objectContaining({ status: 'completed' })
    );
  });

  it('队列推进失败时把错误交给页面，而不是静默停在当前卡片', async () => {
    const onAdvanceError = vi.fn();
    const onAdvance = vi.fn(async () => {
      throw new Error('review_practice_session_queue_reordered');
    });
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        onAdvance={onAdvance}
        onAdvanceError={onAdvanceError}
        planId="plan-1"
        queueCardIds={['card-1', 'card-2']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    setPracticeAnswerText(await screen.findByRole('textbox'), '回答内容');
    fireEvent.click(screen.getByText('查看参考答案'));
    await screen.findByText('方向正确，但失败闭环不足。');
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-practice-rating="good"]')!
    );
    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));

    await waitFor(() => expect(onAdvanceError).toHaveBeenCalledOnce());
    expect(onAdvanceError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ status: 'completed' })
    );
  });

  it('捕获中揭晓时先停止并保存音频证据，不隐式提交识别', async () => {
    speechService.detect.mockResolvedValueOnce({
      mode: 'buffered_submit',
      availability: 'available',
      captureStatus: 'capturing',
      recognitionStatus: 'idle',
      devices: [{ id: 'mic-1', label: '麦克风', selected: true }],
    });
    speechService.stop.mockResolvedValueOnce({
      text: '',
      bindings: [
        {
          segmentId: 'segment-stop',
          storageRef: '/tmp/stop.wav',
          durationSec: 5,
          effectiveSpeechSec: 4,
          capturedAt: 1,
          boundAt: 2,
          providerId: 'tencent-asr',
        },
      ],
    });
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');

    fireEvent.click(screen.getByText('查看参考答案'));

    await waitFor(() => expect(speechService.stop).toHaveBeenCalledOnce());
    expect(speechService.submitBuffered).not.toHaveBeenCalled();
    expect(practiceService.appendSpeech).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'attempt-current' }),
      expect.objectContaining({
        text: '',
        bindings: [
          expect.objectContaining({ segmentId: 'segment-stop' }),
        ],
      })
    );
    expect(
      speechService.stop.mock.invocationCallOrder[0]
    ).toBeLessThan(practiceService.saveAnswer.mock.invocationCallOrder.at(-1)!);
  });

  it('向独立页面暴露停止语音并保存当前草稿的单一生命周期动作', async () => {
    speechService.detect.mockResolvedValueOnce({
      mode: 'continuous_session',
      availability: 'available',
      captureStatus: 'capturing',
      recognitionStatus: 'idle',
      devices: [{ id: 'mic-1', label: '麦克风', selected: true }],
    });
    const onLifecycleReady = vi.fn();
    const onAttemptChange = vi.fn();
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        onAttemptChange={onAttemptChange}
        onLifecycleReady={onLifecycleReady}
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    await waitFor(() => expect(onLifecycleReady).toHaveBeenCalled());

    const lifecycle = onLifecycleReady.mock.calls.at(-1)?.[0];
    await lifecycle.saveDraftAndStop();

    expect(speechService.stop).toHaveBeenCalledOnce();
    expect(practiceService.saveAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'attempt-current' }),
      '我会先更新数据库。'
    );
    expect(onAttemptChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'attempt-current' })
    );
  });

  it('选择自评后保存并按队列推进，最后一张回到总览', async () => {
    const onAdvance = vi.fn();
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        onAdvance={onAdvance}
        planId="plan-1"
        queueCardIds={['card-1']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    fireEvent.click(screen.getByText('查看参考答案'));
    await screen.findByText('方向正确，但失败闭环不足。');
    fireEvent.click(screen.getByRole('button', { name: /掌握/ }));
    fireEvent.click(screen.getByText('保存并下一张'));

    await waitFor(() =>
      expect(practiceService.complete).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'attempt-current' }),
        'good'
      )
    );
    expect(onAdvance).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ status: 'completed' })
    );
  });

  it('三卡队列保存最新编辑后进入下一张而不返回总览', async () => {
    const onAdvance = vi.fn();
    render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        onAdvance={onAdvance}
        planId="plan-1"
        queueCardIds={['card-1', 'card-2', 'card-3']}
      />
    );
    await screen.findByText('如何保证缓存一致性？');
    fireEvent.click(screen.getByText('查看参考答案'));
    await screen.findByText('方向正确，但失败闭环不足。');

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '揭晓后补充的最新回答。' },
    });
    fireEvent.click(screen.getByRole('button', { name: /掌握/ }));
    fireEvent.click(screen.getByText('保存并下一张'));

    await waitFor(() =>
      expect(practiceService.complete).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'attempt-current',
          answerText: '揭晓后补充的最新回答。',
        }),
        'good'
      )
    );
    expect(onAdvance).toHaveBeenCalledWith(
      'card-2',
      expect.objectContaining({ status: 'completed' })
    );
  });

  it('切换到下一张卡时恢复未揭晓状态且清空上一题自评', async () => {
    facade.getPracticeCard.mockImplementation(async (cardId: string) => ({
      cardId,
      sourceSessionId: 'session-1',
      questionText: `问题-${cardId}`,
      summary: `答案-${cardId}`,
      keyPoints: [],
      explanation: '',
      metadata: {},
      contentVersion: 1,
    }));
    practiceService.openDraft.mockImplementation(async (input?: any) => {
      const nextCard = input?.card;
      return {
        ...draft,
        id: `attempt-${nextCard.cardId}`,
        cardId: nextCard.cardId,
        cardSnapshot: {
          ...draft.cardSnapshot,
          cardId: nextCard.cardId,
          questionText: nextCard.questionText,
        },
      };
    });
    const view = render(
      <ReviewPracticeSessionContainer
        cardId="card-1"
        planId="plan-1"
        queueCardIds={['card-1', 'card-2']}
      />
    );
    await screen.findByText('问题-card-1');
    fireEvent.click(screen.getByText('查看参考答案'));
    await screen.findByText('答案-card-1');
    fireEvent.click(screen.getByRole('button', { name: /掌握/ }));

    view.rerender(
      <ReviewPracticeSessionContainer
        cardId="card-2"
        planId="plan-1"
        queueCardIds={['card-1', 'card-2']}
      />
    );

    expect(await screen.findByText('问题-card-2')).toBeTruthy();
    expect(screen.queryByText('答案-card-2')).toBeNull();
    expect(screen.getByText('查看参考答案')).toBeTruthy();
  });
});

it('父页更新草稿回调身份不会重载同一卡片并中断首次自动朗读', async () => {
  const first = vi.fn();
  const second = vi.fn();
  const view = render(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" queueCardIds={['card-1']} onAttemptChange={first} />);
  await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledOnce());
  const reads = facade.getPracticeCard.mock.calls.length;
  view.rerender(<ReviewPracticeSessionContainer cardId="card-1" planId="plan-1" queueCardIds={['card-1']} onAttemptChange={second} />);
  await act(async () => { await Promise.resolve(); });
  expect(facade.getPracticeCard).toHaveBeenCalledTimes(reads);
});
