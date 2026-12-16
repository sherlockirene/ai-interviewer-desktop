import { describe, expect, it, vi } from 'vitest';
import { createAutomaticQuestionSession } from 'renderer/application/flows/stt/automaticQuestionSession';
import { executeReplayAiRequest } from '../replayOverlayAiRequest';
import { handleReplayOverlayAction } from '../replayOverlayActions';
import { buildReplayEvidenceKey, retainReplayAudio } from '../replayOverlayLocalAudio';

describe('自动问题进入手动问答业务', () => {
  it('删除排队中的问题卡片时取消对应请求，不影响其他会话', async () => {
    let finish: () => void = () => undefined;
    const execute = vi.fn((_input: { abortSignal?: AbortSignal }) => new Promise<void>(resolve => { finish = resolve; }));
    const replayService = { createCard: vi.fn().mockResolvedValue({ cardId: 'queued-card' }), deleteCard: vi.fn().mockResolvedValue(true) };
    const pending = executeReplayAiRequest({
      action: { type: 'AI_REQUEST_ANSWER', question: '问题', forceCreateCard: true, queueWhenBusy: true },
      sessionId: 'session-1', activeCardId: null, setActiveCardId: vi.fn(),
      replayService: replayService as never, interviewAnswerApplicationService: { execute } as never,
      getTaskControllerForCard: () => ({ getState: () => ({ status: 'idle' }) }) as never,
      resolveReplayAiInput: () => undefined,
    });
    try {
      await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
      const signal = execute.mock.calls[0]?.[0].abortSignal;
      expect(signal?.aborted).toBe(false);
      await handleReplayOverlayAction({
        action: { type: 'DELETE_CARD', cardId: 'queued-card' },
        viewState: { selectedSessionId: 'session-1', cards: [] }, activeCardId: null,
        replayService, setActiveCardId: vi.fn(), resetTaskStateForCard: vi.fn(), setErrorStatusForCard: vi.fn(),
      } as never);
      expect(signal?.aborted).toBe(true);
    } finally {
      finish();
      await pending;
    }
  });
  it('删除正在绑定音频的自动问题后不重新激活卡片或发起 AI', async () => {
    let finishBinding: () => void = () => undefined;
    const bindSubmittedAudioEvidence = vi.fn(() => new Promise<void>(resolve => { finishBinding = resolve; }));
    const replayService = { createCard: vi.fn().mockResolvedValue({ cardId: 'binding-card' }), deleteCard: vi.fn().mockResolvedValue(true), bindSubmittedAudioEvidence };
    const execute = vi.fn();
    const setActiveCardId = vi.fn();
    const pending = executeReplayAiRequest({
      action: { type: 'AI_REQUEST_ANSWER', question: '问题', forceCreateCard: true, queueWhenBusy: true },
      sessionId: 'session-1', activeCardId: null, setActiveCardId,
      replayService: replayService as never, interviewAnswerApplicationService: { execute } as never,
      getTaskControllerForCard: () => ({ getState: () => ({ status: 'idle' }) }) as never,
      sttCoordinator: { commitWindowNow: vi.fn(), finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: { segmentId: 'audio' }, remote: null }) },
      resolveReplayAiInput: () => undefined,
    });
    try {
      await vi.waitFor(() => expect(bindSubmittedAudioEvidence).toHaveBeenCalledOnce());
      await handleReplayOverlayAction({
        action: { type: 'DELETE_CARD', cardId: 'binding-card' },
        viewState: { selectedSessionId: 'session-1', cards: [] }, activeCardId: null,
        replayService, setActiveCardId: vi.fn(), resetTaskStateForCard: vi.fn(), setErrorStatusForCard: vi.fn(),
      } as never);
    } finally {
      finishBinding();
      await pending;
    }
    expect(setActiveCardId).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
  it('STT 停止重开后重试旧手动题，不提交新会话音频且沿用旧题录音', async () => {
    const segment = {
      segmentId: 'remote-old-turn',
      audioParty: 'remote' as const,
      durationSec: 3,
      effectiveSpeechSec: 2,
      storageRef: '/audio/old-turn.wav',
      capturedAt: 100,
      captureConfig: { mode: 'device', deviceId: 'remote' },
    };
    const recoveryId = 'retry-old-turn';
    const evidenceKey = buildReplayEvidenceKey({
      sessionId: 'session-1',
      mode: 'interviewee',
      cardId: 'card-1',
      sttSessionIdentity: 'stt-old',
      recoveryId,
    });
    const sttCoordinator = {
      commitWindowNow: vi.fn(),
      finalizeCurrentTurn: vi.fn(),
      canFinalizeCurrentTurn: () => false,
      finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: null, remote: null }),
    };
    retainReplayAudio(sttCoordinator, evidenceKey, { local: null, remote: segment }, recoveryId);
    const bindSubmittedAudioEvidence = vi.fn();
    const createCard = vi.fn().mockResolvedValue({ cardId: 'card-new' });
    const execute = vi.fn().mockResolvedValue(undefined);

    await executeReplayAiRequest({
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '旧问题',
        forceCreateCard: true,
        replayEvidenceRecoveryId: recoveryId,
        replayEvidenceSttSessionIdentity: 'stt-old',
        replayEvidenceCardId: 'card-1',
      },
      sessionId: 'session-1',
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      replayService: { createCard, bindSubmittedAudioEvidence } as never,
      interviewAnswerApplicationService: { execute } as never,
      getTaskControllerForCard: () => ({ getState: () => ({ status: 'idle' }) }) as never,
      getSttSessionMode: () => 'sentence_window_commit',
      getSttSessionIdentity: () => 'stt-new',
      sttController: { getState: () => ({ status: 'listening', windowBufferedSec: 5 }) },
      sttCoordinator,
      resolveReplayAiInput: () => undefined,
    });

    expect(sttCoordinator.commitWindowNow).not.toHaveBeenCalled();
    expect(sttCoordinator.finalizeReplayAudioSegments).not.toHaveBeenCalled();
    expect(bindSubmittedAudioEvidence).toHaveBeenCalledWith(expect.objectContaining({
      segments: { local: null, remote: segment },
    }));
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({ question: '旧问题' }));
  });

  it.each([
    ['请介绍项目', '请介绍项目', '请介绍项目'],
    ['请介绍项目', '请介绍项目的技术难点', '请介绍项目的技术难点'],
    ['请介绍项目的技术难点', '请介绍项目', '请介绍项目的技术难点'],
  ])('手动发送与长会话定稿有完整前缀重叠时不重复拼接', async (draft, transcript, expected) => {
    const createCard = vi.fn().mockResolvedValue({ cardId: 'card-1' });
    const execute = vi.fn();
    await executeReplayAiRequest({
      action: { type: 'AI_REQUEST_ANSWER', question: draft, forceCreateCard: true },
      sessionId: 'manual-session', activeCardId: null, setActiveCardId: vi.fn(),
      replayService: { createCard } as never,
      interviewAnswerApplicationService: { execute } as never,
      getTaskControllerForCard: () => ({ getState: () => ({ status: 'idle' }) }) as never,
      getSttSessionMode: () => 'continuous_stream',
      sttController: { getState: () => ({ status: 'listening' }) },
      sttCoordinator: { commitWindowNow: vi.fn(), canFinalizeCurrentTurn: () => true, finalizeCurrentTurn: vi.fn().mockResolvedValue(transcript), finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: null, remote: null }) },
      resolveReplayAiInput: () => undefined,
    });
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({ question: expected }));
  });
  it('连续识别收尾失败时不能创建问题或启动 AI', async () => {
    const createCard = vi.fn();
    const execute = vi.fn();
    const finalizeCurrentTurn = vi.fn().mockRejectedValue(new Error('unsupported'));
    const result = await executeReplayAiRequest({
      action: { type: 'AI_REQUEST_ANSWER', question: '', forceCreateCard: true, requireFinalizedStt: true },
      sessionId: 'session-1', activeCardId: null, setActiveCardId: vi.fn(),
      replayService: { createCard } as never,
      interviewAnswerApplicationService: { execute } as never,
      getSttSessionMode: () => 'continuous_stream',
      sttController: { getState: () => ({ status: 'listening' }) },
      sttCoordinator: { commitWindowNow: vi.fn(), finalizeCurrentTurn, finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: null, remote: null }) },
      resolveReplayAiInput: () => undefined,
    });
    expect(finalizeCurrentTurn).toHaveBeenCalledOnce();
    expect(result).toBe(false);
    expect(createCard).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
  it('语音结束后只调用一次句窗收尾与 AI，并传入识别文本', async () => {
    vi.useFakeTimers();
    try {
      let onSpeech: ((speech: boolean) => void) | undefined;
      const commitWindowNow = vi.fn().mockResolvedValue('请介绍你的项目');
      const execute = vi.fn().mockResolvedValue(undefined);
      const createCard = vi.fn().mockResolvedValue({ cardId: 'card-1' });
      const sttCoordinator = { commitWindowNow, finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: null, remote: null }) };
      const session = createAutomaticQuestionSession({
        silenceMs: 2000, now: () => Date.now(),
        subscribe: listener => { onSpeech = listener; return () => { onSpeech = undefined; }; },
        submit: async () => (await executeReplayAiRequest({
          action: { type: 'AI_REQUEST_ANSWER', question: '', forceCreateCard: true },
          sessionId: 'session-1', activeCardId: null, setActiveCardId: vi.fn(),
          replayService: { createCard } as never,
          interviewAnswerApplicationService: { execute } as never,
          getTaskControllerForCard: () => ({ getState: () => ({ status: 'idle' }) }) as never,
          getSttSessionMode: () => 'sentence_window_commit',
          sttController: { getState: () => ({ status: 'listening', windowBufferedSec: 3 }) },
          sttCoordinator, resolveReplayAiInput: () => undefined,
        })) !== false,
      });
      session.start();
      onSpeech?.(true);
      await vi.advanceTimersByTimeAsync(100);
      onSpeech?.(false);
      for (let i = 0; i < 6; i += 1) {
        await vi.advanceTimersByTimeAsync(500);
        onSpeech?.(false);
      }
      expect(commitWindowNow).toHaveBeenCalledOnce();
      expect(createCard).toHaveBeenCalledWith('session-1', '请介绍你的项目');
      expect(execute).toHaveBeenCalledOnce();
      expect(execute).toHaveBeenCalledWith(expect.objectContaining({ question: '请介绍你的项目' }));
      session.stop();
    } finally { vi.useRealTimers(); }
  });
  it('前题 AI 流未结束时仍收尾并独立提交下一道语音问题', async () => {
    vi.useFakeTimers();
    let releaseFirstRequest: (() => void) | undefined;
    try {
      let onSpeech: ((speech: boolean) => void) | undefined;
      const commitWindowNow = vi.fn()
        .mockResolvedValueOnce('第一道问题')
        .mockResolvedValueOnce('第二道问题');
      const execute = vi.fn(({
        question,
      }: { question: string; queueIfAtCapacity?: boolean }) => {
        if (question === '第一道问题') {
          return new Promise<void>(resolve => {
            releaseFirstRequest = resolve;
          });
        }
        return Promise.resolve();
      });
      const createCard = vi.fn()
        .mockResolvedValueOnce({ cardId: 'card-1' })
        .mockResolvedValueOnce({ cardId: 'card-2' });
      const sttCoordinator = {
        commitWindowNow,
        finalizeReplayAudioSegments: vi.fn().mockResolvedValue({
          local: null,
          remote: null,
        }),
      };
      const submit = () =>
        executeReplayAiRequest({
          action: {
            type: 'AI_REQUEST_ANSWER',
            question: '',
            forceCreateCard: true,
            requireFinalizedStt: true,
            queueWhenBusy: true,
          },
          sessionId: 'session-1',
          activeCardId: null,
          setActiveCardId: vi.fn(),
          replayService: { createCard } as never,
          interviewAnswerApplicationService: { execute } as never,
          getTaskControllerForCard: () =>
            ({ getState: () => ({ status: 'idle' }) }) as never,
          getSttSessionMode: () => 'sentence_window_commit',
          sttController: {
            getState: () => ({ status: 'listening', windowBufferedSec: 2 }),
          },
          sttCoordinator,
          resolveReplayAiInput: () => undefined,
        }).then(result => result !== false);
      const session = createAutomaticQuestionSession({
        silenceMs: 2000,
        now: () => Date.now(),
        subscribe: listener => {
          onSpeech = listener;
          return () => {
            onSpeech = undefined;
          };
        },
        submit,
      });
      const finishQuestion = async (startMs: number) => {
        onSpeech?.(true);
        await vi.advanceTimersByTimeAsync(100);
        onSpeech?.(false);
        for (let index = 0; index < 6; index += 1) {
          await vi.advanceTimersByTimeAsync(500);
          onSpeech?.(false);
        }
        expect(Date.now()).toBeGreaterThanOrEqual(startMs + 3000);
      };

      session.start();
      await finishQuestion(Date.now());
      await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
      await finishQuestion(Date.now());
      await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(2));

      expect(execute.mock.calls[0]?.[0].question).toBe('第一道问题');
      expect(execute.mock.calls[1]?.[0].question).toBe('第二道问题');
      expect(execute.mock.calls.map(([request]) => request.queueIfAtCapacity)).toEqual([
        true,
        true,
      ]);
      expect(commitWindowNow).toHaveBeenCalledTimes(2);

      releaseFirstRequest?.();
      session.stop();
    } finally {
      vi.useRealTimers();
    }
  });
  it('前题 STT 异步收尾期间定稿的下一题等待边界并继续提交', async () => {
    vi.useFakeTimers();
    let releaseFirstCommit: ((text: string) => void) | undefined;
    let releaseFirstRequest: (() => void) | undefined;
    try {
      let onSpeech: ((speech: boolean) => void) | undefined;
      const commitWindowNow = vi.fn()
        .mockImplementationOnce(
          () =>
            new Promise<string>(resolve => {
              releaseFirstCommit = resolve;
            })
        )
        .mockResolvedValueOnce('第二道问题');
      const execute = vi.fn(({ question }: { question: string }) => {
        if (question === '第一道问题') {
          return new Promise<void>(resolve => {
            releaseFirstRequest = resolve;
          });
        }
        return Promise.resolve();
      });
      const createCard = vi.fn()
        .mockResolvedValueOnce({ cardId: 'card-1' })
        .mockResolvedValueOnce({ cardId: 'card-2' });
      const sttCoordinator = {
        commitWindowNow,
        finalizeReplayAudioSegments: vi.fn().mockResolvedValue({
          local: null,
          remote: null,
        }),
      };
      const session = createAutomaticQuestionSession({
        silenceMs: 2000,
        now: () => Date.now(),
        subscribe: listener => {
          onSpeech = listener;
          return () => {
            onSpeech = undefined;
          };
        },
        submit: () =>
          executeReplayAiRequest({
            action: {
              type: 'AI_REQUEST_ANSWER',
              question: '',
              forceCreateCard: true,
              requireFinalizedStt: true,
              queueWhenBusy: true,
            },
            sessionId: 'session-1',
            activeCardId: null,
            setActiveCardId: vi.fn(),
            replayService: { createCard } as never,
            interviewAnswerApplicationService: { execute } as never,
            getTaskControllerForCard: () =>
              ({ getState: () => ({ status: 'idle' }) }) as never,
            getSttSessionMode: () => 'sentence_window_commit',
            sttController: {
              getState: () => ({ status: 'listening', windowBufferedSec: 2 }),
            },
            sttCoordinator,
            resolveReplayAiInput: () => undefined,
          }).then(result => result !== false),
      });
      const finishQuestion = async () => {
        onSpeech?.(true);
        await vi.advanceTimersByTimeAsync(100);
        onSpeech?.(false);
        for (let index = 0; index < 6; index += 1) {
          await vi.advanceTimersByTimeAsync(500);
          onSpeech?.(false);
        }
      };

      session.start();
      await finishQuestion();
      await vi.waitFor(() => expect(commitWindowNow).toHaveBeenCalledTimes(1));
      await finishQuestion();
      expect(commitWindowNow).toHaveBeenCalledTimes(1);

      releaseFirstCommit?.('第一道问题');
      await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
      expect(execute.mock.calls.map(([request]) => request.question)).toEqual([
        '第一道问题',
        '第二道问题',
      ]);
      expect(commitWindowNow).toHaveBeenCalledTimes(2);

      releaseFirstRequest?.();
      session.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
