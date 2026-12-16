// @vitest-environment jsdom
// 整轮复盘方向到真实计划页面的联动行为测试。
import 'renderer/__test__/useChineseTestLanguage';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';

const mocks = vi.hoisted(() => ({
  saveDirection: vi.fn(async (value: unknown) => value),
  listPlans: vi.fn(async () => []),
  getBundle: vi.fn(async () => null),
  getGenerationJob: vi.fn(),
  startDirectionConfirmation: vi.fn(),
  retryGenerationJob: vi.fn(),
  cancelGenerationJob: vi.fn(),
  createConfirmationRequestId: vi.fn(),
}));

vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({
  getReviewPlanRuntime: () => ({
    facade: {
      saveStudyDirectionProposal: mocks.saveDirection,
      listPlans: mocks.listPlans,
      getCurrentPlanBundle: mocks.getBundle,
      getGenerationJob: mocks.getGenerationJob,
    },
    createService: () => ({
      startDirectionConfirmation: mocks.startDirectionConfirmation,
      retryGenerationJob: mocks.retryGenerationJob,
      cancelGenerationJob: mocks.cancelGenerationJob,
    }),
    createConfirmationRequestId: mocks.createConfirmationRequestId,
  }),
}));
vi.mock('renderer/application/runtime/bootstrap/reviewPlanFacade', () => ({
  reviewPlanFacade: {
    saveStudyDirectionProposal: mocks.saveDirection,
    listPlans: mocks.listPlans,
    getCurrentPlanBundle: mocks.getBundle,
    getGenerationJob: mocks.getGenerationJob,
  },
}));
vi.mock('../../directions/ReviewDirectionSection', () => ({
  ReviewDirectionSection: ({
    model,
    onCreateManualPlan,
    onSelectDirection,
  }: any) => (
    <div>
      {model.directions[0] ? (
        <button
          onClick={() => onSelectDirection(model.directions[0].id)}
          type="button"
        >
          选择方向
        </button>
      ) : (
        <button onClick={onCreateManualPlan} type="button">
          自行创建复习计划
        </button>
      )}
      {model.statusMessage ? <span>{model.statusMessage}</span> : null}
    </div>
  ),
}));
vi.mock('../../directions/PlanDestinationDialog', () => ({
  PlanDestinationDialog: ({
    draft,
    onCardSelectionChange,
    onConfirm,
  }: any) => (
    <div>
      <span>{`${draft.source.kind}:${draft.selectedCardIds.length}/${draft.candidateCards.length}`}</span>
      <button
        onClick={() =>
          onCardSelectionChange(
            draft.candidateCards.at(-1).cardId,
            !draft.selectedCardIds.includes(
              draft.candidateCards.at(-1).cardId
            )
          )
        }
        type="button"
      >
        切换末题
      </button>
      <button onClick={() => onConfirm({ kind: 'new_plan' })} type="button">
        确认计划
      </button>
    </div>
  ),
}));
vi.mock('../../directions/ReviewPlanGenerationOverlay', () => ({
  ReviewPlanGenerationOverlay: ({ job, onCancel }: any) => (
    <div>
      <div>{`任务阶段:${job.status}`}</div>
      {onCancel ? (
        <button
          data-cancel-review-plan-generation
          data-testid="cancel-review-plan-generation"
          onClick={onCancel}
          type="button"
        >
          取消生成
        </button>
      ) : null}
    </div>
  ),
}));

import { ReviewPlanDirectionsContainer } from '../ReviewPlanDirectionsContainer';

