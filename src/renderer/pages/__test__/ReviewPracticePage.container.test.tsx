// @vitest-environment jsdom
// 独立专注复习页的恢复、保存返回与推进测试。
import 'renderer/__test__/useChineseTestLanguage';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  selectInterviewSession: vi.fn(async (_id: string) => {}),
  selectedInterview: { id: 'interview-1' } as { id: string } | null,
  saveDraftAndStop: vi.fn(async () => ({ id: 'attempt-1' })),
  savePracticeSession: vi.fn(async (value: unknown) => value),
  saveExamResult: vi.fn(async (_planId: string, _versionId: string, value: unknown) => value),
  loadProgress: vi.fn(async () => ({
    attempts: [],
    reviewsByAttemptId: {},
    memoryStates: [],
    reviewLogs: [],
  })),
  loadPageQueue: vi.fn(async () => ({
    queue: { items: [] },
    cardTitles: {},
  })),
  examMode: false,
  recommendationMode: false,
  aheadMode: false,
  consolidationMode: false,
  reinforcementRecommendationMode: false,
  startConsolidation: vi.fn(async (input: any) => ({
    sessionId: 'session-consolidation',
    planId: 'plan-1',
    planVersionId: input.planVersionId,
    practiceMode: 'consolidation' as const,
    queueItems: input.orderedCardIds.map((cardId: string) => ({
      id: `consolidation:${cardId}`,
      cardId,
      practiceMode: 'consolidation' as const,
    })),
    currentIndex: 0,
    status: 'active' as const,
    startedAt: 1,
    updatedAt: 1,
  })),
  advance: vi.fn(async (value: any) => ({
    ...value,
    currentIndex: value.currentIndex + 1,
    updatedAt: 20,
  })),
}));
vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({ getInterviewReplayRuntime: () => ({ service: { selectSession: mocks.selectInterviewSession, getViewState: () => ({ selectedSession: mocks.selectedInterview }) } }) }));

const session = {
  sessionId: 'session-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled' as const,
  queueItems: [
    {
      id: 'scheduled:card-1',
      cardId: 'card-1',
      practiceMode: 'scheduled' as const,
    },
    {
      id: 'scheduled:card-2',
      cardId: 'card-2',
      practiceMode: 'scheduled' as const,
    },
  ],
  currentIndex: 0,
  status: 'active' as const,
  startedAt: 1,
  updatedAt: 1,
};

const recommendationSession = {
  ...session,
  queueItems: [
    {
      id: 'scheduled:card-1',
      cardId: 'card-1',
      practiceMode: 'scheduled' as const,
      recommendation: { kind: 'today' as const, dayIndex: 1 },
    },
    {
      id: 'scheduled:card-2',
      cardId: 'card-2',
      practiceMode: 'scheduled' as const,
      recommendation: { kind: 'today' as const, dayIndex: 1 },
    },
    {
      id: 'scheduled:card-3',
      cardId: 'card-3',
      practiceMode: 'scheduled' as const,
      recommendation: { kind: 'ahead' as const, dayIndex: 2 },
    },
  ],
};

const consolidationSession = {
  ...session,
  practiceMode: 'consolidation' as const,
  queueItems: session.queueItems.map(item => ({
    ...item,
    id: `consolidation:${item.cardId}`,
    practiceMode: 'consolidation' as const,
  })),
};

const reinforcementRecommendationSession = {
  ...recommendationSession,
  practiceMode: 'reinforcement' as const,
  queueItems: recommendationSession.queueItems.map(item => ({
    ...item,
    id: `reinforcement:${item.cardId}`,
    practiceMode: 'reinforcement' as const,
  })),
};

vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({
  getReviewPlanRuntime: () => ({
    facade: {
      getPracticeSession: vi.fn(async () =>
        mocks.examMode
          ? {
              ...session,
              practiceMode: 'exam' as const,
              queueItems: [
                {
                  id: 'exam:card-1',
                  cardId: 'card-1',
                  practiceMode: 'exam' as const,
                },
                {
                  id: 'exam:card-2',
                  cardId: 'card-2',
                  practiceMode: 'exam' as const,
                },
              ],
            }
          : mocks.consolidationMode
            ? consolidationSession
            : mocks.reinforcementRecommendationMode
              ? reinforcementRecommendationSession
            : mocks.aheadMode
              ? {
                  ...session,
                  queueItems: session.queueItems.map(item => ({
                    ...item,
                    recommendation: { kind: 'ahead' as const, dayIndex: 2 },
                  })),
                }
            : mocks.recommendationMode
              ? recommendationSession
              : session
      ),
      getCurrentPlanBundle: vi.fn(async () => ({
        plan: { id: 'plan-1', status: 'active' },
        version: { id: 'version-1', title: '系统设计强化' },
        cards: [
          { cardId: 'card-1', baselineScore: 60 },
          { cardId: 'card-2', baselineScore: 70 },
          ...(mocks.recommendationMode
            ? [{ cardId: 'card-3', baselineScore: 70 }]
            : []),
        ],
        stages: [
          {
            id: 'stage-1',
            kind: 'main',
            policy: {
              policyVersion: 'stage-policy-v1',
              template: 'baseline',
              scope: 'all_cards',
              minCoverage: 1,
              minMastery: 60,
              maxWeakCardRate: 0.5,
              minSpacedRecallCoverage: 0,
              requireRecentPassForRiskCards: false,
              provenance: 'system_policy',
            },
            successCriteria: [
              {
                type: 'ai_score_threshold',
                score: 80,
                minimumCoverage: 1,
              },
            ],
          },
        ],
      })),
      savePracticeSession: mocks.savePracticeSession,
      listPracticeAttempts: vi.fn(async (cardId: string) => [
        {
          id: `exam-attempt-${cardId}`,
          cardId,
          planId: 'plan-1',
          planVersionId: 'version-1',
          practiceMode: 'exam' as const,
          status: 'completed' as const,
          selfRating: 'good' as const,
          startedAt: 10,
          completedAt: 20,
          audioBindings: [],
          answerText: '回答',
          cardSnapshot: {
            cardId,
            contentVersion: 1,
            questionText: cardId,
            capturedAt: 10,
          },
        },
      ]),
      listExamResults: vi.fn(async () => []),
      saveExamResult: mocks.saveExamResult,
    },
    createPracticeSessionService: () => ({
      load: vi.fn(async () =>
        mocks.examMode
          ? {
              ...session,
              practiceMode: 'exam' as const,
              queueItems: [
                {
                  id: 'exam:card-1',
                  cardId: 'card-1',
                  practiceMode: 'exam' as const,
                },
                {
                  id: 'exam:card-2',
                  cardId: 'card-2',
                  practiceMode: 'exam' as const,
                },
              ],
            }
            : mocks.consolidationMode
              ? consolidationSession
              : mocks.reinforcementRecommendationMode
                ? reinforcementRecommendationSession
              : mocks.aheadMode
              ? {
                  ...session,
                  queueItems: session.queueItems.map(item => ({
                    ...item,
                    recommendation: { kind: 'ahead' as const, dayIndex: 2 },
                  })),
                }
            : mocks.recommendationMode
              ? recommendationSession
              : session
      ),
      saveCurrentAttempt: vi.fn(async (value: any, attemptId?: string) =>
        mocks.savePracticeSession({
          ...value,
          currentAttemptId: attemptId,
        })
      ),
      start: mocks.startConsolidation,
      advance: mocks.advance,
    }),
  }),
}));

vi.mock(
  'renderer/application/domain/reviewPlan/ReviewPlanProgressLoader',
  () => ({
    loadReviewPlanProgress: mocks.loadProgress,
  })
);

vi.mock(
  'renderer/application/domain/reviewPlan/ReviewPlanPageQueueService',
  () => ({
    loadReviewPlanPageQueue: mocks.loadPageQueue,
    getActionableQueueCardIds: vi.fn(() => []),
  })
);

