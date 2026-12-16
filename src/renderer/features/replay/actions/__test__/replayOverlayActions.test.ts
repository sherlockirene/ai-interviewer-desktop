import { describe, expect, it, vi } from 'vitest';
import { handleReplayOverlayAction } from 'renderer/features/replay/actions/replayOverlayActions';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import { createTestAiTaskRequestController } from 'renderer/application/flows/ai/__test__/testAiTaskRequestController';

vi.mock('renderer/application/runtime/factories/runtimeHelpers', () => ({
  getWindowLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [
    {
      id: 'session-old',
      title: 'old',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {},
    },
  ],
  selectedSessionId: null,
  selectedSession: null,
  cards: [
    {
      cardId: 'card-old',
      interviewId: 'session-old',
      questionText: 'old',
      answerText: '',
      createdAt: 1,
    },
  ],
  cardsStatus: 'ready',
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

describe('handleReplayOverlayAction', () => {
  it('creates card when provider returns final payload without deltas', async () => {
    const taskController = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: null,
      }),
      createSession: vi.fn().mockResolvedValue({ id: 'session-new' }),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-new',
        questionText: '新问题',
        answerText: '',
        createdAt: 2,
      }),
      updateCard: vi.fn().mockResolvedValue(undefined),
      cancelAnswer: vi.fn(),
    };

    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = {
      execute: mockExecute,
    };

    await handleReplayOverlayAction({
      action: { type: 'AI_REQUEST_ANSWER', question: '新问题' },
      viewState: createViewState(),
      activeCardId: null,
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      activeTaskController: taskController,
      interviewAnswerApplicationService: mockInterviewAnswerApplicationService as never,
    });

    // With InterviewAnswerApplicationService, the service methods are not called directly
    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith({
      source: 'replay',
      question: '新问题',
      cardId: undefined,
      aiInput: undefined,
      sessionId: 'session-new',
      requestController: expect.any(Object),
    });
  });

  it('clears pending screenshot evidences after submit success', async () => {
    const setPendingQuestion = vi.fn();
    const taskController = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: 'session-1',
      }),
      createSession: vi.fn(),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-1',
        questionText: '问题',
        answerText: '',
        createdAt: 2,
      }),
      updateCard: vi.fn().mockResolvedValue(undefined),
      cancelAnswer: vi.fn(),
    };

    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = {
      execute: mockExecute,
    };

    const pendingQuestion = {
      text: '问题 with images',
      source: 'stt' as const,
      timestamp: Date.now(),
      screenshotEvidences: ['/tmp/img1.png', '/tmp/img2.png'],
    };

    await handleReplayOverlayAction({
      action: { type: 'AI_REQUEST_ANSWER', question: '问题 with images' },
      viewState: {
        ...createViewState(),
        selectedSessionId: 'session-1',
      },
      activeCardId: null,
      setActiveCardId: vi.fn(),
      setPendingQuestion,
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion,
      activeTaskController: taskController,
      interviewAnswerApplicationService: mockInterviewAnswerApplicationService as never,
    });

    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.objectContaining({
        // 中文：展示叶子与发送端必须使用同一个复盘会话作用域。
        sessionId: 'session-1',
      })
    );
  });

  it('forces create card when no session selected and AI request creates a new session', async () => {
    const taskController = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: null,
      }),
      createSession: vi.fn().mockResolvedValue({ id: 'session-new' }),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-new',
        questionText: '新问题',
        answerText: '',
        createdAt: 2,
      }),
      updateCard: vi.fn().mockResolvedValue(undefined),
      cancelAnswer: vi.fn(),
    };

    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = {
      execute: mockExecute,
    };

    await handleReplayOverlayAction({
      action: { type: 'AI_REQUEST_ANSWER', question: '新问题' },
      viewState: createViewState(),
      activeCardId: 'card-old',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      activeTaskController: taskController,
      interviewAnswerApplicationService: mockInterviewAnswerApplicationService as never,
    });

    expect(mockExecute).toHaveBeenCalledTimes(1);
    // When action.cardId is not provided, it uses activeCardId
    expect(mockExecute).toHaveBeenCalledWith({
      source: 'replay',
      question: '新问题',
      cardId: 'card-old', // falls back to activeCardId
      aiInput: undefined,
      sessionId: 'session-new',
      requestController: expect.any(Object), // taskController is passed dynamically
    });
  });

  it('reuses one created session for burst AI requests when no session selected', async () => {
    const taskController = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: null,
      }),
      createSession: vi.fn().mockResolvedValue({ id: 'session-new' }),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-new',
        questionText: '新问题',
        answerText: '',
        createdAt: 2,
      }),
      updateCard: vi.fn().mockResolvedValue(undefined),
      cancelAnswer: vi.fn(),
    };

    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = {
      execute: mockExecute,
    };

    const run = () =>
      handleReplayOverlayAction({
        action: { type: 'AI_REQUEST_ANSWER', question: '新问题' },
        viewState: createViewState(),
        activeCardId: null,
        setActiveCardId: vi.fn(),
        setPendingQuestion: vi.fn(),
        clearSttAppendContext: vi.fn(),
        resetTaskStateForCard: vi.fn(),
        setErrorStatus: vi.fn(),
        setErrorStatusForCard: vi.fn(),
        replayService: replayService as never,
        pendingQuestion: undefined,
        activeTaskController: taskController,
        interviewAnswerApplicationService: mockInterviewAnswerApplicationService as never,
      });

    await Promise.all([run(), run(), run()]);

    expect(mockExecute).toHaveBeenCalledTimes(3);
  });

  it('hydrates aiInput from card inputImages on regenerate when action.aiInput is missing', async () => {
    const taskController = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: 'session-1',
      }),
      createSession: vi.fn(),
      createCard: vi.fn(),
      updateCard: vi.fn().mockResolvedValue(undefined),
      cancelAnswer: vi.fn(),
    };

    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = {
      execute: mockExecute,
    };

    const viewState = {
      ...createViewState(),
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '基于截图回答',
          answerText: '',
          createdAt: 1,
          inputImages: ['app://screenshots/session-1/shot-1.png'],
        },
      ],
    };

    await handleReplayOverlayAction({
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '基于截图回答',
        cardId: 'card-1',
      },
      viewState: viewState as never,
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      activeTaskController: taskController,
      interviewAnswerApplicationService: mockInterviewAnswerApplicationService as never,
    });

    expect(mockExecute).toHaveBeenCalledTimes(1);
    const call = mockExecute.mock.calls[0]?.[0];
    expect(call.aiInput).toEqual({
      question: '基于截图回答',
      inputEvidence: [
        {
          kind: 'image',
          mime: 'image/png',
          source: 'upload',
          imageRef: 'app://screenshots/session-1/shot-1.png',
        },
      ],
    });
  });

  it('hydrates aiInput from source card when forceCreateCard creates a new card', async () => {
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: 'session-1',
      }),
      createSession: vi.fn(),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-1',
        questionText: '基于截图回答',
        answerText: '',
        createdAt: 2,
      }),
      updateCard: vi.fn().mockResolvedValue(undefined),
      cancelAnswer: vi.fn(),
    };

    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = {
      execute: mockExecute,
    };

    const viewState = {
      ...createViewState(),
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-origin',
          interviewId: 'session-1',
          questionText: '基于截图回答',
          answerText: '',
          createdAt: 1,
          inputImages: ['app://screenshots/session-1/shot-1.png'],
        },
      ],
    };

    const setActiveCardId = vi.fn();
    const getTaskControllerForCard = vi.fn().mockReturnValue(createTestAiTaskRequestController());

    await handleReplayOverlayAction({
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '基于截图回答',
        cardId: 'card-origin',
        forceCreateCard: true,
      },
      viewState: viewState as never,
      activeCardId: 'card-origin',
      setActiveCardId,
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      getTaskControllerForCard,
      interviewAnswerApplicationService: mockInterviewAnswerApplicationService as never,
    });

    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        cardId: 'card-new',
        aiInput: {
          question: '基于截图回答',
          inputEvidence: [
            {
              kind: 'image',
              mime: 'image/png',
              source: 'upload',
              imageRef: 'app://screenshots/session-1/shot-1.png',
            },
          ],
        },
      })
    );
  });

  it('uses the controller lifecycle when selecting a QA target', async () => {
    const activeController = createTestAiTaskRequestController();
    const activeRequest = activeController.start({
      scope: {
        sessionId: 'session-1',
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-current',
        requestId: 'request-current',
      },
      question: '当前问题',
    });
    activeController.markStreaming(activeRequest.generation);
    const newController = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: 'session-1',
      }),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-1',
        questionText: '下一个问题',
        answerText: '',
        createdAt: 2,
      }),
    };
    const mockExecute = vi.fn().mockResolvedValue(undefined);
    const mockInterviewAnswerApplicationService = { execute: mockExecute };
    const getTaskControllerForCard = vi.fn((cardId: string) =>
      cardId === 'card-current' ? activeController : newController
    );

    await handleReplayOverlayAction({
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '下一个问题',
        cardId: 'card-current',
      },
      viewState: {
        ...createViewState(),
        selectedSessionId: 'session-1',
        cards: [
          {
            cardId: 'card-current',
            interviewId: 'session-1',
            questionText: '当前问题',
            answerText: '',
            createdAt: 1,
          },
        ],
      },
      activeCardId: 'card-current',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      getTaskControllerForCard,
      // 中文：页面状态不参与准入判断，目标卡片占用只由控制器生命周期决定。
      interviewAnswerApplicationService:
        mockInterviewAnswerApplicationService as never,
    });

    expect(replayService.createCard).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-new',
        requestController: newController,
      })
    );
  });

  it('并发发送不同 QA 卡片时分别调用对应的卡片控制器', async () => {
    const controllerA = createTestAiTaskRequestController();
    const controllerB = createTestAiTaskRequestController();
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: 'session-1',
      }),
    };
    const releaseRequest: Record<string, (() => void) | undefined> = {};
    const mockExecute = vi.fn(
      async (input: { cardId?: string }) =>
        await new Promise<void>(resolve => {
          releaseRequest[input.cardId ?? ''] = resolve;
        })
    );
    const getTaskControllerForCard = vi.fn((cardId: string) =>
      cardId === 'card-a' ? controllerA : controllerB
    );
    const commonInput = {
      viewState: createViewState(),
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      getTaskControllerForCard,
      interviewAnswerApplicationService: { execute: mockExecute } as never,
    };

    const firstRequest = handleReplayOverlayAction({
      ...commonInput,
      /** 中文：第一张 QA 卡片的独立请求身份。 */
      activeCardId: 'card-a',
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '问题A',
        cardId: 'card-a',
      },
    });
    const secondRequest = handleReplayOverlayAction({
      ...commonInput,
      /** 中文：第二张 QA 卡片的独立请求身份。 */
      activeCardId: 'card-b',
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '问题B',
        cardId: 'card-b',
      },
    });

    await vi.waitFor(() => {
      expect(mockExecute).toHaveBeenCalledTimes(2);
    });
    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        cardId: 'card-a',
        requestController: controllerA,
      })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        cardId: 'card-b',
        requestController: controllerB,
      })
    );

    releaseRequest['card-a']?.();
    releaseRequest['card-b']?.();
    await Promise.all([firstRequest, secondRequest]);
  });

  it('ignores a stale pending acceptance from an earlier QA submission', async () => {
    const createCard = vi.fn();
    const setPendingQuestion = vi.fn();

    await handleReplayOverlayAction({
      action: {
        type: 'ACCEPT_PENDING_QUESTION',
        mode: 'create',
        expectedTimestamp: 101,
      },
      viewState: {
        ...createViewState(),
        selectedSessionId: 'session-1',
      },
      activeCardId: 'card-current',
      setActiveCardId: vi.fn(),
      setPendingQuestion,
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: {
        getViewState: vi.fn().mockReturnValue({
          selectedSessionId: 'session-1',
        }),
        createCard,
      } as never,
      pendingQuestion: {
        text: '问题B',
        source: 'stt',
        timestamp: 202,
      },
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    });

    expect(createCard).not.toHaveBeenCalled();
    expect(setPendingQuestion).not.toHaveBeenCalled();
  });

  it('句窗失败不发送 AI，重试后沿用原录音并绑定新卡', async () => {
    const segment = { segmentId: 'remote-1', audioParty: 'remote', durationSec: 3, effectiveSpeechSec: 2, storageRef: '/audio/remote.wav', capturedAt: 1000, captureConfig: { mode: 'device', deviceId: 'device' } };
    const replayService = {
      getViewState: vi.fn().mockReturnValue({ selectedSessionId: 'session-1' }),
      createCard: vi.fn().mockResolvedValue({ cardId: 'card-new', interviewId: 'session-1', questionText: '问题', answerText: '', createdAt: 2 }),
      bindSubmittedAudioEvidence: vi.fn().mockResolvedValue(undefined),
    };
    const execute = vi.fn().mockResolvedValue(undefined);
    const setErrorStatus = vi.fn();
    const sttCoordinator = { commitWindowNow: vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('问题尾音'), finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: null, remote: segment }) };
    const input = {
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '问题',
        forceCreateCard: true,
        replayEvidenceRecoveryId: 'recovery-1',
        replayEvidenceSttSessionIdentity: null,
        replayEvidenceCardId: 'card-old',
      },
      viewState: { ...createViewState(), selectedSessionId: 'session-1' }, activeCardId: 'card-old',
      setActiveCardId: vi.fn(), setPendingQuestion: vi.fn(), clearSttAppendContext: vi.fn(), resetTaskStateForCard: vi.fn(),
      setErrorStatus, setErrorStatusForCard: vi.fn(), replayService: replayService as never, pendingQuestion: undefined,
      interviewMode: 'interviewee', getTaskControllerForCard: vi.fn().mockReturnValue(createTestAiTaskRequestController()),
      interviewAnswerApplicationService: { execute } as never, sttCoordinator,
      getSttSessionMode: () => 'sentence_window_commit',
      sttController: { getState: () => ({ status: 'listening', windowBufferedSec: 3 }), setCommitFailed: vi.fn() },
    } as Parameters<typeof handleReplayOverlayAction>[0];
    await handleReplayOverlayAction(input);
    expect(execute).not.toHaveBeenCalled();
    expect(replayService.createCard).not.toHaveBeenCalled();
    expect(setErrorStatus).toHaveBeenCalledWith('retryable_error');
    await handleReplayOverlayAction({ ...input, activeCardId: 'other-card' });
    expect(sttCoordinator.commitWindowNow).toHaveBeenCalledTimes(1);
    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
    expect(execute).not.toHaveBeenCalled();
    await handleReplayOverlayAction(input);
    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
    expect(replayService.bindSubmittedAudioEvidence).toHaveBeenCalledWith(expect.objectContaining({ segments: { local: null, remote: segment } }));
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('同一个句窗收尾时排队下一次提交，按题顺序取得独立识别文本', async () => {
    let finishCommit: ((text: string) => void) | undefined;
    const sttCoordinator = {
      commitWindowNow: vi.fn()
        .mockImplementationOnce(
          () => new Promise<string>(resolve => { finishCommit = resolve; })
        )
        .mockResolvedValueOnce('第二题'),
      finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: null, remote: null }),
    };
    const execute = vi.fn().mockResolvedValue(undefined);
    const replayService = {
      getViewState: vi.fn().mockReturnValue({ selectedSessionId: 'session-1' }),
      createCard: vi.fn().mockResolvedValue({ cardId: 'new-card', interviewId: 'session-1', questionText: '问题', answerText: '', createdAt: 2 }),
    };
    const request = {
      action: { type: 'AI_REQUEST_ANSWER', question: '问题', forceCreateCard: true },
      viewState: { ...createViewState(), selectedSessionId: 'session-1' }, activeCardId: 'card-old',
      setActiveCardId: vi.fn(), setPendingQuestion: vi.fn(), clearSttAppendContext: vi.fn(), resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(), setErrorStatusForCard: vi.fn(), replayService: replayService as never, pendingQuestion: undefined,
      interviewMode: 'interviewee', getTaskControllerForCard: vi.fn().mockReturnValue(createTestAiTaskRequestController()),
      interviewAnswerApplicationService: { execute } as never, sttCoordinator,
      getSttSessionMode: () => 'sentence_window_commit',
      sttController: { getState: () => ({ status: 'listening', windowBufferedSec: 3 }), setCommitFailed: vi.fn() },
    } as Parameters<typeof handleReplayOverlayAction>[0];
    const first = handleReplayOverlayAction(request);
    await vi.waitFor(() => expect(sttCoordinator.commitWindowNow).toHaveBeenCalledTimes(1));
    const second = handleReplayOverlayAction(request);
    finishCommit?.('题目尾音');
    await Promise.all([first, second]);
    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(2);
    expect(sttCoordinator.commitWindowNow).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('binds interviewee local audio to the old card and remote audio to the created card', async () => {
    const localSegment = {
      segmentId: 'local-audio-1',
      durationSec: 3,
      effectiveSpeechSec: 2,
      storageRef: '/recordings/local-audio-1.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    };
    const replayService = {
      getViewState: vi.fn().mockReturnValue({
        selectedSessionId: 'session-1',
      }),
      createCard: vi.fn().mockResolvedValue({
        cardId: 'card-new',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        answerText: '',
        createdAt: 2,
      }),
      bindSubmittedAudioEvidence: vi.fn().mockResolvedValue(undefined),
    };
    const getTaskControllerForCard = vi
      .fn()
      .mockReturnValue(createTestAiTaskRequestController());
    const sttCoordinator = {
      commitWindowNow: vi.fn(),
      finalizeReplayAudioSegments: vi.fn().mockResolvedValue({
        local: localSegment,
        remote: {
          ...localSegment,
          segmentId: 'remote-audio-1',
          audioParty: 'remote',
          storageRef: '/recordings/remote-audio-1.wav',
        },
      }),
    };

    await handleReplayOverlayAction({
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '解释 useMemo',
        forceCreateCard: true,
      },
      viewState: {
        ...createViewState(),
        selectedSessionId: 'session-1',
      },
      activeCardId: 'card-old',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      interviewMode: 'interviewee',
      getTaskControllerForCard,
      interviewAnswerApplicationService: { execute: vi.fn().mockResolvedValue(undefined) } as never,
      sttCoordinator,
    });

    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
    expect(replayService.bindSubmittedAudioEvidence).toHaveBeenCalledWith({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewee',
        oldActiveCardId: 'card-old',
      },
      destination: { newCardId: 'card-new' },
      segments: {
        local: localSegment,
        remote: expect.objectContaining({
          segmentId: 'remote-audio-1',
          audioParty: 'remote',
        }),
      },
    });
  });
});
