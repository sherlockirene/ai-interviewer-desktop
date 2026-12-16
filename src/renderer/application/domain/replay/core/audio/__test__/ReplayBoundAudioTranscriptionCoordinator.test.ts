import type {
  InterviewCard,
  InterviewCardUpdate,
} from 'shared/interview-replay/types';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttFileTranscriptionSession } from 'shared/stt/fileTranscription';
import { describe, expect, it, vi } from 'vitest';

import type {
  AudioBindingSlot,
  BoundAudioTranscriptionState,
} from '../../../audioBindings';
import * as replayCore from '../../index';

const LOCAL_STT_ROUTE: SttCapabilityRoute = Object.freeze({
  /** 中文：测试路由固定属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：测试使用 macOS 本地语音能力。 */
  providerId: 'macos',
  /** 中文：测试使用 macOS 原生 STT 服务。 */
  serviceId: 'macos-native',
  /** 中文：macOS 服务采用本地会话执行形态。 */
  executionKind: 'local_session',
  /** 中文：复盘绑定音频测试消费保存的录音来源。 */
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

type CoordinatorInput = {
  /** 当前会话 ID。 */
  sessionId: string;
  /** 目标卡片 ID。 */
  cardId: string;
  /** 问题或回答音频槽位。 */
  slot: AudioBindingSlot;
  /** 单片任务的音频片段 ID。 */
  segmentId: string;
};

type CoordinatorContract = {
  transcribeSegment: (input: CoordinatorInput) => Promise<void>;
  retranscribeSegment: (input: CoordinatorInput) => Promise<void>;
  transcribePendingInSlot: (
    /** 批量转写的会话、卡片和槽位。 */
    input: Omit<CoordinatorInput, 'segmentId'>
  ) => Promise<void>;
  /** 按会话取消正在执行的文件转写。 */
  cancel: (sessionId?: string) => void;
  getState: () => BoundAudioTranscriptionState;
  completeMissingText: (
    /** 整轮处理传入的分页外完整卡片快照。 */
    input: {
      sessionId: string;
      card: Pick<InterviewCard, 'cardId' | 'questionText' | 'metadata'>;
    }
  ) => Promise<void>;
};

type CoordinatorConstructor = new (deps: {
  /** 可选文件转写 provider 配置。 */
  transcription?: {
    sttFacade: {
      transcribeBoundAudio: (
        /** 已冻结的文件转写请求。 */
        input: {
          requestId: string;
          storageRef: string;
          providerId: 'macos';
          /** 中文：本次文件任务启动时冻结的完整 STT 路由。 */
          route?: SttCapabilityRoute;
        }
      ) => SttFileTranscriptionSession;
    };
    getSttStatus: () => 'idle';
    getRoute: () => SttCapabilityRoute | null;
    getListenConfig: () => undefined;
  };
  /** 读取当前分页内卡片。 */
  getVisibleCard: (sessionId: string, cardId: string) => InterviewCard | undefined;
  /** 持久化音频产生的卡片补丁。 */
  persistCardUpdate: (
    sessionId: string,
    cardId: string,
    patch: InterviewCardUpdate
  ) => Promise<void>;
  /** 将问题文本同步到既有 stale 传播入口。 */
  synchronizeQuestionText: (
    sessionId: string,
    cardId: string,
    text: string
  ) => Promise<void>;
  /** 将回答文本同步到既有 stale 传播入口。 */
  synchronizeCandidateAnswer: (
    sessionId: string,
    cardId: string,
    text: string
  ) => Promise<void>;
  /** 将脱敏任务状态发布到 Replay ViewState。 */
  publishState: (state: BoundAudioTranscriptionState) => void;
  /** 整轮流程是否已请求取消。 */
  isCancellationRequested: () => boolean;
}) => CoordinatorContract;

const resolveCoordinator = (): CoordinatorConstructor => {
  const candidate = (replayCore as Record<string, unknown>)[
    'ReplayBoundAudioTranscriptionCoordinator'
  ];
  expect(candidate).toBeTypeOf('function');
  return candidate as CoordinatorConstructor;
};

describe('ReplayBoundAudioTranscriptionCoordinator', () => {
  it('owns provider execution, card persistence and view-state publication', async () => {
    const Coordinator = resolveCoordinator();
    let card: InterviewCard = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '问题',
      createdAt: 1,
      metadata: {
        audioBindings: {
          questionSource: [],
          candidateAnswerSource: [
            {
              segmentId: 'answer-1',
              audioParty: 'local',
              semanticRole: 'candidate_answer_source',
              durationSec: 3,
              effectiveSpeechSec: 2,
              storageRef: '/recordings/answer.wav',
              capturedAt: 1,
              boundAt: 2,
              captureConfig: {},
            },
          ],
        },
      },
    };
    const publishState = vi.fn();
    const transcribeBoundAudio = vi.fn(request => ({
      result: Promise.resolve({ requestId: request.requestId, text: '回答文本' }),
      cancel: vi.fn(),
    }));
    const synchronizeCandidateAnswer = vi.fn().mockResolvedValue(undefined);
    const coordinator = new Coordinator({
      transcription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => undefined,
      },
      getVisibleCard: () => card,
      persistCardUpdate: async (_sessionId, _cardId, patch) => {
        card = { ...card, ...patch, metadata: patch.metadata ?? card.metadata };
      },
      synchronizeQuestionText: vi.fn().mockResolvedValue(undefined),
      synchronizeCandidateAnswer,
      publishState,
      isCancellationRequested: () => false,
    });

    await coordinator.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'answer-1',
    });

    expect(transcribeBoundAudio).toHaveBeenCalledOnce();
    expect(card.metadata?.candidateAnswerText).toBe('回答文本');
    expect(synchronizeCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '回答文本'
    );
    expect(publishState).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'transcribing', segmentId: 'answer-1' })
    );
    expect(coordinator.getState().status).toBe('idle');
  });

  it('transcribes missing text for a card outside the visible page', async () => {
    const Coordinator = resolveCoordinator();
    const synchronizeQuestionText = vi.fn().mockResolvedValue(undefined);
    const transcribeBoundAudio = vi.fn(request => ({
      result: Promise.resolve({
        requestId: request.requestId,
        text: '分页外问题文本',
      }),
      cancel: vi.fn(),
    }));
    const coordinator = new Coordinator({
      transcription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => undefined,
      },
      getVisibleCard: () => undefined,
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      synchronizeQuestionText,
      synchronizeCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      publishState: vi.fn(),
      isCancellationRequested: () => false,
    });

    await coordinator.completeMissingText({
      sessionId: 'session-1',
      card: {
        cardId: 'offscreen-card',
        questionText: '',
        metadata: {
          audioBindings: {
            questionSource: [
              {
                segmentId: 'question-1',
                audioParty: 'remote',
                semanticRole: 'question_source',
                durationSec: 3,
                effectiveSpeechSec: 2,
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
    });

    expect(transcribeBoundAudio).toHaveBeenCalledWith(
      expect.objectContaining({ storageRef: '/recordings/question.wav' })
    );
    expect(synchronizeQuestionText).toHaveBeenCalledWith(
      'session-1',
      'offscreen-card',
      '分页外问题文本'
    );
  });

  it('skips bound audio when question and candidate answer text already exist', async () => {
    const Coordinator = resolveCoordinator();
    const transcribeBoundAudio = vi.fn(request => ({
      result: Promise.resolve({ requestId: request.requestId, text: '不应使用' }),
      cancel: vi.fn(),
    }));
    const coordinator = new Coordinator({
      transcription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => undefined,
      },
      getVisibleCard: () => undefined,
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      synchronizeQuestionText: vi.fn().mockResolvedValue(undefined),
      synchronizeCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      publishState: vi.fn(),
      isCancellationRequested: () => false,
    });

    await coordinator.completeMissingText({
      sessionId: 'session-1',
      card: {
        cardId: 'complete-card',
        questionText: '已有问题',
        metadata: {
          candidateAnswerText: '已有回答',
          audioBindings: {
            questionSource: [
              {
                segmentId: 'question-1',
                audioParty: 'remote',
                semanticRole: 'question_source',
                durationSec: 3,
                effectiveSpeechSec: 2,
                storageRef: '/recordings/question.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
            candidateAnswerSource: [
              {
                segmentId: 'answer-1',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                durationSec: 3,
                effectiveSpeechSec: 2,
                storageRef: '/recordings/answer.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
              },
            ],
          },
        },
      },
    });

    expect(transcribeBoundAudio).not.toHaveBeenCalled();
  });

  it('restores deleted question and answer from ready transcription without calling provider', async () => {
    const Coordinator = resolveCoordinator();
    const transcribeBoundAudio = vi.fn();
    const synchronizeQuestionText = vi.fn().mockResolvedValue(undefined);
    const synchronizeCandidateAnswer = vi.fn().mockResolvedValue(undefined);
    const coordinator = new Coordinator({
      transcription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => undefined,
      },
      getVisibleCard: () => undefined,
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      synchronizeQuestionText,
      synchronizeCandidateAnswer,
      publishState: vi.fn(),
      isCancellationRequested: () => false,
    });

    await coordinator.completeMissingText({
      sessionId: 'session-1',
      card: {
        cardId: 'deleted-text-card',
        questionText: '   ',
        metadata: {
          candidateAnswerText: '',
          audioBindings: {
            questionSource: [
              {
                segmentId: 'question-ready',
                audioParty: 'remote',
                semanticRole: 'question_source',
                durationSec: 3,
                effectiveSpeechSec: 2,
                storageRef: '/recordings/question.wav',
                capturedAt: 1,
                boundAt: 2,
                captureConfig: {},
                transcription: {
                  status: 'ready',
                  providerId: 'macos',
                  text: '恢复的问题',
                  completedAt: 3,
                  textAppliedAt: 4,
                },
              },
            ],
            candidateAnswerSource: [
              {
                segmentId: 'answer-ready',
                audioParty: 'local',
                semanticRole: 'candidate_answer_source',
                durationSec: 4,
                effectiveSpeechSec: 3,
                storageRef: '/recordings/answer.wav',
                capturedAt: 5,
                boundAt: 6,
                captureConfig: {},
                transcription: {
                  status: 'ready',
                  providerId: 'macos',
                  text: '恢复的回答',
                  completedAt: 7,
                  textAppliedAt: 8,
                },
              },
            ],
          },
        },
      },
    });

    expect(transcribeBoundAudio).not.toHaveBeenCalled();
    expect(synchronizeQuestionText).toHaveBeenCalledWith(
      'session-1',
      'deleted-text-card',
      '恢复的问题'
    );
    expect(synchronizeCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'deleted-text-card',
      '恢复的回答'
    );
  });

  it('只转发目标会话的音频取消请求', async () => {
    const Coordinator = resolveCoordinator();
    const card: InterviewCard = {
      cardId: 'cancel-card',
      interviewId: 'session-1',
      questionText: '问题',
      createdAt: 1,
      metadata: {
        audioBindings: {
          questionSource: [],
          candidateAnswerSource: [
            {
              segmentId: 'answer-1',
              audioParty: 'local',
              semanticRole: 'candidate_answer_source',
              durationSec: 3,
              effectiveSpeechSec: 2,
              storageRef: '/recordings/answer.wav',
              capturedAt: 1,
              boundAt: 2,
              captureConfig: {},
            },
          ],
        },
      },
    };
    let resolveResult:
      | ((value: { requestId: string; text: string }) => void)
      | undefined;
    const cancel = vi.fn();
    const transcribeBoundAudio = vi.fn(() => ({
      result: new Promise<{ requestId: string; text: string }>(resolve => {
        resolveResult = resolve;
      }),
      cancel,
    }));
    const coordinator = new Coordinator({
      transcription: {
        sttFacade: { transcribeBoundAudio },
        getSttStatus: () => 'idle',
        getRoute: () => LOCAL_STT_ROUTE,
        getListenConfig: () => undefined,
      },
      getVisibleCard: () => card,
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      synchronizeQuestionText: vi.fn().mockResolvedValue(undefined),
      synchronizeCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      publishState: vi.fn(),
      isCancellationRequested: () => false,
    });

    const operation = coordinator.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'cancel-card',
      slot: 'candidateAnswerSource',
      segmentId: 'answer-1',
    });
    await vi.waitFor(() => {
      expect(transcribeBoundAudio).toHaveBeenCalledOnce();
    });

    // 中文：协调器必须保留目标会话，不能把取消广播给另一会话的任务。
    coordinator.cancel('session-2');
    expect(cancel).not.toHaveBeenCalled();

    resolveResult?.({ requestId: 'request-answer-1', text: '完成文本' });
    await operation;
  });
});
