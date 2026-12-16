// BoundAudioTranscriptionService 的领域排序、持久化和取消测试。
import type { InterviewCard, InterviewCardUpdate } from 'shared/interview-replay/types';
import type { SttFileTranscriptionSession } from 'shared/stt/fileTranscription';
import {
  STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT,
  type SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import { describe, expect, it, vi } from 'vitest';

import type { AudioBindingSegment } from '../../audioBindings';
import {
  BoundAudioTranscriptionService,
  type BoundAudioTranscriptionServiceDeps,
} from '../BoundAudioTranscriptionService';

const createSegment = (
  /** 测试片段 ID。 */
  segmentId: string,
  /** 用于验证稳定排序的捕获时间。 */
  capturedAt: number,
  /** 可选既有转写状态。 */
  transcription?: AudioBindingSegment['transcription']
): AudioBindingSegment => ({
  segmentId,
  audioParty: 'local',
  semanticRole: 'candidate_answer_source',
  durationSec: 4,
  effectiveSpeechSec: 3,
  storageRef: `/recordings/${segmentId}.wav`,
  capturedAt,
  boundAt: capturedAt + 1,
  captureConfig: { mode: 'device' },
  ...(transcription ? { transcription } : {}),
});

const createRoute = (
  /** 中文：本次测试任务启动时冻结的 Provider。 */
  providerId: 'macos' | 'openai' | 'tencent-asr'
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：设置层解析出的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'macos'
        ? 'macos-native'
        : providerId === 'openai'
          ? 'openai-window'
          : 'tencent-sentence',
    /** 中文：本地服务使用会话形态，云端测试服务使用单次形态。 */
    executionKind: providerId === 'macos' ? 'local_session' : 'unary',
    /** 中文：绑定音频测试的输入来源统一冻结为保存录音。 */
    audioSource: 'recording',
    /** 中文：本地 Provider 使用 local 来源，云端测试使用 BYOK。 */
    source: providerId === 'macos' ? ('local' as const) : ('byok' as const),
    /** 中文：Tencent 使用句窗模式，其余测试使用连续窗口模式。 */
    mode: providerId === 'tencent-asr' ? 'sentence_window_commit' : 'continuous_stream',
    /** 中文：本地能力没有模型，云端测试使用固定模型。 */
    model: providerId === 'macos' ? null : 'test-model',
    /** 中文：测试任务的稳定路由选择身份。 */
    selectionKey: `stt:${providerId}`,
    /** 中文：测试不模拟设置阶段自动降级。 */
    fallbackReason: null,
  });

const createHarness = (input?: {
  /** 问题区初始文本。 */
  questionText?: string;
  /** 候选人回答的初始文本。 */
  candidateAnswerText?: string;
  /** 问题来源初始音频片段。 */
  questionSegments?: AudioBindingSegment[];
  /** 初始音频片段。 */
  segments?: AudioBindingSegment[];
}) => {
  let card: InterviewCard = {
    cardId: 'card-1',
    interviewId: 'session-1',
    questionText: input?.questionText ?? '问题',
    createdAt: 1,
    metadata: {
      ...(input?.candidateAnswerText === undefined
        ? {}
        : { candidateAnswerText: input.candidateAnswerText }),
      audioBindings: {
        questionSource: input?.questionSegments ?? [],
        candidateAnswerSource: input?.segments ?? [createSegment('s1', 1)],
      },
    },
  };
  const updateCard = vi.fn(
    async (
      /** 会话 ID。 */
      _sessionId: string,
      /** 卡片 ID。 */
      _cardId: string,
      /** 持久化补丁。 */
      patch: InterviewCardUpdate
    ) => {
      card = {
        ...card,
        ...patch,
        metadata: patch.metadata ?? card.metadata,
      };
    }
  );
  const transcribeBoundAudio = vi.fn(
    (request): SttFileTranscriptionSession => ({
      result: Promise.resolve({
        requestId: request.requestId,
        text: `文本-${request.storageRef.split('/').at(-1)?.replace('.wav', '')}`,
      }),
      cancel: vi.fn(),
    })
  );
  const onTextSynchronized = vi.fn().mockResolvedValue(undefined);
  const onStateChange = vi.fn();
  const getRoute = vi.fn(() => createRoute('macos'));
  const deps: BoundAudioTranscriptionServiceDeps = {
    getCard: () => card,
    updateCard,
    getSttStatus: () => 'idle',
    getRoute,
    getListenConfig: () => ({ language: 'zh-CN' }),
    transcribeBoundAudio,
    now: () => 200,
    nextRequestId: segmentId => `request-${segmentId}`,
    onTextSynchronized,
  };
  Object.assign(deps, { onStateChange });
  const service = new BoundAudioTranscriptionService(deps);
  return {
    service,
    updateCard,
    transcribeBoundAudio,
    onTextSynchronized,
    onStateChange,
    getRoute,
    getCard: () => card,
  };
};

