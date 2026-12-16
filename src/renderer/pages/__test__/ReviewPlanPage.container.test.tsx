// @vitest-environment jsdom
// 全局复习页对持久化生成任务的恢复与重试测试。
import 'renderer/__test__/useChineseTestLanguage';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  job: {
    id: 'job-1', requestId: 'request-1', planId: 'plan-1',
    directionProposalId: 'direction-1', destination: { kind: 'new_plan' as const },
    cards: [], status: 'failed' as const, attempt: 1,
    missingLabels: ['训练阶段'], completenessPercentage: 62,
    createdAt: 1, updatedAt: 2,
  },
  retry: vi.fn(async () => ({
    planId: 'plan-1', jobId: 'job-1', completion: Promise.resolve(null),
  })),
  regenerate: vi.fn(async () => ({
    planId: 'plan-1', jobId: 'job-1', completion: Promise.resolve(null),
  })),
  cancelGeneration: vi.fn(),
  jobs: [] as any[],
  plans: [] as any[],
  bundle: null as any,
  bundlesByPlanId: new Map<string, any>(),
  bundleError: undefined as unknown,
  attempts: [] as any[],
  memoryStates: [] as any[],
  listPracticeAttempts: vi.fn(async () => [] as any[]),
  savePracticeAttempt: vi.fn(async (value: any) => value),
  saveQueue: vi.fn(async (value: unknown) => value),
  archivePlan: vi.fn(async () => undefined),
  restorePlan: vi.fn(async () => undefined),
  deletePlan: vi.fn(async () => true),
  updatePlanStatus: vi.fn(async () => undefined),
  saveEvaluation: vi.fn(async (value: any) => value),
  getLatestEvaluation: vi.fn(async () => null),
  getDirection: vi.fn(async () => ({
    suggestion: { title: '系统设计补强', expectedOutcome: '补齐失败闭环' },
  })),
}));

mocks.jobs = [mocks.job];
mocks.listPracticeAttempts.mockImplementation(async () => mocks.attempts);

vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({
  getReviewPlanRuntime: () => ({
    facade: {
      listPlans: vi.fn(async () => mocks.plans),
      listGenerationJobs: vi.fn(async () => mocks.jobs),
      getCurrentPlanBundle: vi.fn(
        async (planId: string) => {
          if (mocks.bundleError) throw mocks.bundleError;
          return mocks.bundlesByPlanId.get(planId) ?? mocks.bundle;
        }
      ),
      getStudyDirectionProposal: mocks.getDirection,
      getArtifact: vi.fn(async (id: string) =>
        id === 'review-1'
          ? {
              id,
              kind: 'attempt_review',
              payload: {
                status: 'ready',
                scoreProfile: { totalScore: 86 },
              },
              inputFingerprint: 'review-hash',
              createdAt: 3,
            }
          : {
              id,
              kind: 'plan_proposal',
              payload: {
          title: '缓存一致性补强',
          goal: '讲清失败窗口',
          rationale: '真实单卡证据',
          suggestedDurationDays: 7,
          suggestedDailyMinutes: 20,
          stages: [
            {
              order: 1,
              title: '失败恢复',
              objective: '补齐闭环',
              focusAreas: ['完整度'],
              relatedEvidenceIds: ['Q1'],
              successCriteria: [
                { type: 'minimum_attempts', count: 1 },
                { type: 'rating_streak', rating: 'good', count: 1 },
              ],
            },
          ],
          cardAssignments: [
            {
              evidenceId: 'Q1',
              stageOrder: 1,
              priority: 'high',
              reason: '本轮主要缺口',
            },
          ],
          newCardIntents: [],
          successCriteria: [{ type: 'card_coverage', rate: 1 }],
              },
              inputFingerprint: 'plan-hash',
              createdAt: 2,
            }
      ),
      listCardMemoryStates: vi.fn(async () => mocks.memoryStates),
      listCardReviewLogs: vi.fn(async () => []),
      getDailyQueueSnapshot: vi.fn(async () => null),
      getPracticeCard: vi.fn(async (cardId: string) => ({
        cardId,
        sourceSessionId: 'session-1',
        questionText:
          cardId === 'card-1'
            ? '如何保证缓存一致性？'
            : `复习题 ${cardId}`,
        summary: '参考答案摘要',
        metadata: {},
        contentVersion: 1,
      })),
      listPracticeAttempts: mocks.listPracticeAttempts,
      listExamResults: vi.fn(async () => []),
      savePracticeAttempt: mocks.savePracticeAttempt,
      saveDailyQueueSnapshot: mocks.saveQueue,
      archivePlan: mocks.archivePlan,
      restorePlan: mocks.restorePlan,
      deletePlan: mocks.deletePlan,
      updatePlanStatus: mocks.updatePlanStatus,
      saveEvaluation: mocks.saveEvaluation,
      getLatestEvaluation: mocks.getLatestEvaluation,
      getPendingPatch: vi.fn(async () => null),
      getLatestPendingPatch: vi.fn(async () => null),
      getGraphCheckpoint: vi.fn(async () => null),
      saveGraphCheckpoint: vi.fn(async (value: any) => value),
    },
    createAiDiagnosisService: () => ({
      diagnose: vi.fn(async ({ evaluation }: any) => evaluation),
    }),
    createAdjustmentService: () => ({
      propose: vi.fn(),
      approve: vi.fn(),
      reject: vi.fn(),
    }),
    createService: () => ({
      retryGenerationJob: mocks.retry,
      regenerateGenerationJob: mocks.regenerate,
      cancelGenerationJob: mocks.cancelGeneration,
    }),
    createPracticeAttemptService: () => ({
      openDraft: async ({ card, planId }: any) => ({
        id: 'attempt-current', cardId: card.cardId, planId,
        answerText: '', audioBindings: [],
        cardSnapshot: {
          cardId: card.cardId, contentVersion: card.contentVersion,
          questionText: card.questionText, capturedAt: 1,
        },
        status: 'draft', startedAt: 1,
      }),
      saveAnswer: async (attempt: any, answerText: string) => ({
        ...attempt, answerText,
      }),
      appendSpeech: async (attempt: any) => attempt,
      generateReview: vi.fn(),
      complete: vi.fn(),
    }),
    createPracticeSpeechService: () => ({
      detect: async () => ({
        mode: 'buffered_submit', availability: 'device_missing',
        captureStatus: 'unavailable', recognitionStatus: 'idle', devices: [],
      }),
      subscribeText: () => () => undefined,
      selectDevice: async () => undefined,
      start: async () => undefined,
      stop: async () => undefined,
      submitBuffered: async () => ({ text: '', bindings: [] }),
    }),
  }),
}));

