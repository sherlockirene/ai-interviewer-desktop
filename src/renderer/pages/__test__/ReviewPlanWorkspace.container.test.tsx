// @vitest-environment jsdom
// 复习计划工作区真实路由、选择与删除回落测试。
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getNotificationRuntime,
  resetNotificationRuntimeForStories,
} from 'renderer/application/runtime/bootstrap/notificationRuntime';

const mocks = vi.hoisted(() => ({
  plans: [] as Array<Record<string, unknown>>,
  bundles: new Map<string, Record<string, unknown>>(),
  jobs: [] as Array<Record<string, unknown>>,
  bundleError: undefined as unknown,
  deletePlan: vi.fn(async () => true),
  retryGenerationJob: vi.fn(async (jobId: string) => ({
    planId: jobId.replace('job-', 'plan-'),
    jobId,
    completion: Promise.resolve(),
  })),
  startPracticeSession: vi.fn(async () => ({ sessionId: 'practice-new' })),
}));

vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({
  getReviewPlanRuntime: () => ({
    facade: {
      listPlans: vi.fn(async () => mocks.plans),
      getCurrentPlanBundle: vi.fn(async (planId: string) => {
        if (mocks.bundleError) throw mocks.bundleError;
        return mocks.bundles.get(planId);
      }),
      listGenerationJobs: vi.fn(async () => mocks.jobs),
      deletePlan: mocks.deletePlan,
      archivePlan: vi.fn(async () => null),
      restorePlan: vi.fn(async () => null),
      updatePlanStatus: vi.fn(async () => null),
    },
    createService: () => ({ retryGenerationJob: mocks.retryGenerationJob }),
    createPracticeSessionService: () => ({
      start: mocks.startPracticeSession,
      resume: vi.fn(async () => null),
    }),
  }),
}));

vi.mock(
  'renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell',
  () => ({
    ReviewPlanWorkspaceShell: ({
      library,
      overview,
      onSelectPlan,
      onRequestDeletePlans,
      onRetryPlan,
      onOpenSettings,
    }: any) => (
      <main>
        <span>{`选中:${library.selectedPlanId ?? '无'}`}</span>
        {library.groups.flatMap((group: any) =>
          group.items.map((item: any) => (
            <button
              key={item.id}
              onClick={() => onSelectPlan(item.id)}
              type="button"
            >
              {item.title}
            </button>
          ))
        )}
        <button
          onClick={() => onRequestDeletePlans([library.selectedPlanId])}
          type="button"
        >
          请求删除当前计划
        </button>
        <button onClick={onOpenSettings} type="button">
          打开设置
        </button>
        {(() => {
          const retryable = library.groups
            .flatMap((group: any) => group.items)
            .find((item: any) =>
              ['generation_failed', 'generation_cancelled'].includes(
                item.status
              )
            );
          return retryable ? (
            <button onClick={() => onRetryPlan(retryable.id)} type="button">
              重试失败计划
            </button>
          ) : null;
        })()}
        {overview}
      </main>
    ),
  })
);

vi.mock('renderer/features/reviewPlan/ReviewPlanOverview.container', () => ({
  ReviewPlanOverviewContainer: ({ selectedPlanId, onOpenPractice }: any) => (
    <div>
      <span>{`总览:${selectedPlanId}`}</span>
      <button
        onClick={() =>
          onOpenPractice({
            kind: 'start',
            planId: selectedPlanId,
            planVersionId: `${selectedPlanId}-version`,
            practiceMode: 'scheduled',
            orderedCardIds: ['card-1'],
            orderedQueueItems: [
              {
                id: 'queue-card-1',
                cardId: 'card-1',
                practiceMode: 'reinforcement',
              },
            ],
          })
        }
        type="button"
      >
        开始独立复习
      </button>
    </div>
  ),
}));

vi.mock(
  'renderer/features/reviewPlan/ui/overview/ReviewPlanDeleteDialog',
  () => ({
    ReviewPlanDeleteDialog: ({ isOpen, onConfirm }: any) =>
      isOpen ? (
        <button onClick={onConfirm} type="button">
          确认永久删除
        </button>
      ) : null,
  })
);

import { ReviewPlanWorkspaceContainer } from '../ReviewPlanWorkspace.container';
import {
  SettingsPageNavigationFrame,
  useSettingsPageReturn,
} from 'renderer/app/SettingsPageNavigationFrame';

const plan = (
  /** 计划标识。 */ id: string,
  /** 更新时间。 */ updatedAt: number
) => ({
  id,
  status: 'active' as const,
  currentVersionId: `${id}-version`,
  graphSchemaVersion: 1,
  createdAt: 1,
  updatedAt,
});

