import { describe, expect, it, vi } from 'vitest';
import { InterviewReplayService } from '../core/facade/InterviewReplayService';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';

const LOCAL_STT_ROUTE: SttCapabilityRoute = Object.freeze({
  /** 中文：测试路由固定属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：测试使用 macOS 本地语音能力。 */
  providerId: 'macos',
  /** 中文：测试使用 macOS 原生 STT 服务。 */
  serviceId: 'macos-native',
  /** 中文：macOS 服务采用本地会话执行形态。 */
  executionKind: 'local_session',
  /** 中文：复盘音频绑定测试消费保存的录音来源。 */
  audioSource: 'recording',
  /** 中文：本地能力不进入云端计费链。 */
  source: 'local',
  /** 中文：测试使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：macOS 本地能力没有模型。 */
  model: null,
  /** 中文：测试使用的稳定选择身份。 */
  selectionKey: 'stt:macos:local:',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
});

const createReplayFacadeMock = (): InterviewReplayFacade => ({
  listSessions: vi.fn().mockResolvedValue([]),
  countSessions: vi.fn().mockResolvedValue(0),
  getSession: vi.fn().mockResolvedValue({
    id: 'session-1',
    title: '测试面试',
    description: '',
    interviewer: '',
    startedAt: 1,
    endedAt: null,
    tags: [],
    metadata: {},
  }),
  upsertSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn(),
  listCardsLite: vi.fn().mockResolvedValue([
    {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释 useMemo',
      createdAt: 1,
      metadata: { existing: true },
    },
  ]),
  listFullCardsForExport: vi.fn().mockResolvedValue([]),
  getCardDetail: vi.fn().mockResolvedValue(null),
  upsertCard: vi.fn(),
  updateCard: vi.fn(async (interviewId, cardId, patch) => ({
    cardId,
    interviewId,
    questionText: '解释 useMemo',
    createdAt: 1,
    ...patch,
  })),
  deleteCard: vi.fn(),
  countCards: vi.fn().mockResolvedValue(1),
});

const createLocalSegmentInput = () => ({
  segmentId: 'local-segment-1',
  durationSec: 12,
  effectiveSpeechSec: 8,
  storageRef: 'audio://local-segment-1',
  capturedAt: 100,
  captureConfig: {
    vadEngine: 'silero',
    vadCompactEnabled: true,
    trackProfile: 'sentence_window_commit',
  },
});