vi.mock('renderer/features/reviewPlan', async importOriginal => ({
  ...(await importOriginal<object>()),
  ReviewPracticeSessionContainer: ({
    cardId,
    currentQueueIndex,
    onAdvance,
    onLifecycleReady,
    practiceMode,
    showSessionHeader,
    requiresAiReviewForStage,
    onAdvanceError,
  }: any) => {
    onLifecycleReady?.({ saveDraftAndStop: mocks.saveDraftAndStop });
    return (
      <section>
        <span>{`卡片:${cardId}`}</span>
        <span>{`队列索引:${currentQueueIndex}`}</span>
        <span>{`练习模式:${practiceMode}`}</span>
        <span>{`会话栏:${showSessionHeader === false ? 'false' : 'true'}`}</span>
        <span>{`AI复盘要求:${requiresAiReviewForStage ? 'true' : 'false'}`}</span>
        <button
          onClick={async () => {
            const completed = {
              id: 'attempt-completed',
              cardId,
              practiceMode,
              selfRating: 'good',
              status: 'completed',
            };
            try {
              await onAdvance('card-2', completed);
            } catch (error) {
              onAdvanceError?.(error, completed);
            }
          }}
          type="button"
        >
          保存并下一张
        </button>
      </section>
    );
  },
}));

import { ReviewPracticePageContainer } from '../ReviewPracticePage.container';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';