const bundle = (/** 长期计划。 */ value: ReturnType<typeof plan>) => ({
  plan: value,
  version: {
    id: value.currentVersionId,
    planId: value.id,
    versionNumber: 1,
    title: `${value.id} 标题`,
    goal: `${value.id} 目标`,
    rationale: '真实证据',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard' as const,
    successCriteria: [],
    createdBy: 'ai' as const,
    createdAt: 2,
  },
  stages: [],
  cards: [],
  newCardIntents: [],
});

const LocationProbe = () => {
  const location = useLocation();
  return (
    <span data-testid="location">{`${location.pathname}${location.search}`}</span>
  );
};

function SettingsDestination() {
  const onReturn = useSettingsPageReturn();
  return (
    <button type="button" data-testid="settings-content" onClick={onReturn}>
      返回来源页
    </button>
  );
}

const renderWorkspace = (/** 初始地址。 */ initialEntry: string) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="*"
          element={
            <SettingsPageNavigationFrame settings={<SettingsDestination />}>
              <Route
                path="/review"
                element={<ReviewPlanWorkspaceContainer />}
              />
              <Route
                path="/review/plans/:planId"
                element={<ReviewPlanWorkspaceContainer />}
              />
            </SettingsPageNavigationFrame>
          }
        />
      </Routes>
      <LocationProbe />
    </MemoryRouter>
  );

afterEach(() => {
  cleanup();
  mocks.plans = [];
  mocks.bundles.clear();
  mocks.jobs = [];
  mocks.bundleError = undefined;
  mocks.deletePlan.mockClear();
  mocks.retryGenerationJob.mockClear();
  mocks.startPracticeSession.mockClear();
  resetNotificationRuntimeForStories();
  localStorage.clear();
});

