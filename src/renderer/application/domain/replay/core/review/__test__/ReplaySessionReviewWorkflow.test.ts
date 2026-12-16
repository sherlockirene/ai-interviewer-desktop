import { describe, expect, it, vi } from 'vitest';

import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import { createReplayStateStore } from '../../read/interviewReplayState';
import { ReplaySessionReviewWorkflow } from '../ReplaySessionReviewWorkflow';

describe('ReplaySessionReviewWorkflow', () => {
  it('不同会话的取消标记彼此隔离', () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-a',
      selectedSession: {
        id: 'session-a',
        title: 'Session A',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      sessions: [
        {
          id: 'session-a',
          title: 'Session A',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: 1,
          tags: [],
          metadata: {},
        },
        {
          id: 'session-b',
          title: 'Session B',
          description: '',
          interviewer: '',
          startedAt: 2,
          endedAt: 2,
          tags: [],
          metadata: {},
        },
      ],
      cards: [],
    });
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: { cancel: vi.fn() } as never,
      cardReviewWorkflow: {} as never,
      updateSession: vi.fn(),
      reviewBatchRunner: { runSessionReview: vi.fn() },
    });

    workflow.cancel('session-a');

    expect(workflow.isCancellationRequested('session-a')).toBe(true);
    expect(workflow.isCancellationRequested('session-b')).toBe(false);
  });

  it('整轮复盘错误状态写回失败时仍退出页面 generating', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      cards: [],
    });
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {
        listFullCardsForExport: vi.fn().mockResolvedValue([]),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      cardReviewWorkflow: {} as never,
      updateSession: vi.fn().mockRejectedValue(new Error('persist failed')),
      reviewBatchRunner: {
        runSessionReview: vi
          .fn()
          .mockRejectedValue(new Error('provider failed')),
      },
    });

    await workflow.generate('session-1');

    expect(state.getViewState().reviewStatus).toBe('error');
    expect(state.getViewState().errorMessage).toBe(
      'AI 服务调用失败，请检查模型服务后重试。'
    );
  });

  it('已有整轮复盘重新生成失败时保留旧报告并记录本次尝试错误', async () => {
    const state = createReplayStateStore();
    const previousResult = { report: 'previous-session-review' };
    const session = {
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {
        review: {
          version: 2,
          status: 'ready',
          generatedAt: 100,
          sourceCardCount: 1,
          sourceCardIds: ['card-1'],
          unreviewedCardIds: [],
          result: previousResult,
        },
      },
    };
    state.setViewState({
      selectedSessionId: session.id,
      selectedSession: session,
      sessions: [session],
      cards: [],
    });
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {
        listFullCardsForExport: vi.fn().mockResolvedValue([]),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: { cancel: vi.fn() } as never,
      cardReviewWorkflow: {} as never,
      sessionReviewUseCase: {
        /** 中文：模拟整轮 Provider 失败，不返回任何新报告。 */
        generate: vi.fn().mockRejectedValue(new Error('provider_failed')),
      } as never,
      updateSession,
    });

    await expect(workflow.generateDirectly(session.id)).rejects.toThrow(
      'provider_failed'
    );

    const lastPatch = updateSession.mock.calls.at(-1)?.[1];
    expect(lastPatch?.metadata?.review).toMatchObject({
      status: 'ready',
      result: previousResult,
      attempt: {
        status: 'error',
        error: {
          code: 'provider_error',
          retryable: true,
        },
      },
    });
  });

  it('恢复整轮复盘时只清理失败尝试并持久化旧报告', async () => {
    const state = createReplayStateStore();
    const previousResult = { report: 'previous-session-review' };
    const session = {
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {
        review: {
          version: 2,
          status: 'ready',
          sourceCardCount: 1,
          sourceCardIds: ['card-1'],
          unreviewedCardIds: [],
          result: previousResult,
          attempt: {
            /** 中文：模拟整轮报告存在但本次更新失败。 */
            status: 'error',
            error: {
              code: 'provider_error',
              message: '本次整轮生成失败',
              retryable: true,
            },
          },
        },
      },
    };
    state.setViewState({
      selectedSessionId: session.id,
      selectedSession: session,
      sessions: [session],
      cards: [],
    });
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: { cancel: vi.fn() } as never,
      cardReviewWorkflow: {} as never,
      updateSession,
    });

    await workflow.restore('session-1');

    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            result: previousResult,
          }),
        }),
      })
    );
    expect(
      state.getViewState().selectedSession?.metadata.review
    ).not.toHaveProperty('attempt');
  });

  it('整轮复盘准备阶段读取失败时也会退出已有 generating 状态', async () => {
    const state = createReplayStateStore();
    const session = {
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {
        review: {
          /** 中文：模拟准备阶段失败前页面残留的整轮复盘生成态。 */
          status: 'generating',
        },
      },
    };
    state.setViewState({
      selectedSessionId: session.id,
      selectedSession: session,
      sessions: [session],
      cards: [],
      reviewStatus: 'generating',
    });
    const readError = new Error('load cards failed');
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {
        /** 中文：模拟进入 TaskRunner 前读取完整卡片失败。 */
        listFullCardsForExport: vi.fn().mockRejectedValue(readError),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: { cancel: vi.fn() } as never,
      cardReviewWorkflow: {} as never,
      updateSession: vi.fn().mockRejectedValue(new Error('persist failed')),
      reviewBatchRunner: { runSessionReview: vi.fn() },
    });

    await expect(workflow.generate(session.id)).resolves.toBeUndefined();

    expect(state.getViewState().reviewStatus).toBe('error');
    expect(state.getViewState().selectedSession?.metadata.review).toMatchObject({
      status: 'error',
    });
  });

  it('取消已结束请求留下的会话 generating 残留时只做本地终态清理', () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {
          review: {
            status: 'generating',
            sourceCardIds: [],
            unreviewedCardIds: [],
          },
        },
      },
      cards: [],
    });
    const updateSession = vi.fn();
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: { cancel: vi.fn() } as never,
      cardReviewWorkflow: {} as never,
      updateSession,
      reviewBatchRunner: { runSessionReview: vi.fn() },
    });

    workflow.cancel();

    expect(
      state.getViewState().selectedSession?.metadata.review
    ).toMatchObject({
      status: 'error',
      error: { code: 'generation_interrupted' },
    });
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('同一会话流程重入时旧流程失败不能覆盖新流程状态', async () => {
    const state = createReplayStateStore();
    const session = {
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {},
    };
    state.setViewState({
      selectedSessionId: session.id,
      selectedSession: session,
      sessions: [session],
      cards: [],
    });
    let rejectFirst: ((reason?: unknown) => void) | undefined;
    let resolveSecond: (() => void) | undefined;
    let firstRunIsCurrent: (() => boolean) | undefined;
    const runSessionReview = vi
      .fn()
      .mockImplementationOnce(
        (input: { isCurrent?: () => boolean }) =>
          new Promise<void>((_resolve, reject) => {
            // 中文：模拟第一轮流程迟到失败，验证不能覆盖第二轮状态。
            firstRunIsCurrent = input.isCurrent;
            rejectFirst = reject;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>(resolve => {
            // 中文：模拟第二轮流程先正常完成。
            resolveSecond = resolve;
          })
      );
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {
        listFullCardsForExport: vi.fn().mockResolvedValue([]),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: { cancel: vi.fn() } as never,
      cardReviewWorkflow: {} as never,
      updateSession: vi.fn().mockResolvedValue(undefined),
      reviewBatchRunner: { runSessionReview },
    });

    const firstRun = workflow.generate(session.id);
    await vi.waitFor(() => expect(runSessionReview).toHaveBeenCalledTimes(1));
    const secondRun = workflow.generate(session.id);
    await vi.waitFor(() => expect(runSessionReview).toHaveBeenCalledTimes(2));
    expect(firstRunIsCurrent?.()).toBe(false);

    resolveSecond?.();
    await secondRun;
    rejectFirst?.(new Error('stale review failed'));
    await firstRun;

    expect(state.getViewState().reviewStatus).toBe('ready');
  });

  it('整轮批处理取消后即使以异常退出也会离开 generating', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {
          review: { status: 'ready', result: { report: 'previous' } },
        },
      },
      cards: [],
    });
    let workflow: ReplaySessionReviewWorkflow;
    workflow = new ReplaySessionReviewWorkflow({
      facade: {
        listFullCardsForExport: vi.fn().mockResolvedValue([]),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      cardReviewWorkflow: {} as never,
      updateSession: vi.fn(),
      reviewBatchRunner: {
        runSessionReview: vi.fn(async () => {
          workflow.cancel();
          throw new Error('review_cancelled');
        }),
      },
    });

    await expect(workflow.generate('session-1')).resolves.toBeUndefined();

    expect(state.getViewState().reviewStatus).toBe('idle');
    expect(state.getViewState().selectedSession?.metadata.review).toEqual({
      status: 'ready',
      result: { report: 'previous' },
    });
  });

  it('后台会话整轮复盘不读取或覆盖当前查看会话', async () => {
    const state = createReplayStateStore();
    const session1 = {
      id: 'session-1',
      title: '后台会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {},
    };
    const session2 = {
      id: 'session-2',
      title: '当前会话',
      description: '',
      interviewer: '',
      startedAt: 2,
      endedAt: 2,
      tags: [],
      metadata: {},
    };
    const card = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '问题',
      answerText: '回答',
      createdAt: 1,
      metadata: { candidateAnswerText: '回答' },
    };
    state.setViewState({
      selectedSessionId: session1.id,
      selectedSession: session1,
      sessions: [session1, session2],
      cards: [card],
      reviewStatus: 'idle',
    });

    const completeMissingText = vi.fn().mockResolvedValue(undefined);
    const generateCardReview = vi.fn().mockResolvedValue(undefined);
    const updateSession = vi.fn(async () => {
      state.setViewState({
        selectedSessionId: session2.id,
        selectedSession: session2,
        cards: [],
        reviewStatus: 'idle',
        reviewProgress: undefined,
      });
    });
    const workflow = new ReplaySessionReviewWorkflow({
      facade: {
        listFullCardsForExport: vi.fn().mockResolvedValue([card]),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText,
      } as never,
      cardReviewWorkflow: {
        generate: generateCardReview,
      } as never,
      sessionReviewUseCase: {
        generate: vi.fn().mockResolvedValue('discarded'),
      } as never,
      updateSession,
    });

    await workflow.generate(session1.id);

    expect(completeMissingText).toHaveBeenCalledWith({
      sessionId: session1.id,
      card,
    });
    expect(generateCardReview).toHaveBeenCalledWith(
      session1.id,
      card.cardId,
      expect.objectContaining({ cardSnapshot: card, stateSync: 'batch' })
    );
    expect(state.getViewState().selectedSessionId).toBe(session2.id);
    expect(state.getViewState().reviewStatus).toBe('idle');
    expect(state.getViewState().reviewProgress).toBeUndefined();
  });
});