vi.mock('renderer/features/reviewPlan/ui/overview/ReviewPlanOverview', () => {
  return {
    ReviewPlanOverview: ({
      model,
      onOpenCard,
      onArchivePlan,
      onDeletePlan,
      onRegeneratePlan,
      onRestorePlan,
      onCompletePlan,
      onResumeReview,
      onRestartReview,
      onSelectPlan,
      onStartReinforcement,
      onStartReview,
    }: any) => (
      <div>
        <span>{model.plan.statusLabel}</span>
        <span>{model.plan.title}</span>
        <span>{model.plan.goal}</span>
        <span>{model.completeness.percentage}</span>
        <span>{model.completeness.missingLabels?.join('、')}</span>
        {model.availablePlans.map((plan: any) => (
          <button
            key={plan.id}
            onClick={() => onSelectPlan(plan.id)}
            type="button"
          >
            {`切换到:${plan.title}`}
          </button>
        ))}
        <button onClick={onRegeneratePlan} type="button">重新生成计划</button>
        {onArchivePlan ? (
          <button onClick={onArchivePlan} type="button">归档计划</button>
        ) : null}
        {onDeletePlan ? (
          <button onClick={onDeletePlan} type="button">删除计划</button>
        ) : null}
        {onRestorePlan ? (
          <button onClick={onRestorePlan} type="button">恢复归档</button>
        ) : null}
        {model.plan.completionAvailable && onCompletePlan ? (
          <button onClick={onCompletePlan} type="button">完成计划</button>
        ) : null}
        {model.metrics.map((metric: any) => (
          <span key={metric.id}>{metric.id}:{metric.value}</span>
        ))}
        {model.queue.map((item: any) => <span key={item.id}>{item.title}</span>)}
        {model.queue[0] && onOpenCard ? (
          <button onClick={() => onOpenCard(model.queue[0].cardId)} type="button">
            打开第一张卡片详情
          </button>
        ) : null}
        {model.queue.length > 0 ? (
          <>
            {onResumeReview ? (
              <button onClick={onResumeReview} type="button">
                继续上次复习
              </button>
            ) : null}
            {onRestartReview ? (
              <button onClick={onRestartReview} type="button">
                重新开始今日复习
              </button>
            ) : null}
            <button onClick={onStartReview} type="button">开始今日复习</button>
            {onStartReinforcement ? (
              <button onClick={onStartReinforcement} type="button">
                自主强化复习
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    ),
  };
});

vi.mock('renderer/features/reviewPlan/ReviewPracticeSession.container', () => {
  return {
    ReviewPracticeSessionContainer: ({
      baselineScore,
      cardId,
      interactionMode,
      onAdvance,
      practiceMode,
      queueCardIds,
      currentQueueIndex,
      showSessionHeader = true,
    }: any) => {
      const currentIndex = currentQueueIndex ?? queueCardIds.indexOf(cardId);
      const nextCardId = queueCardIds[currentIndex + 1];
      return (
      <section aria-label="专注复习问答卡片">
        <span>{`当前卡片:${cardId}`}</span>
        <span>{`队列进度:${currentIndex + 1}/${queueCardIds.length}`}</span>
        <span>{`入池基线:${baselineScore ?? '暂缺'}`}</span>
        <span>{`练习模式:${practiceMode ?? 'scheduled'}`}</span>
        <span>{`交互模式:${interactionMode ?? 'practice'}`}</span>
        {showSessionHeader ? (
          <button
            data-internal-growth-return
            onClick={() => onAdvance(undefined)}
            type="button"
          >
            返回复习总览
          </button>
        ) : null}
        <button onClick={() => onAdvance(nextCardId)} type="button">
          {nextCardId ? '保存并下一张' : '完成今日复习'}
        </button>
        <button
          data-inline-again
          onClick={() =>
            onAdvance(nextCardId, {
              id: `completed-${cardId}`,
              cardId,
              practiceMode: practiceMode ?? 'scheduled',
              selfRating: 'again',
              status: 'completed',
              startedAt: 1,
              completedAt: 2,
              answerText: '回答',
              audioBindings: [],
              cardSnapshot: { cardId, contentVersion: 1, questionText: cardId, capturedAt: 1 },
            })
          }
          type="button"
        >
          重来并下一张
        </button>
      </section>
      );
    },
  };
});

import { ReviewPlanPageContainer } from '../ReviewPlanPage.container';

afterEach(() => {
  cleanup();
  mocks.jobs = [mocks.job];
  mocks.plans = [];
  mocks.bundle = null;
  mocks.bundleError = undefined;
  mocks.bundlesByPlanId.clear();
  mocks.attempts = [];
  mocks.memoryStates = [];
  mocks.listPracticeAttempts.mockClear();
  mocks.saveQueue.mockClear();
  mocks.savePracticeAttempt.mockClear();
  mocks.getDirection.mockClear();
  mocks.regenerate.mockClear();
  mocks.cancelGeneration.mockClear();
  mocks.updatePlanStatus.mockClear();
  mocks.archivePlan.mockClear();
  mocks.restorePlan.mockClear();
  mocks.deletePlan.mockClear();
  vi.useRealTimers();
});

const LocationProbe = () => {
  const location = useLocation();
  return <span data-testid="location-search">{location.search}</span>;
};

const createReadyBundle = () => ({
  plan: {
    id: 'plan-1',
    status: 'active' as const,
    currentVersionId: 'version-1',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 2,
  },
  version: {
    id: 'version-1',
    planId: 'plan-1',
    versionNumber: 1,
    title: '缓存一致性补强',
    goal: '讲清失败窗口',
    rationale: '真实单卡证据',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard' as const,
    successCriteria: [{ type: 'card_coverage' as const, rate: 1 }],
    createdBy: 'ai' as const,
    createdAt: 2,
    proposalArtifactId: 'plan-proposal-1',
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '失败恢复',
      objective: '补齐闭环',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'minimum_attempts' as const, count: 1 }],
      kind: 'main' as const,
    },
  ],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-1',
      priority: 'high' as const,
      reason: '本轮主要缺口',
      source: 'existing_card' as const,
    },
  ],
  newCardIntents: [],
});