describe('InterviewReplayService local audio binding', () => {
  it('publishes bound audio transcription state through replay view state', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listCardsLite).mockResolvedValueOnce([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [
              {
                segmentId: 'answer-1',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                durationSec: 4,
                effectiveSpeechSec: 3,
                storageRef: '/recordings/answer.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
          },
        },
      },
    ]);
    let resolveResult:
      | ((value: { requestId: string; text: string }) => void)
      | undefined;
    const transcribeBoundAudio = vi.fn(request => ({
      result: new Promise<{ requestId: string; text: string }>(resolve => {
        resolveResult = resolve;
      }),
      cancel: vi.fn(),
    }));
    const service = new InterviewReplayService({
      facade,
      boundAudioTranscription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => ({ language: 'zh-CN' }),
      },
    });
    await service.selectSession('session-1');

    const operation = service.transcribeBoundAudioSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'answer-1',
    });
    await vi.waitFor(() => {
      expect(
        (
          service.getViewState() as ReturnType<
            typeof service.getViewState
          > & {
            /** UI 可订阅的绑定音频转写任务状态。 */
            boundAudioTranscription?: { status: string; segmentId?: string };
          }
        ).boundAudioTranscription
      ).toEqual(
        expect.objectContaining({
          status: 'transcribing',
          segmentId: 'answer-1',
        })
      );
    });

    resolveResult?.({ requestId: 'request-answer-1', text: '回答' });
    await operation;

    expect(
      (
        service.getViewState() as ReturnType<typeof service.getViewState> & {
          /** UI 可订阅的绑定音频转写任务状态。 */
          boundAudioTranscription?: { status: string };
        }
      ).boundAudioTranscription?.status
    ).toBe('idle');
  });

  it('delegates one bound segment to the cancellable transcription service', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listCardsLite).mockResolvedValueOnce([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [
              {
                segmentId: 'answer-1',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                durationSec: 4,
                effectiveSpeechSec: 3,
                storageRef: '/recordings/answer.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
          },
        },
      },
    ]);
    const cancel = vi.fn();
    const transcribeBoundAudio = vi.fn(request => ({
      result: Promise.resolve({
        requestId: request.requestId,
        text: '候选人回答',
      }),
      cancel,
    }));
    const service = new InterviewReplayService({
      facade,
      boundAudioTranscription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => ({ language: 'zh-CN' }),
      },
    });
    await service.selectSession('session-1');

    await service.transcribeBoundAudioSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'answer-1',
    });

    expect(transcribeBoundAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        storageRef: '/recordings/answer.wav',
        /** 中文：Provider 与来源统一从冻结路由读取。 */
        route: expect.objectContaining({
          providerId: 'macos',
          source: 'local',
        }),
      })
    );
    expect(service.getBoundAudioTranscriptionState().status).toBe('idle');
  });

  it('writes a manually transcribed answer segment into the visible answer field', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listCardsLite).mockResolvedValueOnce([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '已有回答',
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [
              {
                segmentId: 'answer-1',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                durationSec: 4,
                effectiveSpeechSec: 3,
                storageRef: '/recordings/answer.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
          },
        },
      },
    ]);
    const transcribeBoundAudio = vi.fn(request => ({
      result: Promise.resolve({
        requestId: request.requestId,
        text: '新增回答',
      }),
      cancel: vi.fn(),
    }));
    const service = new InterviewReplayService({
      facade,
      boundAudioTranscription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => ({ language: 'zh-CN' }),
      },
    });
    await service.selectSession('session-1');

    await service.transcribeBoundAudioSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'answer-1',
    });

    expect(
      service.getViewState().cards[0]?.metadata?.candidateAnswerText
    ).toBe('已有回答\n新增回答');
  });

  it('retranscribes a ready segment only through the explicit facade entry', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listCardsLite).mockResolvedValueOnce([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '旧转写',
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [
              {
                segmentId: 'answer-1',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                durationSec: 4,
                effectiveSpeechSec: 3,
                storageRef: '/recordings/answer.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
                transcription: {
                  status: 'ready',
                  providerId: 'macos',
                  text: '旧转写',
                  textAppliedAt: 100,
                },
              },
            ],
          },
        },
      },
    ]);
    const transcribeBoundAudio = vi.fn(request => ({
      result: Promise.resolve({
        requestId: request.requestId,
        text: '新转写',
      }),
      cancel: vi.fn(),
    }));
    const service = new InterviewReplayService({
      facade,
      boundAudioTranscription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => ({ language: 'zh-CN' }),
      },
    });
    await service.selectSession('session-1');

    await service.retranscribeBoundAudioSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'answer-1',
    });

    expect(transcribeBoundAudio).toHaveBeenCalledOnce();
    expect(
      service.getViewState().cards[0]?.metadata?.candidateAnswerText
    ).toBe('新转写');
  });

  it('binds remote audio through the neutral replay facade entry', async () => {
    const facade = createReplayFacadeMock();
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    const result = await service.bindAudioSegment({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode: 'interviewee',
      segment: {
        ...createLocalSegmentInput(),
        segmentId: 'remote-segment-1',
        audioParty: 'remote',
      },
      now: 120,
    });

    expect(result).toEqual({
      kind: 'bound',
      cardId: 'card-1',
      slot: 'questionSource',
      semanticRole: 'question_source',
    });
  });

  it('binds interviewee local audio to candidate answer source', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释 useMemo',
      createdAt: 1,
      metadata: {},
    });
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    const result = await service.bindLocalAudioSegment({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode: 'interviewee',
      segment: createLocalSegmentInput(),
      now: 120,
    });

    expect(result).toEqual({
      kind: 'bound',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      semanticRole: 'candidate_answer_source',
    });
    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          existing: true,
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [
              expect.objectContaining({
                segmentId: 'local-segment-1',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                boundAt: 120,
              }),
            ],
          },
        }),
      })
    );
  });

  it('binds interviewer local audio to question source', async () => {
    const facade = createReplayFacadeMock();
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    const result = await service.bindLocalAudioSegment({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode: 'interviewer',
      segment: createLocalSegmentInput(),
      now: 120,
    });

    expect(result).toEqual({
      kind: 'bound',
      cardId: 'card-1',
      slot: 'questionSource',
      semanticRole: 'question_source',
    });
    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          audioBindings: expect.objectContaining({
            questionSource: [
              expect.objectContaining({
                audioParty: 'local',
                semanticRole: 'question_source',
              }),
            ],
          }),
        }),
      })
    );
  });

  it('does not bind local audio when active card is missing', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateSession).mockResolvedValue({
      id: 'session-1',
      title: '测试面试',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {
        unboundAudioSegments: [
          {
            segmentId: 'local-segment-1',
            audioParty: 'local',
            semanticRole: 'candidate_answer_source',
          },
        ],
      },
    });
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    const result = await service.bindLocalAudioSegment({
      sessionId: 'session-1',
      activeCardId: null,
      mode: 'interviewee',
      segment: createLocalSegmentInput(),
      now: 120,
    });

    expect(result).toEqual({
      kind: 'unbound',
      reason: 'missing_active_card',
      semanticRole: 'candidate_answer_source',
    });
    expect(facade.updateCard).not.toHaveBeenCalled();
    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          unboundAudioSegments: [
            expect.objectContaining({
              segmentId: 'local-segment-1',
              semanticRole: 'candidate_answer_source',
            }),
          ],
        }),
      })
    );
  });

  it('rebinds an unbound audio segment to a selected card and removes it from the session', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.getSession).mockResolvedValueOnce({
      id: 'session-1',
      title: '测试面试',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {
        keep: true,
        unboundAudioSegments: [
          {
            segmentId: 'local-segment-1',
            audioParty: 'local',
            semanticRole: 'candidate_answer_source',
            reason: 'missing_active_card',
            durationSec: 12,
            effectiveSpeechSec: 8,
            storageRef: 'audio://local-segment-1',
            capturedAt: 100,
            unboundAt: 110,
            captureConfig: { trackProfile: 'sentence_window_commit' },
          },
        ],
      },
    });
    vi.mocked(facade.updateSession).mockResolvedValue({
      id: 'session-1',
      title: '测试面试',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: { keep: true, unboundAudioSegments: [] },
    });
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    const result = await service.rebindUnboundAudioSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      segmentId: 'local-segment-1',
      now: 120,
    });

    expect(result).toEqual({
      kind: 'bound',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      semanticRole: 'candidate_answer_source',
    });
    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          audioBindings: expect.objectContaining({
            candidateAnswerSource: [
              expect.objectContaining({
                segmentId: 'local-segment-1',
                boundAt: 120,
              }),
            ],
          }),
        }),
      })
    );
    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: {
          keep: true,
          unboundAudioSegments: [],
        },
      })
    );
  });

  it('deletes one bound audio segment from the active card metadata', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listCardsLite).mockResolvedValueOnce([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          existing: true,
          audioBindings: {
            questionSource: [
              {
                segmentId: 'question-1',
                audioParty: 'local',
                semanticRole: 'question_source',
                durationSec: 4,
                effectiveSpeechSec: 3,
                storageRef: '/recordings/question.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
            candidateAnswerSource: [],
          },
        },
      },
    ]);
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    await service.deleteAudioBindingSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'questionSource',
      segmentId: 'question-1',
    });

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          existing: true,
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [],
          },
        }),
      })
    );
  });

  it('deletes one unbound audio segment from session metadata', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.getSession).mockResolvedValueOnce({
      id: 'session-1',
      title: '测试面试',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {
        keep: true,
        unboundAudioSegments: [
          {
            segmentId: 'unbound-1',
            audioParty: 'remote',
            semanticRole: 'candidate_answer_source',
            reason: 'missing_active_card',
            durationSec: 4,
            effectiveSpeechSec: 3,
            storageRef: '/recordings/unbound.wav',
            capturedAt: 1,
            unboundAt: 2,
            captureConfig: {},
          },
        ],
      },
    });
    vi.mocked(facade.updateSession).mockResolvedValue({
      id: 'session-1',
      title: '测试面试',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: { keep: true, unboundAudioSegments: [] },
    });
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');

    await service.deleteUnboundAudioSegment({
      sessionId: 'session-1',
      segmentId: 'unbound-1',
    });

    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: {
          keep: true,
          unboundAudioSegments: [],
        },
      })
    );
  });
});
