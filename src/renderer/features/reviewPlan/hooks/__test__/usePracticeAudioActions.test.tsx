// 专注复习音频动作必须复用生产 Facade，并把可写结果保存到正确所有者。
// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PracticeAttempt, ReviewPracticeCard } from 'shared/review-plan/types';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playback = vi.hoisted(() => ({
  deleteFile: vi.fn(async () => undefined),
  pause: vi.fn(),
  play: vi.fn(async () => undefined),
  subscribe: vi.fn(() => vi.fn()),
}));
const replayService = vi.hoisted(() => ({
  cancelBoundAudioTranscription: vi.fn(),
  deleteAudioBindingSegment: vi.fn(async () => undefined),
  retranscribeBoundAudioSegment: vi.fn(async () => undefined),
  transcribeBoundAudioSegment: vi.fn(async () => undefined),
  transcribePendingBoundAudioInSlot: vi.fn(async () => undefined),
}));
const fileTranscription = vi.hoisted(() => ({
  cancel: vi.fn(),
  transcribe: vi.fn(() => ({
    cancel: fileTranscription.cancel,
    result: Promise.resolve({ text: '转写后的本次回答' }),
  })),
}));
const selectedSttRoute = vi.hoisted(() => ({
  current: null as SttCapabilityRoute | null,
  get: vi.fn(),
}));

vi.mock('renderer/facade/preload/audioPlaybackFacade', () => ({
  deleteReplayAudioBindingFile: playback.deleteFile,
  pauseReplayAudioBinding: playback.pause,
  playReplayAudioBinding: playback.play,
  subscribeReplayAudioPlayback: playback.subscribe,
}));
vi.mock(
  'renderer/application/runtime/bootstrap/interviewReplayRuntime',
  () => ({
    getInterviewReplayRuntime: () => ({ service: replayService }),
  })
);
vi.mock('renderer/application/runtime/factories/runtimeHelpers', () => ({
  createRuntimeInterviewFacade: () => ({
    sttFacade: { transcribeBoundAudio: fileTranscription.transcribe },
  }),
  getSelectedSttRouteSnapshot: selectedSttRoute.get,
}));

import { usePracticeAudioActions } from '../usePracticeAudioActions';

const currentAttempt: PracticeAttempt = {
  id: 'attempt-current',
  cardId: 'card-1',
  planId: 'plan-1',
  answerText: '原回答',
  audioBindings: [
    {
      segmentId: 'attempt-segment',
      storageRef: '/tmp/attempt.wav',
      durationSec: 8,
      effectiveSpeechSec: 7,
      capturedAt: 1,
      boundAt: 2,
      providerId: 'macos',
    },
  ],
  cardSnapshot: {
    cardId: 'card-1',
    contentVersion: 1,
    questionText: '问题',
    capturedAt: 1,
  },
  status: 'draft',
  startedAt: 1,
};

const card: ReviewPracticeCard = {
  cardId: 'card-1',
  sourceSessionId: 'session-1',
  questionText: '问题',
  metadata: {},
  contentVersion: 1,
};