describe('ReviewPlanPageContainer', () => {
  it('独立总览承接 IPC 包装的策略错误并提供重新加载', async () => {
    mocks.plans = [
      {
        id: 'plan-policy-invalid',
        status: 'active' as const,
        currentVersionId: 'version-policy-invalid',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
    ];
    mocks.bundleError = new Error(
      'Error invoking remote method: review_plan_policy_invalid'
    );

    render(
      <MemoryRouter
        initialEntries={['/review?planId=plan-policy-invalid']}
      >
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('复习计划策略数据损坏')).toBeTruthy();
    expect(
      screen.getByText(/不会按旧规则继续执行/)
    ).toBeTruthy();
    mocks.bundleError = undefined;
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    await waitFor(() => expect(screen.getByText('暂无复习计划')).toBeTruthy());
    expect(screen.queryByText('复习计划策略数据损坏')).toBeNull();
  });

  it('无可用版本时展示失败任务的真实完整度并允许重试', async () => {
    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1&jobId=job-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('生成失败')).toBeTruthy();
    expect(screen.getByText('62')).toBeTruthy();
    expect(screen.getByText('训练阶段')).toBeTruthy();
    fireEvent.click(screen.getByText('重新生成计划'));
    await waitFor(() => expect(mocks.retry).toHaveBeenCalledWith('job-1'));
  });

  it('已有完整计划重新生成期间显示真实取消入口并调用取消任务', async () => {
    mocks.jobs = [{
      ...mocks.job,
      status: 'succeeded' as const,
      missingLabels: [],
      completenessPercentage: 100,
    }];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];
    mocks.regenerate.mockImplementationOnce(async () => {
      mocks.jobs = [{
        ...mocks.job,
        status: 'queued' as const,
        missingLabels: [],
        completenessPercentage: undefined,
      }];
      return {
        planId: 'plan-1',
        jobId: 'job-1',
        completion: new Promise(() => undefined),
      };
    });
    mocks.cancelGeneration.mockImplementationOnce(async () => {
      mocks.jobs = [{
        ...mocks.job,
        status: 'cancelled' as const,
        missingLabels: [],
      }];
      return mocks.jobs[0];
    });

    render(
      <MemoryRouter
        initialEntries={['/review?planId=plan-1&jobId=job-1']}
      >
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('重新生成计划'));

    await waitFor(() =>
      expect(mocks.regenerate).toHaveBeenCalledWith('job-1')
    );
    expect(
      await screen.findByRole('button', { name: '取消生成' })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取消生成' }));
    await waitFor(() =>
      expect(mocks.cancelGeneration).toHaveBeenCalledWith('job-1')
    );
  });

  it('已有活动版本时显式排队任务保留总览并提供取消入口', async () => {
    mocks.jobs = [{ ...mocks.job, status: 'queued' as const }];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter
        initialEntries={['/review?planId=plan-1&jobId=job-1']}
      >
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('缓存一致性补强')).toBeTruthy();
    expect(
      screen.getByRole('dialog', { name: '正在生成复习计划' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: '取消生成' })).toBeTruthy();
  });

  it('显式携带正在生成的 jobId 时仍保持全局阻塞状态', async () => {
    mocks.jobs = [{ ...mocks.job, status: 'queued' as const }];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1&jobId=job-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('正在准备本轮证据')).toBeTruthy();
    expect(
      screen.getByRole('dialog', { name: '正在生成复习计划' })
    ).toBeTruthy();
  });

  it('切换到第二个已有计划时只展示该计划自己的进行中任务', async () => {
    const first = createReadyBundle();
    const second = {
      ...createReadyBundle(),
      plan: {
        ...createReadyBundle().plan,
        id: 'plan-2',
        currentVersionId: 'version-2',
      },
      version: {
        ...createReadyBundle().version,
        id: 'version-2',
        planId: 'plan-2',
        title: '第二个复习计划',
      },
    };
    mocks.plans = [first.plan, second.plan];
    mocks.bundlesByPlanId.set('plan-1', first);
    mocks.bundlesByPlanId.set('plan-2', second);
    mocks.jobs = [
      {
        ...mocks.job,
        id: 'job-plan-2-stale',
        planId: 'plan-2',
        status: 'queued',
        updatedAt: 3,
      },
    ];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    fireEvent.click(
      await screen.findByRole('button', {
        name: '切换到:第二个复习计划',
      })
    );

    expect(await screen.findByText('第二个复习计划')).toBeTruthy();
    expect(screen.getByText('正在准备本轮证据')).toBeTruthy();
  });

  it('没有显式生成任务时使用该计划最新历史任务重新生成', async () => {
    const readyBundle = createReadyBundle();
    mocks.bundle = readyBundle;
    mocks.plans = [readyBundle.plan];
    mocks.jobs = [
      {
        ...mocks.job,
        id: 'job-old',
        status: 'succeeded',
        updatedAt: 3,
      },
      {
        ...mocks.job,
        id: 'job-new',
        status: 'succeeded',
        updatedAt: 8,
      },
    ];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('重新生成计划'));

    await waitFor(() =>
      expect(mocks.regenerate).toHaveBeenCalledWith('job-new')
    );
  });

  it('手动创建任务直接使用持久化方向快照且不查询 AI 方向提案', async () => {
    mocks.jobs = [
      {
        ...mocks.job,
        directionProposalId: undefined,
        direction: {
          title: '本轮重点复习',
          reason: '本轮有效卡片确定性整理',
          expectedOutcome: '形成更完整稳定的回答',
          focusDimensions: ['完整度'],
          priority: 'high',
          provenance: 'deterministic',
        },
        directionInputFingerprint: 'review-manual',
      },
    ];
    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1&jobId=job-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('本轮重点复习')).toBeTruthy();
    expect(screen.getByText('形成更完整稳定的回答')).toBeTruthy();
    expect(mocks.getDirection).not.toHaveBeenCalled();
  });

  it('没有计划和生成任务时展示可退出的完整空状态', async () => {
    mocks.jobs = [];
    render(
      <MemoryRouter initialEntries={['/review']}>
        <Routes>
          <Route path="/" element={<div>面试主页</div>} />
          <Route path="/review" element={<ReviewPlanPageContainer />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('暂无复习计划')).toBeTruthy();
    expect(screen.getByText('从整轮复盘中选择一个训练方向后，即可生成第一份计划。')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: '返回面试' }));
    expect(await screen.findByText('面试主页')).toBeTruthy();
  });

  it('使用固定视口和独立滚动区承载计划内容', async () => {
    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1&jobId=job-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    const page = await screen.findByTestId('review-plan-page');
    expect(page.className).toContain('h-screen');
    expect(page.className).toContain('overflow-hidden');
    expect(screen.getByTestId('review-plan-scroll-region').className).toContain(
      'overflow-y-auto'
    );
  });

  it('总览切换到专注页时保持 Hook 顺序稳定', async () => {
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('如何保证缓存一致性？')).toBeTruthy();
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '开始今日复习' })
    );

    expect(await screen.findByLabelText('专注复习问答卡片')).toBeTruthy();
  });

  it('为新计划生成真实今日队列并从队首进入专注复习', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      plan: {
        id: 'plan-1',
        status: 'active',
        currentVersionId: 'version-1',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
      version: {
        id: 'version-1',
        planId: 'plan-1',
        versionNumber: 1,
        title: '缓存一致性补强',
        goal: '讲清失败窗口',
        rationale: '真实单卡证据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [{ type: 'card_coverage', rate: 1 }],
        createdBy: 'ai',
        createdAt: 2,
        proposalArtifactId: 'plan-proposal-1',
      },
      stages: [
        {
          id: 'stage-1',
          planVersionId: 'version-1',
          order: 1,
          title: '失败恢复',
          objective: '补齐闭环',
          focusAreas: ['完整度'],
          successCriteria: [{ type: 'minimum_attempts', count: 1 }],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-1',
          stageId: 'stage-1',
          cardId: 'card-1',
          priority: 'high',
          reason: '本轮主要缺口',
          source: 'existing_card',
          baselineScore: 58,
        },
      ],
      newCardIntents: [],
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    expect(await screen.findByText('如何保证缓存一致性？')).toBeTruthy();
    expect(mocks.saveQueue).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ cardId: 'card-1' })],
      })
    );
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '开始今日复习' })
    );
    expect(screen.getByTestId('location-search').textContent).toContain(
      'mode=practice'
    );
    expect(screen.getByTestId('location-search').textContent).toContain(
      'cardId=card-1'
    );
    expect(
      (await screen.findAllByLabelText('专注复习问答卡片')).length
    ).toBeGreaterThan(0);
    expect(screen.getByText('入池基线:58')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '返回复习总览' }));
    expect(screen.getByTestId('location-search').textContent).toBe(
      '?planId=plan-1'
    );
  });

  it('计划关键结构不完整时不弹出可绕过门禁的复习提醒', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      version: {
        ...createReadyBundle().version,
        proposalArtifactId: undefined,
      },
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('如何保证缓存一致性？')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('0')).toBeTruthy());
    expect(
      screen.queryByRole('dialog', { name: '复习行动提醒' })
    ).toBeNull();
  });

  it('阶段补强优先于未来正式排期并立即可复习', async () => {
    vi.useFakeTimers();
    const now = Date.parse('2026-07-26T09:00:00+08:00');
    vi.setSystemTime(now);
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];
    mocks.memoryStates = [
      {
        cardId: 'card-1',
        state: 'learning',
        dueAt: now + 60_000,
        stability: 0.1,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 0,
        reps: 1,
        lapses: 0,
        learningSteps: 1,
        lastReviewedAt: now - 60_000,
        version: 1,
      },
    ];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    await act(async () => {
      for (let index = 0; index < 8; index += 1) await Promise.resolve();
    });
    expect(screen.getByText('如何保证缓存一致性？')).toBeTruthy();
    expect(mocks.saveQueue).toHaveBeenCalledTimes(1);
    expect(mocks.saveQueue).toHaveBeenLastCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({
            availability: 'ready',
            practiceMode: 'reinforcement',
            reasonCodes: ['stage_priority', 'near_due'],
            availableAt: now + 60_000,
          }),
        ],
      })
    );
    expect(screen.getByRole('dialog', { name: '复习行动提醒' })).toBeTruthy();
    expect(
      screen.getByText('当前 1 张卡片可立即复习，预计 4 分钟。')
    ).toBeTruthy();
  });

  it('进入总览时优先提醒恢复草稿并允许明确重新开始', async () => {
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];
    mocks.attempts = [
      {
        id: 'attempt-draft',
        cardId: 'card-1',
        planId: 'plan-1',
        answerText: '上次残留回答',
        audioBindings: [],
        cardSnapshot: {
          cardId: 'card-1',
          contentVersion: 1,
          questionText: '如何保证缓存一致性？',
          capturedAt: 1,
        },
        status: 'draft',
        startedAt: 10,
      },
    ];

    const view = render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    expect(await screen.findByRole('dialog', { name: '复习行动提醒' }))
      .toBeTruthy();
    expect(screen.getByText('继续未完成复习')).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole('dialog', { name: '复习行动提醒' })).getByRole(
        'button',
        { name: '继续上次复习' }
      )
    );
    expect(screen.getByTestId('location-search').textContent).toContain(
      'cardId=card-1'
    );

    view.unmount();
    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '重新开始今日复习' })
    );

    await waitFor(() =>
      expect(mocks.savePracticeAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'attempt-draft',
          status: 'abandoned',
        })
      )
    );
  });

  it('阶段补强卡保持未来正式排期并按卡分派强化模式', async () => {
    vi.useFakeTimers();
    const now = Date.parse('2026-07-26T09:00:00+08:00');
    vi.setSystemTime(now);
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      cards: [
        createReadyBundle().cards[0],
        {
          ...createReadyBundle().cards[0],
          cardId: 'card-2',
        },
      ],
    };
    mocks.plans = [mocks.bundle.plan];
    mocks.memoryStates = [
      {
        cardId: 'card-2',
        state: 'learning',
        dueAt: now + 60_000,
        stability: 0.1,
        difficulty: 5,
        elapsedDays: 0,
        scheduledDays: 0,
        reps: 1,
        lapses: 0,
        learningSteps: 1,
        lastReviewedAt: now - 60_000,
        version: 1,
      },
    ];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    await act(async () => {
      for (let index = 0; index < 8; index += 1) await Promise.resolve();
    });
    fireEvent.click(
      within(screen.getByRole('dialog', { name: '复习行动提醒' })).getByRole(
        'button',
        { name: '开始今日复习' }
      )
    );
    expect(screen.getByText('队列进度:1/2')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));
      for (let index = 0; index < 8; index += 1) await Promise.resolve();
    });

    expect(screen.getByText('当前卡片:card-2')).toBeTruthy();
    expect(screen.getByText('队列进度:2/2')).toBeTruthy();
    expect(screen.getByText('练习模式:reinforcement')).toBeTruthy();
    expect(
      screen.queryByRole('dialog', { name: '复习行动提醒' })
    ).toBeNull();
    expect(screen.getByTestId('location-search').textContent).toContain(
      'queueCards=card-1%2Ccard-2'
    );
  });

  it('独立总览兼容路径冻结开始时队列，正式卡重来只在队尾补一次', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      cards: [
        createReadyBundle().cards[0],
        { ...createReadyBundle().cards[0], cardId: 'card-2' },
      ],
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '开始今日复习' })
    );
    fireEvent.click(await screen.findByRole('button', { name: '重来并下一张' }));
    expect(await screen.findByText('当前卡片:card-2')).toBeTruthy();
    expect(await screen.findByText('队列进度:2/3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));
    expect(await screen.findByText('当前卡片:card-1')).toBeTruthy();
    expect(await screen.findByText('队列进度:3/3')).toBeTruthy();
    expect(await screen.findByText('练习模式:reinforcement')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '完成今日复习' }));
    await waitFor(() =>
      expect(screen.getByTestId('location-search').textContent).toBe(
        '?planId=plan-1'
      )
    );
  });

  it('队尾补强再次选择重来不会继续扩张或递归追加', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      cards: [
        createReadyBundle().cards[0],
        { ...createReadyBundle().cards[0], cardId: 'card-2' },
      ],
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '开始今日复习' })
    );
    fireEvent.click(await screen.findByRole('button', { name: '重来并下一张' }));
    expect(await screen.findByText('队列进度:2/3')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: '保存并下一张' }));
    expect(await screen.findByText('队列进度:3/3')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: '重来并下一张' }));

    await waitFor(() =>
      expect(screen.getByTestId('location-search').textContent).toBe(
        '?planId=plan-1'
      )
    );
    expect(screen.queryByText('队列进度:4/4')).toBeNull();
  });

  it('点击任一队列卡只打开只读详情而不进入正式练习', async () => {
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    fireEvent.click(
      await screen.findByRole('button', { name: '打开第一张卡片详情' })
    );

    expect(await screen.findByText('交互模式:detail')).toBeTruthy();
    expect(screen.getByTestId('location-search').textContent).toContain(
      'mode=detail'
    );
    expect(screen.getByTestId('location-search').textContent).not.toContain(
      'mode=practice'
    );
    expect(
      screen.getAllByRole('button', { name: '返回复习总览' })
    ).toHaveLength(1);
    expect(
      document.querySelector('[data-internal-growth-return]')
    ).toBeNull();
  });

  it('暂停计划不能通过地址参数绕过入口开始正式练习', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      plan: { ...createReadyBundle().plan, status: 'paused' as const },
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter
        initialEntries={[
          '/review?planId=plan-1&mode=practice&cardId=card-1',
        ]}
      >
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('已暂停')).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: '专注复习问答卡片' })
    ).toBeNull();
  });

  it('完成最后一张后刷新真实练习进度再返回总览', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      plan: {
        id: 'plan-1',
        status: 'active',
        currentVersionId: 'version-1',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
      version: {
        id: 'version-1',
        planId: 'plan-1',
        versionNumber: 1,
        title: '缓存一致性补强',
        goal: '讲清失败窗口',
        rationale: '真实单卡证据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [{ type: 'card_coverage', rate: 1 }],
        createdBy: 'ai',
        createdAt: 2,
        proposalArtifactId: 'plan-proposal-1',
      },
      stages: [
        {
          id: 'stage-1',
          planVersionId: 'version-1',
          order: 1,
          title: '失败恢复',
          objective: '补齐闭环',
          focusAreas: ['完整度'],
          successCriteria: [{ type: 'minimum_attempts', count: 1 }],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-1',
          stageId: 'stage-1',
          cardId: 'card-1',
          priority: 'high',
          reason: '本轮主要缺口',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter
        initialEntries={[
          '/review?planId=plan-1&mode=practice&cardId=card-1',
        ]}
      >
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('button', { name: '完成今日复习' })
    ).toBeTruthy();
    mocks.attempts = [
      {
        id: 'attempt-1',
        cardId: 'card-1',
        planId: 'plan-1',
        answerText: '回答',
        audioBindings: [],
        cardSnapshot: {
          cardId: 'card-1',
          contentVersion: 1,
          questionText: '如何保证缓存一致性？',
          capturedAt: Date.now(),
        },
        status: 'completed',
        selfRating: 'good',
        aiReviewArtifactId: 'review-1',
        startedAt: Date.now(),
        completedAt: Date.now(),
      },
    ];
    fireEvent.click(screen.getByRole('button', { name: '完成今日复习' }));

    expect(await screen.findByText('card-coverage:100%')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('location-search').textContent).toBe(
        '?planId=plan-1'
      )
    );
    expect(mocks.listPracticeAttempts).toHaveBeenCalledTimes(2);
  });

  it('训练路径尚未通关时不显示完成计划操作', async () => {
    const now = Date.now();
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];
    mocks.attempts = [
      {
        id: 'attempt-completed',
        cardId: 'card-1',
        planId: 'plan-1',
        planVersionId: 'version-1',
        answerText: '完整回答',
        audioBindings: [],
        cardSnapshot: {
          cardId: 'card-1',
          contentVersion: 1,
          questionText: '如何保证缓存一致性？',
          capturedAt: now - 1_000,
        },
        status: 'completed',
        selfRating: 'good',
        startedAt: now - 1_000,
        completedAt: now,
      },
    ];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    expect(await screen.findByText('缓存一致性补强')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: '完成计划' })
    ).toBeNull();
    expect(mocks.updatePlanStatus).not.toHaveBeenCalled();
  });

  it('总览可以归档当前计划', async () => {
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: '归档计划' }));

    await waitFor(() =>
      expect(mocks.archivePlan).toHaveBeenCalledWith(
        'plan-1',
        expect.any(Number)
      )
    );
  });

  it('总览可以恢复归档计划', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      plan: {
        ...createReadyBundle().plan,
        status: 'archived' as const,
        archivedFromStatus: 'active' as const,
      },
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: '恢复归档' }));

    await waitFor(() =>
      expect(mocks.restorePlan).toHaveBeenCalledWith(
        'plan-1',
        expect.any(Number)
      )
    );
  });

  it('二次确认后永久删除计划并保留清晰操作边界', async () => {
    mocks.jobs = [];
    mocks.bundle = createReadyBundle();
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: '删除计划' }));
    expect(await screen.findByText('永久删除“缓存一致性补强”')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: '永久删除计划' })
    );

    await waitFor(() =>
      expect(mocks.deletePlan).toHaveBeenCalledWith('plan-1')
    );
  });

  it('同一今日队列会按稳定顺序连续完成三张卡，最后一张才返回总览', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      cards: [
        createReadyBundle().cards[0],
        {
          ...createReadyBundle().cards[0],
          cardId: 'card-2',
        },
        {
          ...createReadyBundle().cards[0],
          cardId: 'card-3',
        },
      ],
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '开始今日复习' })
    );
    expect(await screen.findByText('当前卡片:card-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));
    expect(await screen.findByText('当前卡片:card-2')).toBeTruthy();
    expect(screen.getByTestId('location-search').textContent).toContain(
      'cardId=card-2'
    );

    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));
    expect(await screen.findByText('当前卡片:card-3')).toBeTruthy();
    expect(screen.getByTestId('location-search').textContent).toContain(
      'cardId=card-3'
    );

    fireEvent.click(screen.getByRole('button', { name: '完成今日复习' }));
    await waitFor(() =>
      expect(screen.getByTestId('location-search').textContent).toBe(
        '?planId=plan-1'
      )
    );
  });

  it('旧 inline 入口按当前队列项推导阶段补强模式，不把混合队列误当正式复习', async () => {
    mocks.jobs = [];
    const ready = createReadyBundle();
    mocks.bundle = {
      ...ready,
      cards: [
        ready.cards[0],
        { ...ready.cards[0], cardId: 'card-2', priority: 'medium' as const },
      ],
    };
    mocks.plans = [mocks.bundle.plan];
    mocks.attempts = [
      {
        id: 'attempt-card-1',
        cardId: 'card-1',
        planId: 'plan-1',
        planVersionId: 'version-1',
        answerText: '需要补强的回答',
        audioBindings: [],
        selfRating: 'again',
        cardSnapshot: {
          cardId: 'card-1',
          contentVersion: 1,
          questionText: '如何保证缓存一致性？',
          capturedAt: 10,
        },
        status: 'completed',
        startedAt: 9,
        completedAt: 10,
      },
      {
        id: 'attempt-card-2',
        cardId: 'card-2',
        planId: 'plan-1',
        planVersionId: 'version-1',
        answerText: '正式到期回答',
        audioBindings: [],
        selfRating: 'good',
        cardSnapshot: {
          cardId: 'card-2',
          contentVersion: 1,
          questionText: '复习题 card-2',
          capturedAt: 20,
        },
        status: 'completed',
        startedAt: 19,
        completedAt: 20,
      },
    ];
    const now = Date.now();
    mocks.memoryStates = [
      {
        cardId: 'card-1',
        state: 'review',
        dueAt: now + 86_400_000,
        stability: 2,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 2,
        learningSteps: 0,
        reps: 1,
        lapses: 0,
        lastReviewedAt: now - 86_400_000,
        version: 1,
      },
      {
        cardId: 'card-2',
        state: 'review',
        dueAt: now - 60_000,
        stability: 2,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 2,
        learningSteps: 0,
        reps: 1,
        lapses: 0,
        lastReviewedAt: now - 86_400_000,
        version: 1,
      },
    ];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: '复习行动提醒' })
      ).getByRole('button', { name: '开始今日复习' })
    );
    expect(await screen.findByText('当前卡片:card-2')).toBeTruthy();
    expect(screen.getByText('练习模式:scheduled')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));
    expect(await screen.findByText('当前卡片:card-1')).toBeTruthy();
    expect(screen.getByText('练习模式:reinforcement')).toBeTruthy();
  });

  it('自主强化先选卡再连续练习且使用独立强化模式', async () => {
    mocks.jobs = [];
    mocks.bundle = {
      ...createReadyBundle(),
      cards: [
        createReadyBundle().cards[0],
        {
          ...createReadyBundle().cards[0],
          cardId: 'card-2',
          priority: 'medium',
        },
      ],
    };
    mocks.plans = [mocks.bundle.plan];

    render(
      <MemoryRouter initialEntries={['/review?planId=plan-1']}>
        <ReviewPlanPageContainer />
        <LocationProbe />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('自主强化复习'));
    expect(screen.getByRole('dialog', { name: '选择自主强化卡片' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '开始强化复习' }));

    expect(screen.getByTestId('location-search').textContent).toContain(
      'practiceMode=reinforcement'
    );
    expect(await screen.findByText('练习模式:reinforcement')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '保存并下一张' }));
    expect(screen.getByTestId('location-search').textContent).toContain(
      'cardId=card-2'
    );
    expect(screen.getByTestId('location-search').textContent).toContain(
      'practiceMode=reinforcement'
    );
  });
});
