import { describe, expect, it, vi } from 'vitest';

import { createReplayStateStore } from '../../read/interviewReplayState';
import { ReplayInterviewerReviewCoordinator } from '../ReplayInterviewerReviewCoordinator';

describe('ReplayInterviewerReviewCoordinator', () => {
  it('后台会话的批处理进度不应覆盖当前页面会话状态', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-2',
      selectedSession: {
        id: 'session-2',
        title: '当前会话',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      sessions: [
        {
          id: 'session-1',
          title: '后台会话',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: 1,
          tags: [],
          metadata: {},
        },
        {
          id: 'session-2',
          title: '当前会话',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: 1,
          tags: [],
          metadata: {},
        },
      ],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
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
      loadFullCards: vi.fn().mockResolvedValue([]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await coordinator.generateSessionReviewWithMissing(
      'session-1',
      'generating_session'
    );

    expect(state.getViewState().reviewStatus).toBe('idle');
    expect(state.getViewState().selectedSessionId).toBe('session-2');
  });

  it('不同会话的整轮评分取消标记彼此隔离', () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-a',
      selectedSession: {
        id: 'session-a',
        title: '会话 A',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      sessions: [],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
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
      loadFullCards: vi.fn().mockResolvedValue([]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    // 中文：取消会话 A 不得让会话 B 的后台任务被视为已取消。
    coordinator.cancel('session-a');

    expect(coordinator.isCancellationRequested('session-a')).toBe(true);
    expect(coordinator.isCancellationRequested('session-b')).toBe(false);
  });

  it('后台会话取消时关闭目标会话的本地生成态', () => {
    const state = createReplayStateStore();
    const sessionA = {
      id: 'session-a',
      title: '后台会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {
        interviewerReview: {
          version: 2,
          status: 'generating',
          assessedCardIds: [],
          unassessedCardIds: ['card-a'],
        },
      },
    };
    const sessionB = {
      id: 'session-b',
      title: '当前会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {},
    };
    state.setViewState({
      selectedSessionId: 'session-b',
      selectedSession: sessionB,
      sessions: [sessionA, sessionB],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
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
      loadFullCards: vi.fn().mockResolvedValue([]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    // 中文：后台目标会话也必须退出生成态，但不能污染当前页面会话。
    coordinator.cancel('session-a');

    expect(state.getViewState().sessions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'session-a',
          metadata: {
            interviewerReview: expect.objectContaining({ status: 'error' }),
          },
        }),
      ])
    );
    expect(state.getViewState().selectedSession).toEqual(sessionB);
    expect(state.getViewState().reviewStatus).not.toBe('error');
  });

  it('整轮评分初始化写入失败时也必须退出页面生成态', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: '当前会话',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      sessions: [],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      // 中文：初始化写入失败前不会真正调用 AI，但必须提供已配置的运行时。
      ai: { aiFacade: {} } as never,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      loadFullCards: vi.fn().mockResolvedValue([]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockRejectedValue(new Error('persist failed')),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await expect(
      coordinator.generateSessionReview('session-1')
    ).rejects.toThrow('persist failed');

    expect(state.getViewState().reviewStatus).toBe('error');
  });

  it('整轮评分补齐流程初始化写入失败时也必须退出页面生成态', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: '当前会话',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      sessions: [],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      // 中文：补齐流程同样要覆盖初始化持久化失败的终态收口。
      ai: { aiFacade: {} } as never,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      loadFullCards: vi.fn().mockResolvedValue([]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockRejectedValue(new Error('persist failed')),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await expect(
      coordinator.generateSessionReviewWithMissing('session-1', 'generating_session')
    ).rejects.toThrow('persist failed');

    expect(state.getViewState().reviewStatus).toBe('error');
  });

  it('整轮评分前置加载失败时也必须退出页面生成态', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: '当前面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      sessions: [],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      // 中文：只为进入已配置分支；读取卡片会在发起 AI 前失败。
      ai: { aiFacade: {} } as never,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      loadFullCards: vi.fn().mockRejectedValue(new Error('load cards failed')),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await expect(
      coordinator.generateSessionReview('session-1')
    ).rejects.toThrow('load cards failed');

    expect(state.getViewState().reviewStatus).toBe('error');
  });

  it('确认下一题草稿时只读取目标会话的同名来源卡片', async () => {
    const state = createReplayStateStore();
    const createDraft = (questionText: string) => ({
      status: 'ready' as const,
      sourceCardId: 'card-1',
      questionText,
      referenceAnswer: {
        summary: `${questionText} 的参考答案`,
        keyPoints: ['要点'],
        explanation: '说明',
      },
      createdAt: 1,
      updatedAt: 1,
    });
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: '目标会话',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-2',
          questionText: '其他会话的问题',
          createdAt: 1,
          metadata: { nextQuestionDraft: createDraft('其他会话的下一题') },
        },
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '目标会话的问题',
          createdAt: 2,
          metadata: { candidateAnswerText: '实际回答', nextQuestionDraft: createDraft('目标会话的下一题') },
        },
      ],
    });
    const createCardFromInput = vi.fn(async (input: {
      /** 中文：下一题确认实际写入的完整卡片输入。 */
      questionText: string;
      cardId: string;
      interviewId: string;
      createdAt: number;
    }) => ({
      ...input,
      metadata: {},
    }));
    const coordinator = new ReplayInterviewerReviewCoordinator({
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
      loadFullCards: vi.fn().mockResolvedValue([]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput,
    });

    await coordinator.confirmNextQuestionDraft('session-1', 'card-1');

    expect(createCardFromInput).toHaveBeenCalledWith(
      expect.objectContaining({
        interviewId: 'session-1',
        questionText: '目标会话的下一题',
      })
    );
  });

  it('单题评分读取完整卡片时拒绝其他会话的同名卡片', async () => {
    const state = createReplayStateStore();
    const targetSession = {
      id: 'session-1',
      title: '目标会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {},
    };
    const foreignCard = {
      cardId: 'card-1',
      interviewId: 'session-2',
      questionText: '其他会话的问题',
      summary: '其他会话摘要',
      keyPoints: ['其他会话要点'],
      explanation: '其他会话说明',
      createdAt: 1,
      metadata: { candidateAnswerText: '其他会话回答' },
    };
    state.setViewState({
      selectedSessionId: targetSession.id,
      selectedSession: targetSession,
      sessions: [targetSession],
      cards: [],
    });
    const persistCardUpdate = vi.fn().mockResolvedValue(undefined);
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      // 中文：提供 AI 执行端口，使测试能走到完整卡片读取边界。
      ai: { executeWaitTask: vi.fn() } as never,
      state,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      loadFullCards: vi.fn().mockResolvedValue([foreignCard]),
      persistCardUpdate,
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await coordinator
      .generateAssessment(targetSession.id, 'card-1')
      .catch(() => undefined);

    expect(persistCardUpdate).not.toHaveBeenCalled();
  });

  it('确认下一题读取已确认目标卡片时拒绝其他会话的同名卡片', async () => {
    const state = createReplayStateStore();
    const targetSession = {
      id: 'session-1',
      title: '目标会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {},
    };
    state.setViewState({
      selectedSessionId: targetSession.id,
      selectedSession: targetSession,
      sessions: [targetSession],
      cards: [],
    });
    const foreignCard = {
      cardId: 'card-1',
      interviewId: 'session-2',
      questionText: '其他会话的问题',
      createdAt: 1,
      metadata: {
        nextQuestionDraft: {
          status: 'ready' as const,
          sourceCardId: 'card-1',
          questionText: '其他会话的下一题',
          referenceAnswer: {
            summary: '摘要',
            keyPoints: ['要点'],
            explanation: '说明',
          },
          createdAt: 1,
          updatedAt: 1,
        },
      },
    };
    const createCardFromInput = vi.fn().mockResolvedValue(null);
    const coordinator = new ReplayInterviewerReviewCoordinator({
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
      loadFullCards: vi.fn().mockResolvedValue([foreignCard]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput,
    });

    await coordinator.confirmNextQuestionDraft(targetSession.id, 'card-1');

    expect(createCardFromInput).not.toHaveBeenCalled();
  });

  it('取消单题评分恢复快照时不使用其他会话的同名卡片', async () => {
    const state = createReplayStateStore();
    const targetSession = {
      id: 'session-1',
      title: '目标会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 1,
      tags: [],
      metadata: {},
    };
    const foreignAssessment = {
      status: 'ready' as const,
      marker: 'foreign-session',
    };
    const targetAssessment = {
      status: 'ready' as const,
      marker: 'target-session',
    };
    const foreignCard = {
      cardId: 'card-1',
      interviewId: 'session-2',
      questionText: '其他会话的问题',
      summary: '其他摘要',
      keyPoints: ['其他要点'],
      explanation: '其他说明',
      createdAt: 1,
      metadata: {
        interviewerAssessment: foreignAssessment,
        nextQuestionDraft: { status: 'ready', marker: 'foreign-session' },
      },
    };
    const targetCard = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '目标会话的问题',
      summary: '目标摘要',
      keyPoints: ['目标要点'],
      explanation: '目标说明',
      createdAt: 2,
      metadata: {
        candidateAnswerText: '目标回答',
        interviewerAssessment: targetAssessment,
        nextQuestionDraft: { status: 'ready', marker: 'target-session' },
      },
    };
    state.setViewState({
      selectedSessionId: targetSession.id,
      selectedSession: targetSession,
      sessions: [targetSession],
      cards: [targetCard],
    });

    let rejectTransport: ((reason: unknown) => void) | undefined;
    const executeAiTask = vi.fn(
      () =>
        new Promise<never>((_, reject) => {
          rejectTransport = reject;
        })
    );
    const cancelAiTask = vi.fn(() => {
      rejectTransport?.({
        code: 'retryable',
        reason: 'cancelled',
        cancelReason: 'user_interrupt',
      });
    });
    const persistCardUpdate = vi.fn().mockResolvedValue(undefined);
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      ai: {
        aiFacade: { executeAiTask, cancelAiTask },
        contextAssembler: {
          assemble: vi.fn(),
          assembleStructured: vi.fn(),
        },
        memoryProvider: { search: vi.fn(), write: vi.fn() },
        getMemoryConfig: () => ({
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermN: 0,
          longTermTopK: 0,
          knowledgeBaseIds: [],
        }),
        getAiRequestTimeoutMs: () => 1000,
      } as never,
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      loadFullCards: vi.fn().mockResolvedValue([foreignCard, targetCard]),
      persistCardUpdate,
      updateSession: vi.fn().mockResolvedValue(undefined),
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    const generation = coordinator.generateAssessment(
      targetSession.id,
      targetCard.cardId
    );
    await vi.waitFor(() => {
      expect(executeAiTask).toHaveBeenCalledTimes(1);
    });

    coordinator.cancelCardGeneration(targetCard.cardId, 'interviewer');
    await generation;

    const restoredPatch = persistCardUpdate.mock.calls.at(-1)?.[2] as {
      metadata?: Record<string, unknown>;
    };
    expect(restoredPatch.metadata?.interviewerAssessment).toEqual(
      targetAssessment
    );
    expect(restoredPatch.metadata?.nextQuestionDraft).toEqual({
      status: 'ready',
      marker: 'target-session',
    });
  });
});