describe('usePracticeAudioActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    selectedSttRoute.current = Object.freeze({
      /** 中文：测试文件转写选择的 STT 能力域。 */
      domain: 'stt',
      /** 中文：测试文件转写选择的 Provider。 */
      providerId: 'macos',
      /** 中文：测试文件转写使用 macOS 原生 STT 服务。 */
      serviceId: 'macos-native',
      /** 中文：macOS 保存音频采用本地会话执行形态。 */
      executionKind: 'local_session',
      /** 中文：练习文件转写固定消费保存的录音来源。 */
      audioSource: 'recording',
      /** 中文：macOS 使用本地能力来源。 */
      source: 'local',
      /** 中文：测试文件转写使用连续音频调度模式。 */
      mode: 'continuous_stream',
      /** 中文：macOS 本地能力没有模型。 */
      model: null,
      /** 中文：测试文件转写的稳定路由身份。 */
      selectionKey: 'stt:macos:local:',
      /** 中文：测试不模拟自动降级。 */
      fallbackReason: null,
    });
    selectedSttRoute.get.mockImplementation(() => selectedSttRoute.current);
  });

  it('播放和暂停复用生产播放器', async () => {
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt,
        saveAttempt: vi.fn(async value => value),
        onAttemptUpdated: vi.fn(),
      })
    );
    const segment = {
      audioParty: 'local' as const,
      boundAt: 2,
      captureConfig: {},
      capturedAt: 1,
      durationSec: 8,
      effectiveSpeechSec: 7,
      segmentId: 'attempt-segment',
      semanticRole: 'candidate_answer_source' as const,
      storageRef: '/tmp/attempt.wav',
    };

    await act(async () => {
      await result.current.handleAction({
        type: 'PLAY_AUDIO_BINDING',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        segment,
      });
      await result.current.handleAction({
        type: 'PAUSE_AUDIO_BINDING',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        segment,
      });
    });

    expect(playback.play).toHaveBeenCalledWith(segment);
    expect(playback.pause).toHaveBeenCalledWith('attempt-segment');
  });

  it('复习页删除模拟面试 AI 问题音频时同步删除朗读资产', async () => {
    const deleteSpeech = vi.fn(async () => undefined);
    Object.assign(window, { App: { reviewPlan: { deleteCardQuestionSpeech: deleteSpeech } } });
    const { result } = renderHook(() => usePracticeAudioActions({ card, attempts: [], currentAttempt, saveAttempt: vi.fn(async value => value), onAttemptUpdated: vi.fn() }));
    const segment = { audioParty: 'remote' as const, boundAt: 2, captureConfig: { source: 'generated_tts' }, capturedAt: 1, durationSec: 8, effectiveSpeechSec: 7, segmentId: 'generated-1', semanticRole: 'question_source' as const, storageRef: '/tmp/generated.wav' };
    await act(async () => result.current.handleAction({ type: 'DELETE_AUDIO_BINDING', owner: { kind: 'card', cardId: 'card-1' }, slot: 'questionSource', segment }));
    expect(deleteSpeech).toHaveBeenCalledWith('card-1', 'generated-1');
    expect(replayService.deleteAudioBindingSegment).toHaveBeenCalledOnce();
    expect(playback.deleteFile).toHaveBeenCalledWith(segment);
  });

  it('转写本次 Attempt 音频并写回同一 Attempt', async () => {
    const saveAttempt = vi.fn(async value => value);
    const onAttemptUpdated = vi.fn();
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt,
        saveAttempt,
        onAttemptUpdated,
      })
    );

    await act(async () => {
      await result.current.handleAction({
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        slot: 'candidateAnswerSource',
        segmentId: 'attempt-segment',
      });
    });

    expect(fileTranscription.transcribe).toHaveBeenCalledWith(
      expect.objectContaining({
        storageRef: '/tmp/attempt.wav',
        /** 中文：文件转写只接收设置层冻结的完整路由。 */
        route: expect.objectContaining({
          providerId: 'macos',
          source: 'local',
        }),
      })
    );
    expect(selectedSttRoute.get).toHaveBeenCalledWith({
      /** 中文：文件转写优先单次服务，兼容只有本地文件会话适配器的 Provider。 */
      executionKinds: ['unary', 'local_session', 'streaming'],
      /** 中文：复盘保存音频固定走 recording 来源，不读取实时设备。 */
      audioSource: 'recording',
    });
    expect(saveAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'attempt-current',
        audioBindings: [
          expect.objectContaining({
            segmentId: 'attempt-segment',
            transcriptionText: '转写后的本次回答',
          }),
        ],
      })
    );
    expect(onAttemptUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'attempt-current' })
    );
    await waitFor(() =>
      expect(result.current.transcriptionState.status).toBe('idle')
    );
  });

  it('没有可用设置路由时不使用旧绑定 provider 并显示配置错误', async () => {
    selectedSttRoute.current = null;
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt,
        saveAttempt: vi.fn(async value => value),
        onAttemptUpdated: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.handleAction({
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        slot: 'candidateAnswerSource',
        segmentId: 'attempt-segment',
      });
    });

    expect(fileTranscription.transcribe).not.toHaveBeenCalled();
    expect(result.current.transcriptionState).toMatchObject({
      status: 'error',
      errorCode: 'provider_not_configured',
    });
  });

  it('已有转写时把文字写入当前回答并标记已应用', async () => {
    const saveAttempt = vi.fn(async value => value);
    const onAttemptUpdated = vi.fn();
    const transcribedAttempt: PracticeAttempt = {
      ...currentAttempt,
      answerText: '',
      audioBindings: [
        {
          ...currentAttempt.audioBindings[0],
          transcriptionText: '从音频恢复的回答',
          transcriptionAppliedAt: 100,
        },
      ],
    };
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt: transcribedAttempt,
        saveAttempt,
        onAttemptUpdated,
      })
    );

    await act(async () => {
      await result.current.handleAction({
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        slot: 'candidateAnswerSource',
        segmentId: 'attempt-segment',
      });
    });

    expect(fileTranscription.transcribe).not.toHaveBeenCalled();
    expect(saveAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'attempt-current',
        answerText: '从音频恢复的回答',
        audioBindings: [
          expect.objectContaining({
            segmentId: 'attempt-segment',
            transcriptionAppliedAt: expect.any(Number),
          }),
        ],
      })
    );
  });

  it('重新识别时把仍存在的旧转写原位替换为新结果', async () => {
    const saveAttempt = vi.fn(async value => value);
    const retranscribedAttempt: PracticeAttempt = {
      ...currentAttempt,
      answerText: '回答开头\n旧的机器转写\n回答结尾',
      audioBindings: [
        {
          ...currentAttempt.audioBindings[0],
          transcriptionText: '旧的机器转写',
          transcriptionAppliedAt: 100,
        },
      ],
    };
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt: retranscribedAttempt,
        saveAttempt,
        onAttemptUpdated: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.handleAction({
        type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        slot: 'candidateAnswerSource',
        segmentId: 'attempt-segment',
      });
    });

    expect(saveAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        answerText: '回答开头\n转写后的本次回答\n回答结尾',
        audioBindings: [
          expect.objectContaining({
            transcriptionText: '转写后的本次回答',
            transcriptionAppliedAt: expect.any(Number),
          }),
        ],
      })
    );
  });

  it('重新识别时发现旧转写已删除则把新结果追加一次', async () => {
    const saveAttempt = vi.fn(async value => value);
    const retranscribedAttempt: PracticeAttempt = {
      ...currentAttempt,
      answerText: '用户保留的手动回答',
      audioBindings: [
        {
          ...currentAttempt.audioBindings[0],
          transcriptionText: '已经被用户删除的旧转写',
          transcriptionAppliedAt: 100,
        },
      ],
    };
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt: retranscribedAttempt,
        saveAttempt,
        onAttemptUpdated: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.handleAction({
        type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner: {
          kind: 'practice-attempt',
          attemptId: 'attempt-current',
          cardId: 'card-1',
        },
        slot: 'candidateAnswerSource',
        segmentId: 'attempt-segment',
      });
    });

    expect(saveAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        answerText: '用户保留的手动回答\n转写后的本次回答',
      })
    );
  });

  it('原卡音频动作委托现有 Replay 服务而不写 Attempt', async () => {
    const saveAttempt = vi.fn(async value => value);
    const { result } = renderHook(() =>
      usePracticeAudioActions({
        card,
        attempts: [],
        currentAttempt,
        saveAttempt,
        onAttemptUpdated: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.handleAction({
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        owner: { kind: 'card', cardId: 'card-1' },
        slot: 'questionSource',
        segmentId: 'question-segment',
      });
    });

    expect(replayService.transcribeBoundAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'questionSource',
      segmentId: 'question-segment',
    });
    expect(saveAttempt).not.toHaveBeenCalled();
  });
});