describe('BoundAudioTranscriptionService', () => {
  it('freezes one route for every segment in a batch transcription', async () => {
    const harness = createHarness({
      segments: [createSegment('s1', 1), createSegment('s2', 2)],
    });
    const initialRoute = createRoute('macos');
    const changedRoute = createRoute('tencent-asr');
    let currentRoute: SttCapabilityRoute = initialRoute;
    harness.getRoute.mockImplementation(() => currentRoute);

    // 中文：模拟第一个 Provider 请求期间设置切换；同一批次不得改用新路由。
    harness.transcribeBoundAudio.mockImplementation(request => {
      currentRoute = changedRoute;
      return {
        result: Promise.resolve({
          requestId: request.requestId,
          text: `文本-${request.storageRef.split('/').at(-1)}`,
        }),
        cancel: vi.fn(),
      };
    });

    await harness.service.transcribePendingInSlot({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
    });

    expect(harness.getRoute).toHaveBeenCalledTimes(1);
    expect(harness.getRoute).toHaveBeenCalledWith(
      STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT
    );
    expect(harness.transcribeBoundAudio).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ route: initialRoute })
    );
    expect(harness.transcribeBoundAudio).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ route: initialRoute })
    );
  });

  it('publishes the active segment and returns to idle after completion', async () => {
    const harness = createHarness();
    let resolveResult:
      | ((value: { requestId: string; text: string }) => void)
      | undefined;
    harness.transcribeBoundAudio.mockImplementation(request => ({
      result: new Promise(resolve => {
        resolveResult = resolve;
      }),
      cancel: vi.fn(),
    }));

    const operation = harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
    });
    await vi.waitFor(() => {
      expect(harness.onStateChange).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'transcribing',
          cardId: 'card-1',
          slot: 'candidateAnswerSource',
          segmentId: 's1',
        })
      );
    });

    resolveResult?.({ requestId: 'request-s1', text: '完成文本' });
    await operation;

    expect(harness.onStateChange).toHaveBeenLastCalledWith({
      status: 'idle',
      completedSegments: 0,
      totalSegments: 0,
    });
  });

  it('transcribes only the selected segment and safely fills missing text', async () => {
    const harness = createHarness({
      segments: [createSegment('s1', 1), createSegment('s2', 2)],
    });

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's2',
    });

    expect(harness.transcribeBoundAudio).toHaveBeenCalledTimes(1);
    expect(harness.transcribeBoundAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'request-s2',
        /** 中文：复盘会话必须作为公共 STT 请求的并发隔离键。 */
        scopeKey: 'session-1',
        storageRef: '/recordings/s2.wav',
        /** 中文：Provider 与来源统一由冻结路由承载，避免重复参数漂移。 */
        route: expect.objectContaining({
          providerId: 'macos',
          source: 'local',
        }),
      })
    );
    const metadata = harness.getCard().metadata as Record<string, unknown>;
    expect(metadata.candidateAnswerText).toBe('文本-s2');
    expect(metadata.audioBindings).toEqual(
      expect.objectContaining({
        candidateAnswerSource: expect.arrayContaining([
          expect.objectContaining({
            segmentId: 's2',
            transcription: expect.objectContaining({
              status: 'ready',
              providerId: 'macos',
              text: '文本-s2',
              textAppliedAt: 200,
            }),
          }),
        ]),
      })
    );
    expect(harness.onTextSynchronized).toHaveBeenCalledOnce();
  });

  it('拒绝空转写结果，不能持久化成待写入的 ready 状态', async () => {
    const harness = createHarness();
    harness.transcribeBoundAudio.mockReturnValue({
      result: Promise.resolve({ requestId: 'request-s1', text: '   ' }),
      cancel: vi.fn(),
    });

    await expect(
      harness.service.transcribeSegment({
        sessionId: 'session-1',
        cardId: 'card-1',
        slot: 'candidateAnswerSource',
        segmentId: 's1',
      })
    ).rejects.toEqual({ code: 'empty_transcript' });

    const transcription = (
      harness.getCard().metadata?.audioBindings as {
        candidateAnswerSource: AudioBindingSegment[];
      }
    ).candidateAnswerSource[0]?.transcription;
    expect(transcription).toEqual({
      status: 'error',
      providerId: 'macos',
      errorCode: 'empty_transcript',
    });
    expect(harness.getCard().metadata?.candidateAnswerText).toBeUndefined();
  });

  it('serially transcribes remaining segments in stable order and skips ready', async () => {
    const harness = createHarness({
      segments: [
        createSegment('s3', 30),
        createSegment('s1', 10, {
          status: 'ready',
          providerId: 'macos',
          text: '已有文本',
          completedAt: 100,
        }),
        createSegment('s2', 20),
      ],
    });

    await harness.service.transcribePendingInSlot({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
    });

    expect(
      harness.transcribeBoundAudio.mock.calls.map(
        ([request]) => request.storageRef
      )
    ).toEqual(['/recordings/s2.wav', '/recordings/s3.wav']);
    expect(
      (harness.getCard().metadata as Record<string, unknown>)
        .candidateAnswerText
    ).toBe('已有文本\n文本-s2\n文本-s3');
  });

  it('persists segment text without overwriting user-authored text', async () => {
    const harness = createHarness({ candidateAnswerText: '用户手动输入' });

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
    });

    const metadata = harness.getCard().metadata as Record<string, unknown>;
    expect(metadata.candidateAnswerText).toBe('用户手动输入');
    expect(metadata.audioBindings).toEqual(
      expect.objectContaining({
        candidateAnswerSource: [
          expect.objectContaining({
            transcription: expect.objectContaining({ text: '文本-s1' }),
          }),
        ],
      })
    );
    expect(harness.onTextSynchronized).not.toHaveBeenCalled();
  });

  it('appends a manually requested segment into existing answer text exactly once', async () => {
    const harness = createHarness({ candidateAnswerText: '用户手动输入' });
    const input = {
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource' as const,
      segmentId: 's1',
      writeMode: 'append' as const,
    };

    await harness.service.transcribeSegment(input);
    await harness.service.transcribeSegment(input);

    const metadata = harness.getCard().metadata as Record<string, unknown>;
    expect(metadata.candidateAnswerText).toBe('用户手动输入\n文本-s1');
    expect(harness.transcribeBoundAudio).toHaveBeenCalledTimes(1);
    expect(metadata.audioBindings).toEqual(
      expect.objectContaining({
        candidateAnswerSource: [
          expect.objectContaining({
            transcription: expect.objectContaining({
              status: 'ready',
              text: '文本-s1',
              textAppliedAt: 200,
            }),
          }),
        ],
      })
    );
  });

  it('目标文本已包含转写内容时，写入动作仍会落库为已写入', async () => {
    const harness = createHarness({
      candidateAnswerText: '用户手动输入\n文本-s1',
      segments: [
        createSegment('s1', 1, {
          status: 'ready',
          providerId: 'macos',
          text: '文本-s1',
          completedAt: 100,
        }),
      ],
    });

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
      writeMode: 'append',
    });

    expect(harness.transcribeBoundAudio).not.toHaveBeenCalled();
    expect(harness.getCard().metadata?.candidateAnswerText).toBe(
      '用户手动输入\n文本-s1'
    );
    expect(
      (
        harness.getCard().metadata?.audioBindings as {
          candidateAnswerSource: AudioBindingSegment[];
        }
      ).candidateAnswerSource[0]?.transcription
    ).toEqual(
      expect.objectContaining({
        status: 'ready',
        text: '文本-s1',
        textAppliedAt: 200,
      })
    );
  });

  it('restores cached applied text without requesting the provider again', async () => {
    const harness = createHarness({
      candidateAnswerText: '',
      segments: [
        createSegment('s1', 1, {
          status: 'ready',
          providerId: 'macos',
          text: '缓存回答',
          completedAt: 100,
          textAppliedAt: 100,
        }),
      ],
    });

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
      writeMode: 'append',
    });

    expect(harness.transcribeBoundAudio).not.toHaveBeenCalled();
    expect(harness.getCard().metadata?.candidateAnswerText).toBe('缓存回答');
    expect(harness.onTextSynchronized).toHaveBeenCalledOnce();
  });

  it('retranscribes ready audio and replaces its unchanged applied text block', async () => {
    const harness = createHarness({
      candidateAnswerText: '用户前言\n旧转写',
      segments: [
        createSegment('s1', 1, {
          status: 'ready',
          providerId: 'macos',
          text: '旧转写',
          completedAt: 100,
          textAppliedAt: 100,
        }),
      ],
    });
    harness.transcribeBoundAudio.mockImplementation(request => ({
      result: Promise.resolve({ requestId: request.requestId, text: '新转写' }),
      cancel: vi.fn(),
    }));

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
      writeMode: 'append',
      forceProvider: true,
    });

    expect(harness.transcribeBoundAudio).toHaveBeenCalledOnce();
    expect(harness.onStateChange).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'transcribing',
        operation: 'retranscribe',
        segmentId: 's1',
      })
    );
    expect(harness.getCard().metadata?.candidateAnswerText).toBe(
      '用户前言\n新转写'
    );
  });

  it('keeps edited user text and leaves a retranscription ready to apply manually', async () => {
    const harness = createHarness({
      candidateAnswerText: '用户已经改写',
      segments: [
        createSegment('s1', 1, {
          status: 'ready',
          providerId: 'macos',
          text: '旧转写',
          completedAt: 100,
          textAppliedAt: 100,
        }),
      ],
    });
    harness.transcribeBoundAudio.mockImplementation(request => ({
      result: Promise.resolve({ requestId: request.requestId, text: '新转写' }),
      cancel: vi.fn(),
    }));

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
      writeMode: 'append',
      forceProvider: true,
    });

    expect(harness.getCard().metadata?.candidateAnswerText).toBe(
      '用户已经改写'
    );
    expect(
      (
        harness.getCard().metadata?.audioBindings as {
          candidateAnswerSource: AudioBindingSegment[];
        }
      ).candidateAnswerSource[0]?.transcription
    ).toEqual(
      expect.objectContaining({
        status: 'ready',
        text: '新转写',
        textAppliedAt: undefined,
      })
    );
  });

  it('keeps the previous cached transcript when retranscription fails', async () => {
    const harness = createHarness({
      candidateAnswerText: '',
      segments: [
        createSegment('s1', 1, {
          status: 'ready',
          providerId: 'macos',
          text: '仍可恢复的旧转写',
          completedAt: 100,
          textAppliedAt: 100,
        }),
      ],
    });
    harness.transcribeBoundAudio.mockImplementation(() => ({
      result: Promise.reject({ code: 'provider_unavailable' }),
      cancel: vi.fn(),
    }));

    await expect(
      harness.service.transcribeSegment({
        sessionId: 'session-1',
        cardId: 'card-1',
        slot: 'candidateAnswerSource',
        segmentId: 's1',
        writeMode: 'append',
        forceProvider: true,
      })
    ).rejects.toEqual({ code: 'provider_unavailable' });

    expect(
      (
        harness.getCard().metadata?.audioBindings as {
          candidateAnswerSource: AudioBindingSegment[];
        }
      ).candidateAnswerSource[0]?.transcription
    ).toEqual(
      expect.objectContaining({
        status: 'ready',
        text: '仍可恢复的旧转写',
        textAppliedAt: 100,
        errorCode: 'provider_unavailable',
      })
    );
  });

  it('applies legacy ready text and transcribes only remaining segments in manual batch', async () => {
    const harness = createHarness({
      candidateAnswerText: '已有回答',
      segments: [
        createSegment('s1', 10, {
          status: 'ready',
          providerId: 'macos',
          text: '历史转写',
          completedAt: 100,
        }),
        createSegment('s2', 20),
      ],
    });

    await harness.service.transcribePendingInSlot({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      writeMode: 'append',
    });

    expect(harness.transcribeBoundAudio).toHaveBeenCalledTimes(1);
    expect(harness.transcribeBoundAudio).toHaveBeenCalledWith(
      expect.objectContaining({ storageRef: '/recordings/s2.wav' })
    );
    expect(
      (harness.getCard().metadata as Record<string, unknown>)
        .candidateAnswerText
    ).toBe('已有回答\n历史转写\n文本-s2');
  });

  it('appends question audio only to the question field', async () => {
    const harness = createHarness({
      questionText: '已有问题',
      candidateAnswerText: '已有回答',
      questionSegments: [
        {
          ...createSegment('question-1', 1),
          semanticRole: 'question_source',
        },
      ],
      segments: [],
    });

    await harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'questionSource',
      segmentId: 'question-1',
      writeMode: 'append',
    });

    expect(harness.getCard().questionText).toBe('已有问题\n文本-question-1');
    expect(harness.getCard().metadata?.candidateAnswerText).toBe('已有回答');
  });

  it('cancels the active provider task and does not start the next segment', async () => {
    const harness = createHarness({
      segments: [createSegment('s1', 1), createSegment('s2', 2)],
    });
    let resolveFirst: ((value: { requestId: string; text: string }) => void) | undefined;
    const cancel = vi.fn();
    harness.transcribeBoundAudio.mockImplementation(request => ({
      result: new Promise(resolve => {
        resolveFirst = resolve;
      }),
      cancel,
    }));
    const operation = harness.service.transcribePendingInSlot({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
    });
    await vi.waitFor(() => {
      expect(harness.transcribeBoundAudio).toHaveBeenCalledTimes(1);
    });

    harness.service.cancel();
    resolveFirst?.({ requestId: 'request-s1', text: '迟到结果' });
    await operation;

    expect(cancel).toHaveBeenCalledOnce();
    expect(harness.transcribeBoundAudio).toHaveBeenCalledTimes(1);
    expect(harness.getCard().metadata).not.toEqual(
      expect.objectContaining({ candidateAnswerText: '迟到结果' })
    );
    expect(
      (
        harness.getCard().metadata?.audioBindings as {
          candidateAnswerSource: AudioBindingSegment[];
        }
      ).candidateAnswerSource.find(
        segment => segment.segmentId === 's1'
      )?.transcription
    ).toEqual({
      status: 'error',
      providerId: 'macos',
      errorCode: 'cancelled',
    });
  });

  it('只取消目标会话的音频任务', async () => {
    const harness = createHarness({
      segments: [createSegment('s1', 1)],
    });
    let resolveResult:
      | ((value: { requestId: string; text: string }) => void)
      | undefined;
    const cancel = vi.fn();
    harness.transcribeBoundAudio.mockImplementation(() => ({
      result: new Promise(resolve => {
        resolveResult = resolve;
      }),
      cancel,
    }));

    const operation = harness.service.transcribeSegment({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 's1',
    });
    await vi.waitFor(() => {
      expect(harness.transcribeBoundAudio).toHaveBeenCalledOnce();
    });

    // 中文：取消其他会话时，不得中断当前会话持有的 provider 任务。
    harness.service.cancel('session-2');
    expect(cancel).not.toHaveBeenCalled();

    resolveResult?.({ requestId: 'request-s1', text: '完成文本' });
    await operation;
    expect(cancel).not.toHaveBeenCalled();
    expect(harness.getCard().metadata?.candidateAnswerText).toBe('完成文本');
  });
});