describe('ReviewPlanDirectionsContainer', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  beforeEach(() => {
    mocks.startDirectionConfirmation.mockReset();
    mocks.retryGenerationJob.mockReset();
    mocks.cancelGenerationJob.mockReset();
    mocks.createConfirmationRequestId.mockReset();
    mocks.createConfirmationRequestId.mockReturnValue(
      'review-plan-confirm:test-confirmation-1'
    );
    mocks.getGenerationJob.mockReset();
    mocks.getGenerationJob.mockResolvedValue({
      id: 'job-created',
      requestId: 'request-created',
      planId: 'plan-created',
      destination: { kind: 'new_plan' },
      cards: [],
      status: 'queued',
      attempt: 0,
      missingLabels: [],
      createdAt: 1,
      updatedAt: 1,
    });
  });

  it('确认后原位展示生成状态，只有任务成功才导航到独立总览', async () => {
    let resolveCompletion: (value: unknown) => void = () => undefined;
    const completion = new Promise(resolve => {
      resolveCompletion = resolve;
    });
    mocks.startDirectionConfirmation.mockResolvedValue({
      planId: 'plan-created',
      jobId: 'job-created',
      completion,
    });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<ReviewPlanDirectionsContainer sessionId="session-1" generatedAt={100} review={candidateSessionReviewReadyFixture} />} />
          <Route path="/review" element={<div>真实计划总览</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(mocks.saveDirection).toHaveBeenCalled());
    fireEvent.click(screen.getByText('选择方向'));
    fireEvent.click(screen.getByText('确认计划'));

    await waitFor(() => expect(mocks.startDirectionConfirmation).toHaveBeenCalledWith(expect.objectContaining({
      requestId: 'review-plan-confirm:test-confirmation-1',
      directionProposalId: expect.stringContaining('review-direction:session-1'),
      destination: { kind: 'new_plan' },
      cards: expect.arrayContaining([
        expect.objectContaining({
          baselineScore: expect.any(Number),
        }),
      ]),
    })));

    expect(mocks.createConfirmationRequestId).toHaveBeenCalledTimes(1);

    expect(await screen.findByText('任务阶段:queued')).toBeTruthy();
    expect(screen.queryByText('真实计划总览')).toBeNull();

    await act(async () => {
      resolveCompletion({});
      await completion;
    });
    expect(await screen.findByText('真实计划总览')).toBeTruthy();
  });

  it('生成状态读取未返回时不会并发发起下一次轮询', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let resolvePollingRead: (value: unknown) => void = () => undefined;
    let resolveCompletion: (value: unknown) => void = () => undefined;
    // 中文：让首个后台状态读取保持挂起，以便验证读取期间不会重复请求。
    const pendingPollingRead = new Promise(resolve => {
      resolvePollingRead = resolve;
    });
    const completion = new Promise(resolve => {
      resolveCompletion = resolve;
    });
    const queuedJob = {
      id: 'job-created',
      requestId: 'request-created',
      planId: 'plan-created',
      destination: { kind: 'new_plan' as const },
      cards: [],
      status: 'queued' as const,
      attempt: 0,
      missingLabels: [],
      createdAt: 1,
      updatedAt: 1,
    };
    mocks.getGenerationJob
      .mockResolvedValueOnce(queuedJob)
      .mockImplementation(() => pendingPollingRead);
    mocks.startDirectionConfirmation.mockResolvedValue({
      planId: 'plan-created',
      jobId: 'job-created',
      completion,
    });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<ReviewPlanDirectionsContainer sessionId="session-1" generatedAt={100} review={candidateSessionReviewReadyFixture} />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('选择方向'));
    fireEvent.click(screen.getByText('确认计划'));
    try {
      expect(await screen.findByText('任务阶段:queued')).toBeTruthy();
      await waitFor(() =>
        expect(mocks.getGenerationJob).toHaveBeenCalledTimes(2)
      );
      act(() => {
        // 中文：同步推进时钟，只触发轮询回调，不等待尚未返回的读取 Promise。
        vi.advanceTimersByTime(750);
      });
      expect(mocks.getGenerationJob).toHaveBeenCalledTimes(2);
    } finally {
      cleanup();
      resolvePollingRead(queuedJob);
      resolveCompletion({});
    }
  });

  it('生成请求失败后仍进入持久化任务对应的计划总览', async () => {
    let rejectCompletion: (reason: Error) => void = () => undefined;
    const failedCompletion = new Promise((_, reject) => {
      rejectCompletion = reject;
    });
    mocks.startDirectionConfirmation
      .mockResolvedValueOnce({
        planId: 'plan-created',
        jobId: 'job-created',
        completion: failedCompletion,
      });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<ReviewPlanDirectionsContainer sessionId="session-1" generatedAt={100} review={candidateSessionReviewReadyFixture} />} />
          <Route path="/review" element={<div>真实计划总览</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('选择方向'));
    fireEvent.click(screen.getByText('确认计划'));
    await waitFor(() =>
      expect(mocks.startDirectionConfirmation).toHaveBeenCalledTimes(1)
    );
    await act(async () => {
      rejectCompletion(new Error('incomplete_plan'));
      await failedCompletion.catch(() => undefined);
    });

    expect(await screen.findByText('真实计划总览')).toBeTruthy();
  });

  it('取消生成后保留当前草稿并允许稍后重试', async () => {
    mocks.startDirectionConfirmation.mockResolvedValue({
      planId: 'plan-created',
      jobId: 'job-created',
      completion: new Promise(() => undefined),
    });
    mocks.cancelGenerationJob.mockResolvedValue({
      id: 'job-created',
      status: 'cancelled',
    });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <ReviewPlanDirectionsContainer
                sessionId="session-1"
                generatedAt={100}
                review={candidateSessionReviewReadyFixture}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('选择方向'));
    fireEvent.click(screen.getByText('确认计划'));
    const cancelButton = await screen.findByTestId(
      'cancel-review-plan-generation'
    );
    fireEvent.click(cancelButton);

    await waitFor(() =>
      expect(mocks.cancelGenerationJob).toHaveBeenCalledWith('job-created')
    );
    expect(
      screen.getByText('生成已取消，当前草稿仍保留，可以调整后重试。')
    ).toBeTruthy();
    expect(screen.getByText(/ai_direction:\d+\/\d+/)).toBeTruthy();
  });

  it('连续取消两轮生成后仍可再次确认，不被上一轮异步状态锁住', async () => {
    let generationCount = 0;
    mocks.startDirectionConfirmation.mockImplementation(async () => {
      generationCount += 1;
      return {
        planId: 'plan-created',
        jobId: `job-created-${generationCount}`,
        completion: new Promise(() => undefined),
      };
    });
    mocks.retryGenerationJob.mockImplementation(async () => ({
      planId: 'plan-created',
      jobId: 'job-created-1',
      completion: new Promise(() => undefined),
    }));
    mocks.cancelGenerationJob.mockResolvedValue({
      id: 'job-created-1',
      status: 'cancelled',
    });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <ReviewPlanDirectionsContainer
                sessionId="session-1"
                generatedAt={100}
                review={candidateSessionReviewReadyFixture}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('选择方向'));
    fireEvent.click(screen.getByText('确认计划'));
    fireEvent.click(
      await screen.findByTestId('cancel-review-plan-generation')
    );
    await waitFor(() =>
      expect(mocks.cancelGenerationJob).toHaveBeenCalledTimes(1)
    );

    fireEvent.click(screen.getByText('确认计划'));
    fireEvent.click(
      await screen.findByTestId('cancel-review-plan-generation')
    );
    await waitFor(() =>
      expect(mocks.cancelGenerationJob).toHaveBeenCalledTimes(2)
    );
    expect(mocks.retryGenerationJob).toHaveBeenCalledTimes(1);
  });

  it('确定性校验仍不完整时也进入计划总览展示完整度', async () => {
    mocks.startDirectionConfirmation.mockResolvedValue({
      planId: 'plan-created',
      jobId: 'job-created',
      completion: Promise.resolve(null),
    });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <ReviewPlanDirectionsContainer
                generatedAt={100}
                review={candidateSessionReviewReadyFixture}
                sessionId="session-1"
              />
            }
          />
          <Route path="/review" element={<div>真实计划总览</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('选择方向'));
    fireEvent.click(screen.getByText('确认计划'));

    expect(await screen.findByText('真实计划总览')).toBeTruthy();
  });

  it('没有有效 AI 方向时从本轮有效卡片建立手动创建草稿', async () => {
    const reviewWithoutDirections = {
      ...candidateSessionReviewReadyFixture,
      studyPlan: {
        ...candidateSessionReviewReadyFixture.studyPlan,
        phases: [],
      },
    };
    render(
      <MemoryRouter>
        <ReviewPlanDirectionsContainer
          generatedAt={100}
          review={reviewWithoutDirections}
          sessionId="session-1"
        />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('自行创建复习计划'));

    expect(screen.getByText(/manual_session:\d+\/\d+/)).toBeTruthy();
    expect(screen.queryByText(/manual_session:0\/0/)).toBeNull();

    mocks.startDirectionConfirmation.mockResolvedValue({
      planId: 'plan-created',
      jobId: 'job-created',
      completion: new Promise(() => undefined),
    });
    fireEvent.click(screen.getByText('确认计划'));
    await waitFor(() =>
      expect(mocks.startDirectionConfirmation).toHaveBeenCalledWith(
        expect.objectContaining({
          directionProposalId: undefined,
          direction: expect.objectContaining({
            provenance: 'deterministic',
          }),
          directionInputFingerprint: expect.stringContaining('session-1'),
          cards: expect.arrayContaining([
            expect.objectContaining({ cardId: expect.any(String) }),
          ]),
        })
      )
    );
  });

  it('增减卡片只更新当前创建草稿并保持候选范围不变', async () => {
    render(
      <MemoryRouter>
        <ReviewPlanDirectionsContainer
          generatedAt={100}
          review={candidateSessionReviewReadyFixture}
          sessionId="session-1"
        />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('选择方向'));
    const initial = screen.getByText(/ai_direction:\d+\/\d+/).textContent;
    fireEvent.click(screen.getByText('切换末题'));
    const updated = screen.getByText(/ai_direction:\d+\/\d+/).textContent;

    expect(updated).not.toBe(initial);
    expect(updated?.split('/')[1]).toBe(initial?.split('/')[1]);
  });
});