describe('ReviewPlanWorkspaceContainer', () => {
  it('进入 /review 时自动选择最近计划并使用明确路径作为真相源', async () => {
    const older = plan('plan-old', 10);
    const latest = plan('plan-latest', 20);
    mocks.plans = [latest, older];
    mocks.bundles.set(latest.id, bundle(latest));
    mocks.bundles.set(older.id, bundle(older));

    renderWorkspace('/review');

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-latest'
      )
    );
    expect(screen.getByText('总览:plan-latest')).toBeTruthy();
  });

  it('旧 query 地址只迁移一次并保留生成任务标识', async () => {
    const value = plan('plan-legacy', 20);
    mocks.plans = [value];
    mocks.bundles.set(value.id, bundle(value));

    renderWorkspace('/review?planId=plan-legacy&jobId=job-1');

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-legacy?jobId=job-1'
      )
    );
  });

  it('失效计划路径自动回落到最近可用计划', async () => {
    const value = plan('plan-valid', 20);
    mocks.plans = [value];
    mocks.bundles.set(value.id, bundle(value));

    renderWorkspace('/review/plans/plan-deleted');

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-valid'
      )
    );
  });

  it('结构化策略错误显示损坏提示并允许重新加载', async () => {
    const value = plan('plan-policy-invalid', 20);
    mocks.plans = [value];
    mocks.bundleError = {
      code: 'review_plan_policy_invalid',
      message: 'review_plan_policy_invalid',
    };

    renderWorkspace('/review/plans/plan-policy-invalid');

    expect(await screen.findByText('复习计划策略数据损坏')).toBeTruthy();
    expect(screen.getByText(/不会按旧规则继续执行/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '重新加载' })).toBeTruthy();
  });

  it('IPC 包装的策略版本错误显示明确版本提示而非 generic', async () => {
    const value = plan('plan-policy-version', 20);
    mocks.plans = [value];
    mocks.bundleError = new Error(
      'Error invoking remote method: review_plan_policy_version_unsupported'
    );

    renderWorkspace('/review/plans/plan-policy-version');

    expect(await screen.findByText('复习计划策略版本不受支持')).toBeTruthy();
    expect(screen.getByRole('button', { name: '重新加载' })).toBeTruthy();
    expect(screen.queryByText('复习计划加载失败')).toBeNull();
  });

  it('未知加载异常仍保留通用失败文案', async () => {
    const value = plan('plan-generic-error', 20);
    mocks.plans = [value];
    mocks.bundleError = new Error('network disconnected');

    renderWorkspace('/review/plans/plan-generic-error');

    expect(await screen.findByText('复习计划加载失败')).toBeTruthy();
    expect(
      screen.getByText('计划目录暂时无法读取，已有卡片和成长记录不会受影响。')
    ).toBeTruthy();
  });

  it('切换计划更新路径，删除成功后选择剩余的最近计划', async () => {
    const first = plan('plan-first', 20);
    const second = plan('plan-second', 10);
    mocks.plans = [first, second];
    mocks.bundles.set(first.id, bundle(first));
    mocks.bundles.set(second.id, bundle(second));

    renderWorkspace('/review/plans/plan-first');
    fireEvent.click(
      await screen.findByRole('button', { name: 'plan-second 标题' })
    );
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-second'
      )
    );

    fireEvent.click(screen.getByRole('button', { name: '请求删除当前计划' }));
    fireEvent.click(screen.getByRole('button', { name: '确认永久删除' }));

    await waitFor(() =>
      expect(mocks.deletePlan).toHaveBeenCalledWith('plan-second')
    );
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-first'
      )
    );
  });

  it('侧栏生成失败计划可恢复原生成任务并重新执行', async () => {
    const failed = {
      ...plan('plan-failed', 20),
      status: 'generation_failed' as const,
    };
    mocks.plans = [failed];
    mocks.jobs = [
      {
        id: 'job-failed',
        planId: failed.id,
        status: 'failed',
        updatedAt: 20,
      },
    ];

    renderWorkspace('/review/plans/plan-failed');
    fireEvent.click(
      await screen.findByRole('button', { name: '重试失败计划' })
    );

    await waitFor(() =>
      expect(mocks.retryGenerationJob).toHaveBeenCalledWith('job-failed')
    );
  });

  it('侧栏生成取消计划仍可恢复原草稿并重新执行', async () => {
    const cancelled = {
      ...plan('plan-cancelled', 20),
      status: 'generation_cancelled' as const,
    };
    mocks.plans = [cancelled];
    mocks.jobs = [
      {
        id: 'job-cancelled',
        planId: cancelled.id,
        status: 'cancelled',
        updatedAt: 20,
      },
    ];
    mocks.retryGenerationJob.mockResolvedValueOnce({
      planId: 'plan-cancelled',
      jobId: 'job-cancelled',
      completion: new Promise<void>(() => undefined),
    });

    renderWorkspace('/review/plans/plan-cancelled');
    fireEvent.click(
      await screen.findByRole('button', { name: '重试失败计划' })
    );

    await waitFor(() =>
      expect(mocks.retryGenerationJob).toHaveBeenCalledWith('job-cancelled')
    );
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/review/plans/plan-cancelled?jobId=job-cancelled'
      )
    );
  });

  it('从计划总览创建持久化会话后进入独立专注页', async () => {
    const value = plan('plan-ready', 20);
    mocks.plans = [value];
    mocks.bundles.set(value.id, bundle(value));

    renderWorkspace('/review/plans/plan-ready');
    fireEvent.click(
      await screen.findByRole('button', { name: '开始独立复习' })
    );

    await waitFor(() => expect(mocks.startPracticeSession).toHaveBeenCalled());
    expect(mocks.startPracticeSession).toHaveBeenCalledWith(
      expect.objectContaining({
        orderedQueueItems: [
          expect.objectContaining({
            cardId: 'card-1',
            practiceMode: 'reinforcement',
          }),
        ],
      })
    );
    expect(screen.getByTestId('location').textContent).toBe(
      '/review/practice/practice-new'
    );
  });

  it('设置使用整页路由并返回原复习计划', async () => {
    const value = plan('plan-ready', 20);
    mocks.plans = [value];
    mocks.bundles.set(value.id, bundle(value));
    renderWorkspace('/review/plans/plan-ready');

    fireEvent.click(await screen.findByRole('button', { name: '打开设置' }));

    expect(
      screen.queryByRole('dialog', { name: 'Settings dialog' })
    ).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe('/settings');
    fireEvent.click(screen.getByRole('button', { name: '返回来源页' }));
    expect(
      screen.queryByRole('dialog', { name: 'Settings dialog' })
    ).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe(
      '/review/plans/plan-ready'
    );
  });

  it('在复习工作区显示配置错误通知并可打开设置', async () => {
    const value = plan('plan-ready', 20);
    mocks.plans = [value];
    mocks.bundles.set(value.id, bundle(value));
    renderWorkspace('/review/plans/plan-ready');

    act(() => {
      getNotificationRuntime().center.notify({
        level: 'warning',
        code: 'provider_not_configured',
        message: 'Provider or model is not configured.',
        action: { id: 'open_settings', label: 'Open Settings' },
        ttlMs: null,
      });
    });

    expect(
      await screen.findByText('Provider or model is not configured.')
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));

    expect(await screen.findByTestId('settings-content')).toBeTruthy();
    expect(
      screen.queryByText('Provider or model is not configured.')
    ).toBeNull();
  });
});
