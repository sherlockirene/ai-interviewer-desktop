// @vitest-environment jsdom
// Tests for mainState.effects listener wiring.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { getSttLevelTelemetrySnapshot } from
  'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import {
  __resetSttLevelListenerStateForTests,
  bindSttLevelListener,
  subscribeMainRuntimeState,
} from '../mainState.effects';

beforeEach(() => {
  __resetSttLevelListenerStateForTests();
});

describe('mainState.effects', () => {
  it('只按统一事件语义交付，不按 Provider 判断 partial/final', () => {
    let emitEvent:
      | ((event: {
          kind: 'partial' | 'final' | 'error';
          text?: string;
          textMode?: 'append' | 'replace';
          segmentIdentity?: {
            sessionId: string;
            segmentId: number;
            revision?: number;
          };
          error?: unknown;
          providerMeta?: { providerId: string };
        }) => void)
      | undefined;
    const handleSttPartial = vi.fn();
    const handleSttFinal = vi.fn();
    const handleSttError = vi.fn();
    const runtime = {
      sttStreamingMode: 'batch_only',
      sttEvents: {
        onEvent: (listener: typeof emitEvent extends infer T
          ? T
          : never) => {
          emitEvent = listener as typeof emitEvent;
          return () => undefined;
        },
      },
      service: {
        subscribeMainScreenState: () => () => undefined,
        handleSttPartial,
        handleSttFinal,
        handleSttError,
      },
    };

    const unsubscribe = subscribeMainRuntimeState({
      runtime: runtime as any,
      setViewState: vi.fn(),
    });

    emitEvent?.({
      kind: 'partial',
      text: '云端临时文本',
      textMode: 'replace',
      providerMeta: { providerId: 'future-provider' },
    });
    const segmentIdentity = {
      sessionId: 'stt-session-1',
      segmentId: 7,
      revision: 3,
    };
    emitEvent?.({
      kind: 'final',
      text: '云端最终文本',
      segmentIdentity,
      providerMeta: { providerId: 'future-provider' },
    });
    const error = new Error('provider failed');
    emitEvent?.({
      kind: 'error',
      error,
      providerMeta: { providerId: 'future-provider' },
    });

    expect(handleSttPartial).toHaveBeenCalledWith('云端临时文本', {
      replace: true,
    });
    expect(handleSttFinal).toHaveBeenCalledWith('云端最终文本', {
      segmentIdentity,
    });
    expect(handleSttError).toHaveBeenCalledWith(error);
    unsubscribe();
  });

  it('主屏边界订阅应用层低频投影并保留生命周期终态', () => {
    let emitViewState: ((state: InterviewViewState) => void) | undefined;
    const setViewState = vi.fn();
    /** 中文：首次进入流式态时主屏边界收到的完整视图状态。 */
    const initialState = {
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'streaming',
        generation: 1,
        question: 'Question',
        cardId: 'card-1',
        partialAnswer: {
          summary: 'A',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'pending',
            explanation: 'pending',
          },
        },
        stream: {
          partialAnswer: {
            summary: 'A',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          phase: 'streaming',
          deltaCount: 1,
        },
      },
      cards: {
        all: [],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    } as InterviewViewState;
    /** 中文：仅改变 QA 增量正文，生命周期和其他页面字段保持不变。 */
    const nextStreamingState: InterviewViewState = {
      ...initialState,
      ai: {
        ...initialState.ai,
        status: 'streaming',
        partialAnswer: {
          ...(initialState.ai as Extract<
            InterviewViewState['ai'],
            { status: 'streaming' }
          >).partialAnswer,
          summary: 'AB',
        },
        stream: {
          ...(initialState.ai as Extract<
            InterviewViewState['ai'],
            { status: 'streaming' }
          >).stream,
          partialAnswer: {
            ...(initialState.ai as Extract<
              InterviewViewState['ai'],
              { status: 'streaming' }
            >).stream.partialAnswer,
            summary: 'AB',
          },
          deltaCount: 2,
        },
      },
    } as InterviewViewState;
    /** 中文：请求终态必须继续传播，供主屏收口状态和业务结果。 */
    const completedState: InterviewViewState = {
      ...nextStreamingState,
      status: 'generated',
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Question',
        cardId: 'card-1',
        answer: {
          summary: 'AB',
          keyPoints: [],
          explanation: 'Done',
        },
        performance: {
          totalDurationMs: 100,
          streamDeltaCount: 2,
          streamFallbackOccurred: false,
        },
      },
    } as InterviewViewState;

    const unsubscribe = subscribeMainRuntimeState({
      runtime: {
        sttStreamingMode: 'streaming_only',
        sttEvents: { onEvent: () => () => undefined },
        service: {
          subscribeMainScreenState: (
            listener: (state: InterviewViewState) => void
          ) => {
            emitViewState = listener;
            listener(initialState);
            return () => undefined;
          },
        },
      } as any,
      setViewState,
    });

    emitViewState?.(nextStreamingState);
    emitViewState?.(completedState);

    expect(setViewState).toHaveBeenCalledTimes(3);
    expect(setViewState).toHaveBeenNthCalledWith(1, initialState);
    expect(setViewState).toHaveBeenNthCalledWith(2, nextStreamingState);
    expect(setViewState).toHaveBeenNthCalledWith(3, completedState);
    unsubscribe();
  });

  it('forwards speech activity flag to state setter when provided', async () => {
    const onLevel = vi.fn();
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation(
      (
        listener: (payload: {
          level: number;
          bufferedSeconds: number;
          cloudBufferedSeconds?: number;
          speechActive?: boolean;
        }) => void
      ) => {
        listener({
          level: 0.4,
          bufferedSeconds: 8,
          cloudBufferedSeconds: 6.5,
          speechActive: false,
        });
        return () => undefined;
      }
    );

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledWith(0.4);
    expect(setSttSpeechActive).toHaveBeenCalledWith(false);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(6.5);
    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        level: 0.4,
        speechActive: false,
        bufferedSeconds: 8,
        cloudBufferedSeconds: 6.5,
        stableBufferedSeconds: 6.5,
        cloudTrackVersion: 0,
        refineState: 'idle',
        refinePatch: undefined,
      })
    );
  });

  it('forwards cloud track version into local telemetry snapshot', async () => {
    const onLevel = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation((listener: (payload: any) => void) => {
      listener({
        level: 0.55,
        bufferedSeconds: 60,
        cloudBufferedSeconds: 60,
        cloudTrackVersion: 321,
        speechActive: true,
      });
      return () => undefined;
    });

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    await Promise.resolve();

    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        cloudTrackVersion: 321,
      })
    );
  });

  it('ignores regressed cloud track version for buffered-seconds forwarding', async () => {
    const onLevel = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    type LevelPayload = {
      level: number;
      bufferedSeconds: number;
      cloudBufferedSeconds?: number;
      cloudTrackVersion?: number;
      speechActive?: boolean;
    };
    let levelListener: ((payload: LevelPayload) => void) | null = null;
    onLevel.mockImplementation((listener: (payload: any) => void) => {
      levelListener = listener;
      return () => undefined;
    });

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    if (typeof levelListener !== 'function') {
      throw new Error('onLevel listener not captured');
    }
    const emitLevel = levelListener as (payload: LevelPayload) => void;
    emitLevel({
      level: 0.5,
      bufferedSeconds: 22,
      cloudBufferedSeconds: 22,
      cloudTrackVersion: 8,
      speechActive: true,
    });
    await Promise.resolve();
    emitLevel({
      level: 0.2,
      bufferedSeconds: 3,
      cloudBufferedSeconds: 3,
      cloudTrackVersion: 2,
      speechActive: false,
    });
    await Promise.resolve();

    expect(handleSttWindowBufferedSec).toHaveBeenCalledTimes(1);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(22);
    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        cloudTrackVersion: 8,
        cloudBufferedSeconds: 22,
      })
    );
  });

  it('ignores unversioned rollback payload after versioned cloud track updates', async () => {
    const onLevel = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    type LevelPayload = {
      level: number;
      bufferedSeconds: number;
      cloudBufferedSeconds?: number;
      cloudTrackVersion?: number;
      speechActive?: boolean;
    };
    let levelListener: ((payload: LevelPayload) => void) | null = null;
    onLevel.mockImplementation((listener: (payload: LevelPayload) => void) => {
      levelListener = listener;
      return () => undefined;
    });

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    if (typeof levelListener !== 'function') {
      throw new Error('onLevel listener not captured');
    }
    const emitLevel = levelListener as (payload: LevelPayload) => void;
    emitLevel({
      level: 0.6,
      bufferedSeconds: 20,
      cloudBufferedSeconds: 20,
      cloudTrackVersion: 9,
      speechActive: true,
    });
    await Promise.resolve();
    emitLevel({
      level: 0.1,
      bufferedSeconds: 2,
      cloudBufferedSeconds: 2,
      speechActive: false,
    });
    await Promise.resolve();

    expect(handleSttWindowBufferedSec).toHaveBeenCalledTimes(1);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(20);
    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        cloudTrackVersion: 9,
        cloudBufferedSeconds: 20,
      })
    );
  });

  it('ignores unversioned jump payload after versioned baseline reset', async () => {
    const onLevel = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    type LevelPayload = {
      level: number;
      bufferedSeconds: number;
      cloudBufferedSeconds?: number;
      cloudTrackVersion?: number;
      speechActive?: boolean;
    };
    let levelListener: ((payload: LevelPayload) => void) | null = null;
    onLevel.mockImplementation((listener: (payload: LevelPayload) => void) => {
      levelListener = listener;
      return () => undefined;
    });

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    if (typeof levelListener !== 'function') {
      throw new Error('onLevel listener not captured');
    }
    const emitLevel = levelListener as (payload: LevelPayload) => void;
    emitLevel({
      level: 0.5,
      bufferedSeconds: 26,
      cloudBufferedSeconds: 26,
      cloudTrackVersion: 50,
      speechActive: true,
    });
    await Promise.resolve();
    emitLevel({
      level: 0,
      bufferedSeconds: 0,
      cloudBufferedSeconds: 0,
      cloudTrackVersion: 51,
      speechActive: false,
    });
    await Promise.resolve();
    emitLevel({
      level: 0.2,
      bufferedSeconds: 26,
      cloudBufferedSeconds: 26,
      speechActive: false,
    });
    await Promise.resolve();

    expect(handleSttWindowBufferedSec).toHaveBeenCalledTimes(2);
    expect(handleSttWindowBufferedSec).toHaveBeenNthCalledWith(1, 26);
    expect(handleSttWindowBufferedSec).toHaveBeenNthCalledWith(2, 0);
    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        cloudTrackVersion: 51,
        cloudBufferedSeconds: 0,
      })
    );
  });

  it('falls back speech activity to false on low level when payload omits it', async () => {
    const onLevel = vi.fn();
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation(
      (
        listener: (payload: {
          level: number;
          bufferedSeconds: number;
          speechActive?: boolean;
        }) => void
      ) => {
        listener({
          level: 0.05,
          bufferedSeconds: 4,
        });
        return () => undefined;
      }
    );

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledWith(0.05);
    expect(setSttSpeechActive).toHaveBeenCalledWith(false);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(4);
  });

  it('falls back speech activity to true on higher level when payload omits it', async () => {
    const onLevel = vi.fn();
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation(
      (
        listener: (payload: {
          level: number;
          bufferedSeconds: number;
          speechActive?: boolean;
        }) => void
      ) => {
        listener({
          level: 0.8,
          bufferedSeconds: 4,
        });
        return () => undefined;
      }
    );

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledWith(0.8);
    expect(setSttSpeechActive).toHaveBeenCalledWith(true);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(4);
  });

  it('coalesces multiple level events in the same tick', async () => {
    const onLevel = vi.fn();
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation(
      (
        listener: (payload: {
          level: number;
          bufferedSeconds: number;
          speechActive?: boolean;
        }) => void
      ) => {
        listener({ level: 0.1, bufferedSeconds: 1, speechActive: true });
        listener({ level: 0.6, bufferedSeconds: 2, speechActive: false });
        return () => undefined;
      }
    );

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledTimes(1);
    expect(setSttAudioLevel).toHaveBeenCalledWith(0.6);
    expect(setSttSpeechActive).toHaveBeenCalledWith(false);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(2);
  });

  it('handles payload without speechActive callback safely', async () => {
    const onLevel = vi.fn();
    const setSttAudioLevel = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation(
      (
        listener: (payload: {
          level: number;
          bufferedSeconds: number;
          speechActive?: boolean;
        }) => void
      ) => {
        listener({ level: 0.33, bufferedSeconds: 5 });
        return () => undefined;
      }
    );

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
    });

    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledWith(0.33);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(5);
  });

  it('handles payload safely when UI level setters are omitted', async () => {
    const onLevel = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();
    onLevel.mockImplementation(
      (
        listener: (payload: {
          level: number;
          bufferedSeconds: number;
          speechActive?: boolean;
        }) => void
      ) => {
        listener({ level: 0.27, bufferedSeconds: 7 });
        return () => undefined;
      }
    );

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    await Promise.resolve();

    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(7);
  });

  it('skips redundant state updates for identical level payloads', async () => {
    const listeners: Array<
      (payload: {
        level: number;
        bufferedSeconds: number;
        cloudBufferedSeconds?: number;
        speechActive?: boolean;
      }) => void
    > = [];
    const onLevel = vi.fn().mockImplementation(listener => {
      listeners.push(listener);
      return () => undefined;
    });
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    const emit = listeners[0];
    if (!emit) {
      throw new Error('onLevel listener not captured');
    }

    emit({ level: 0.5, bufferedSeconds: 9, speechActive: true });
    await Promise.resolve();
    emit({ level: 0.5, bufferedSeconds: 9, speechActive: true });
    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledTimes(1);
    expect(setSttSpeechActive).toHaveBeenCalledTimes(1);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledTimes(1);
  });

  it('does not dedupe when cloud buffered seconds changes', async () => {
    const listeners: Array<
      (payload: {
        level: number;
        bufferedSeconds: number;
        cloudBufferedSeconds?: number;
        speechActive?: boolean;
      }) => void
    > = [];
    const onLevel = vi.fn().mockImplementation(listener => {
      listeners.push(listener);
      return () => undefined;
    });
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    const emit = listeners[0];
    if (!emit) {
      throw new Error('onLevel listener not captured');
    }

    emit({
      level: 0.5,
      bufferedSeconds: 9,
      cloudBufferedSeconds: 4,
      speechActive: true,
    });
    await Promise.resolve();
    emit({
      level: 0.5,
      bufferedSeconds: 9,
      cloudBufferedSeconds: 5,
      speechActive: true,
    });
    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledTimes(2);
    expect(setSttSpeechActive).toHaveBeenCalledTimes(2);
    expect(handleSttWindowBufferedSec).toHaveBeenNthCalledWith(1, 4);
    expect(handleSttWindowBufferedSec).toHaveBeenNthCalledWith(2, 5);
  });

  it('skips duplicate initial payload after listener rebind', async () => {
    const payload = { level: 0.42, bufferedSeconds: 6, speechActive: true };
    const onLevel = vi.fn().mockImplementation(listener => {
      listener(payload);
      return () => undefined;
    });
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();

    const unsubscribeFirst = bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });
    await Promise.resolve();
    unsubscribeFirst?.();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });
    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledTimes(1);
    expect(setSttSpeechActive).toHaveBeenCalledTimes(1);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledTimes(1);
  });

  it('publishes refine telemetry from onLevel payload into local snapshot', async () => {
    const onLevel = vi.fn().mockImplementation(listener => {
      listener({
        level: 0.5,
        bufferedSeconds: 6,
        cloudBufferedSeconds: 6,
        speechActive: true,
        refine: {
          state: 'patched',
          patch: {
            kind: 'tighten',
            startMs: 1200,
            endMs: 2400,
          },
        },
      });
      return () => undefined;
    });
    const handleSttWindowBufferedSec = vi.fn();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    await Promise.resolve();

    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        refineState: 'patched',
        refinePatch: {
          kind: 'tighten',
          startMs: 1200,
          endMs: 2400,
        },
      })
    );
  });

  it('does not dedupe repeated refine patch when refine seq changes', async () => {
    const listeners: Array<
      (payload: {
        level: number;
        bufferedSeconds: number;
        cloudBufferedSeconds?: number;
        speechActive?: boolean;
        refine?: {
          state: 'idle' | 'running' | 'patched' | 'degraded';
          patch?: {
            kind: 'drop' | 'tighten' | 'unchanged';
            startMs: number;
            endMs: number;
            seq?: number;
          };
        };
      }) => void
    > = [];
    const onLevel = vi.fn().mockImplementation(listener => {
      listeners.push(listener);
      return () => undefined;
    });
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    const emit = listeners[0];
    if (!emit) {
      throw new Error('onLevel listener not captured');
    }

    emit({
      level: 0.5,
      bufferedSeconds: 9,
      cloudBufferedSeconds: 9,
      speechActive: true,
      refine: {
        state: 'patched',
        patch: {
          kind: 'tighten',
          startMs: 1000,
          endMs: 2000,
          seq: 1,
        },
      },
    });
    await Promise.resolve();
    emit({
      level: 0.5,
      bufferedSeconds: 9,
      cloudBufferedSeconds: 9,
      speechActive: true,
      refine: {
        state: 'patched',
        patch: {
          kind: 'tighten',
          startMs: 1000,
          endMs: 2000,
          seq: 2,
        },
      },
    });
    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledTimes(2);
    expect(setSttSpeechActive).toHaveBeenCalledTimes(2);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledTimes(2);
  });

  it('forces zero telemetry when runtime STT state is idle', async () => {
    const listeners: Array<
      (payload: {
        level: number;
        bufferedSeconds: number;
        cloudBufferedSeconds?: number;
        speechActive?: boolean;
      }) => void
    > = [];
    const onLevel = vi.fn().mockImplementation(listener => {
      listeners.push(listener);
      return () => undefined;
    });
    const setSttAudioLevel = vi.fn();
    const setSttSpeechActive = vi.fn();
    const handleSttWindowBufferedSec = vi.fn();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
          getViewState: () => ({
            stt: { status: 'idle' },
          }),
        },
      } as any,
      setSttAudioLevel,
      setSttSpeechActive,
    });

    const emit = listeners[0];
    if (!emit) {
      throw new Error('onLevel listener not captured');
    }
    emit({
      level: 0.66,
      bufferedSeconds: 12,
      cloudBufferedSeconds: 12,
      speechActive: true,
    });
    await Promise.resolve();

    expect(setSttAudioLevel).toHaveBeenCalledWith(0);
    expect(setSttSpeechActive).toHaveBeenCalledWith(false);
    expect(handleSttWindowBufferedSec).toHaveBeenCalledWith(0);
    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        level: 0,
        speechActive: false,
        bufferedSeconds: 0,
        cloudBufferedSeconds: 0,
        stableBufferedSeconds: 0,
        cloudTrackVersion: 0,
        refineState: 'idle',
        refinePatch: undefined,
      })
    );
  });

  it('does not dedupe away updates when only stable buffered seconds changes', async () => {
    const listeners: Array<
      (payload: {
        level: number;
        bufferedSeconds: number;
        cloudBufferedSeconds?: number;
        stableBufferedSeconds?: number;
        speechActive?: boolean;
      }) => void
    > = [];
    const onLevel = vi.fn().mockImplementation(listener => {
      listeners.push(listener);
      return () => undefined;
    });
    const handleSttWindowBufferedSec = vi.fn();

    bindSttLevelListener({
      app: {
        stt: { onLevel },
      } as unknown as typeof window.App,
      runtime: {
        service: {
          handleSttWindowBufferedSec,
        },
      } as any,
    });

    const emit = listeners[0];
    if (!emit) {
      throw new Error('onLevel listener not captured');
    }

    emit({
      level: 0.42,
      bufferedSeconds: 22,
      cloudBufferedSeconds: 22,
      stableBufferedSeconds: 8,
      speechActive: true,
    });
    await Promise.resolve();

    emit({
      level: 0.42,
      bufferedSeconds: 22,
      cloudBufferedSeconds: 22,
      stableBufferedSeconds: 12,
      speechActive: true,
    });
    await Promise.resolve();

    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        stableBufferedSeconds: 12,
      })
    );
  });
});