const LocationProbe = () => {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/review/practice/session-1']}>
      <Routes>
        <Route
          path="/review/practice/:sessionId"
          element={<ReviewPracticePageContainer />}
        />
        <Route path="/review/plans/:planId" element={<span>计划总览</span>} />
        <Route path="/" element={<span>面试工作台</span>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>
  );

afterEach(() => {
  cleanup();
  mocks.saveDraftAndStop.mockReset();
  mocks.saveDraftAndStop.mockResolvedValue({ id: 'attempt-1' });
  mocks.savePracticeSession.mockClear();
  mocks.saveExamResult.mockClear();
  mocks.loadProgress.mockReset();
  mocks.loadProgress.mockResolvedValue({
    attempts: [],
    reviewsByAttemptId: {},
    memoryStates: [],
    reviewLogs: [],
  });
  mocks.loadPageQueue.mockReset();
  mocks.loadPageQueue.mockResolvedValue({
    queue: { items: [] },
    cardTitles: {},
  });
  mocks.examMode = false;
  mocks.recommendationMode = false;
  mocks.aheadMode = false;
  mocks.consolidationMode = false;
  mocks.reinforcementRecommendationMode = false;
  mocks.startConsolidation.mockClear();
  mocks.advance.mockReset();
  mocks.advance.mockImplementation(async (value: any) => ({
    ...value,
    currentIndex: value.currentIndex + 1,
    updatedAt: 20,
  }));
});

describe('ReviewPracticePageContainer', () => {
  it('关联会话不存在时保留复习页并提示', async () => {
    mocks.selectedInterview = null;
    const center = getNotificationRuntime().center; center.clear();
    const notice = center.notify({ level: 'error', code: 'jump-missing', message: '任务失败', action: { id: 'open_session', label: '前往处理', sessionId: 'interview-1' } });
    center.dismiss(notice.id);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /打开通知/ }));
    fireEvent.click(screen.getByRole('button', { name: '前往处理' }));
    expect((await screen.findAllByText('关联会话不可用，可能已被删除。')).length).toBeGreaterThan(0);
    expect(screen.getByTestId('location').textContent).toBe('/review/practice/session-1');
    mocks.selectedInterview = { id: 'interview-1' }; act(() => center.clear());
  });
  it('保存复习草稿失败时不跳转，也不将通知标为已读', async () => {
    mocks.saveDraftAndStop.mockRejectedValueOnce(new Error('disk failure'));
    mocks.selectInterviewSession.mockClear();
    const center = getNotificationRuntime().center;
    center.clear();
    const notice = center.notify({ level: 'error', code: 'jump-fail', message: '任务失败', action: { id: 'open_session', label: '前往处理', sessionId: 'interview-1' } });
    center.dismiss(notice.id);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /打开通知/ }));
    fireEvent.click(screen.getByRole('button', { name: '前往处理' }));
    await waitFor(() => expect(mocks.saveDraftAndStop).toHaveBeenCalled());
    expect(mocks.selectInterviewSession).not.toHaveBeenCalled();
    expect(center.getState().history[0].read).toBe(false);
    act(() => center.clear());
  });
  it('从通知跳转前先保存当前复习草稿', async () => {
    const center = getNotificationRuntime().center;
    center.clear();
    const notice = center.notify({ level: 'error', code: 'jump-test', message: '任务失败', action: { id: 'open_session', label: '前往处理', sessionId: 'interview-1' } });
    center.dismiss(notice.id);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /打开通知/ }));
    fireEvent.click(screen.getByRole('button', { name: '前往处理' }));
    await waitFor(() => expect(mocks.saveDraftAndStop).toHaveBeenCalled());
    expect(mocks.selectInterviewSession).toHaveBeenCalledWith('interview-1');
    act(() => center.clear());
  });
  it('恢复持久化会话并锁定当前计划版本和卡片位置', async () => {
    renderPage();
    expect(await screen.findByRole('button', {name: /打开通知/})).toBeTruthy();

    expect(await screen.findByText('系统设计强化')).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText('卡片:card-1')).toBeTruthy();
    expect(screen.getByText('队列索引:0')).toBeTruthy();
    expect(screen.getByText('练习模式:scheduled')).toBeTruthy();
    expect(screen.getByText('会话栏:false')).toBeTruthy();
  });

  it('新阶段策略不因 AI successCriteria 误判为必须生成 AI 复盘', async () => {
    renderPage();

    expect(await screen.findByText('AI复盘要求:false')).toBeTruthy();
  });

  it('返回总览前停止语音、保存草稿和当前位置，成功后才离页', async () => {
    renderPage();
    fireEvent.click(
      await screen.findByRole('button', { name: '返回复习总览' })
    );

    await waitFor(() => expect(mocks.saveDraftAndStop).toHaveBeenCalledOnce());
    expect(mocks.savePracticeSession).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-1',
        currentAttemptId: 'attempt-1',
      })
    );
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
  });

  it('完成一张后通过会话服务推进稳定游标并显示下一张', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() => expect(mocks.advance).toHaveBeenCalled());
    expect(mocks.advance).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'session-1' }),
      expect.objectContaining({
        newlyDueCardIds: [],
        completedAttempt: expect.objectContaining({
          id: 'attempt-completed',
        }),
      })
    );
    expect(await screen.findByText('卡片:card-2')).toBeTruthy();
    expect(screen.getByText('2 / 2')).toBeTruthy();
  });

  it('完成建议卡子集后直接回到总览，由总览入口开启提前复习', async () => {
    mocks.recommendationMode = true;
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));
    expect(await screen.findByText('卡片:card-2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('今日队列刷新失败时也不阻断已提交练习推进', async () => {
    mocks.loadProgress.mockRejectedValueOnce(new Error('queue_refresh_failed'));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() => expect(mocks.advance).toHaveBeenCalledOnce());
    expect(mocks.loadProgress).not.toHaveBeenCalled();
    expect(mocks.loadPageQueue).not.toHaveBeenCalled();
    expect(await screen.findByText('卡片:card-2')).toBeTruthy();
  });

  it('推进到同一卡片的补救项时使用队列项模式和真实索引', async () => {
    mocks.advance.mockResolvedValueOnce({
      ...session,
      queueItems: [
        ...session.queueItems,
        {
          id: 'reinforcement:attempt-completed',
          cardId: 'card-1',
          practiceMode: 'reinforcement',
          sourceAttemptId: 'attempt-completed',
        },
      ],
      currentIndex: 2,
      updatedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    expect(await screen.findByText('队列索引:2')).toBeTruthy();
    expect(screen.getByText('练习模式:reinforcement')).toBeTruthy();
    expect(screen.getByText('3 / 3')).toBeTruthy();
  });

  it('返回保存失败时保留当前专注页并允许重新保存', async () => {
    mocks.saveDraftAndStop.mockRejectedValueOnce(new Error('audio flush failed'));
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: '返回复习总览' })
    );

    expect(await screen.findByText('本次复习尚未保存')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe(
      '/review/practice/session-1'
    );
    fireEvent.click(screen.getByRole('button', { name: '重新保存并返回' }));
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
  });

  it('最后一张完成后直接回到来源计划总览', async () => {
    mocks.advance.mockResolvedValueOnce({
      ...session,
      currentIndex: 2,
      status: 'completed',
      updatedAt: 20,
      completedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
  });

  it('提前复习批次完成后直接回到总览，不显示今日建议完成提示', async () => {
    mocks.aheadMode = true;
    mocks.advance.mockResolvedValueOnce({
      ...session,
      queueItems: session.queueItems.map(item => ({
        ...item,
        recommendation: { kind: 'ahead' as const, dayIndex: 2 },
      })),
      currentIndex: 2,
      status: 'completed',
      updatedAt: 20,
      completedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
    expect(screen.queryByText('今日建议已完成')).toBeNull();
  });

  it('建议批次完成后直接回到总览，不会误开巩固轮次', async () => {
    mocks.advance.mockResolvedValueOnce({
      ...session,
      currentIndex: 2,
      status: 'completed',
      updatedAt: 20,
      completedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() => expect(mocks.startConsolidation).not.toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
  });

  it('强化建议批次完成后直接回到总览，不会误开巩固轮次', async () => {
    mocks.reinforcementRecommendationMode = true;
    mocks.advance.mockResolvedValueOnce({
      ...reinforcementRecommendationSession,
      currentIndex: reinforcementRecommendationSession.queueItems.length,
      status: 'completed',
      updatedAt: 20,
      completedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() => expect(mocks.startConsolidation).not.toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
  });

  it('队列推进失败时显示可重试提示，不伪装成已经进入下一张', async () => {
    mocks.advance.mockRejectedValueOnce(
      new Error('review_practice_session_queue_reordered')
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    expect(await screen.findByText('本题已保存，但队列推进失败')).toBeTruthy();
    expect(screen.getByText('当前卡片：card-1')).toBeTruthy();
    expect(screen.getByRole('button', { name: '重试推进' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '重试推进' }));
    await waitFor(() => expect(mocks.advance).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('卡片:card-2')).toBeTruthy();
  });

  it('巩固一轮完成后直接回到总览，不显示今日建议完成提示', async () => {
    mocks.consolidationMode = true;
    mocks.advance.mockResolvedValueOnce({
      ...consolidationSession,
      currentIndex: consolidationSession.queueItems.length,
      status: 'completed',
      updatedAt: 20,
      completedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-1'
      )
    );
    expect(screen.queryByText('今日建议已完成')).toBeNull();
  });

  it('模拟考试完成后统一结算并持久化结果，不生成 FSRS 队列', async () => {
    mocks.examMode = true;
    mocks.advance.mockResolvedValueOnce({
      ...session,
      practiceMode: 'exam',
      queueItems: [
        { id: 'exam:card-1', cardId: 'card-1', practiceMode: 'exam' },
        { id: 'exam:card-2', cardId: 'card-2', practiceMode: 'exam' },
      ],
      currentIndex: 2,
      status: 'completed',
      updatedAt: 20,
      completedAt: 20,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));

    await waitFor(() => expect(mocks.saveExamResult).toHaveBeenCalledOnce());
    expect(mocks.saveExamResult).toHaveBeenCalledWith(
      'plan-1',
      'version-1',
      expect.objectContaining({
        attemptedCardIds: ['card-1', 'card-2'],
        passedCardIds: ['card-1', 'card-2'],
        failedCardIds: [],
        passed: true,
      })
    );
    expect(screen.getByTestId('location').textContent).toBe('/review/plans/plan-1');
  });
});
