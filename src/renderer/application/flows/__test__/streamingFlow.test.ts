// Tests for streaming session helpers.
import { describe, expect, it, vi } from 'vitest';
import {
  cancelStreamingSession,
  startStreamingSession,
  stopStreamingSession,
} from '../shared/streamingFlow';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';

const testRoute: SttCapabilityRoute = {
  /** 中文：测试路由属于 STT 能力域。 */
  domain: 'stt' as const,
  /** 中文：测试流式会话使用设置层选定的 Provider。 */
  providerId: 'openai' as const,
  /** 中文：测试使用 OpenAI 当前窗口服务。 */
  serviceId: 'openai-window',
  /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：测试流式会话使用设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：测试流式会话使用 BYOK 来源。 */
  source: 'byok' as const,
  /** 中文：测试流式会话使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：测试流式会话使用的模型。 */
  model: 'whisper-1',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:openai:byok:whisper-1',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
};

const createSession = () => ({
  stop: vi.fn().mockResolvedValue(undefined),
  cancel: vi.fn().mockResolvedValue(undefined),
  unsubscribe: vi.fn(),
  write: vi.fn(),
});

describe('streamingFlow', () => {
  it('does not start without a facade', () => {
    const deps = {
      sttEventSubscriptionFacade: undefined,
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => undefined),
      setSession: vi.fn(),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    startStreamingSession(deps, testRoute);

    expect(deps.setSession).not.toHaveBeenCalled();
  });

  it('does not start when already active', () => {
    const deps = {
      sttEventSubscriptionFacade: { subscribe: vi.fn() },
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => createSession()),
      setSession: vi.fn(),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    startStreamingSession(deps, testRoute);

    expect(deps.sttEventSubscriptionFacade.subscribe).not.toHaveBeenCalled();
  });

  it('does not start in batch-only mode', () => {
    const deps = {
      sttEventSubscriptionFacade: { subscribe: vi.fn() },
      sttStreamingMode: 'batch_only' as const,
      getSession: vi.fn(() => undefined),
      setSession: vi.fn(),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    startStreamingSession(deps, testRoute);

    expect(deps.sttEventSubscriptionFacade.subscribe).not.toHaveBeenCalled();
  });

  it('passes the frozen STT route into the streaming session', () => {
    const session = createSession();
    const startStreaming = vi.fn().mockReturnValue(session);
    const deps = {
      sttEventSubscriptionFacade: { subscribe: startStreaming },
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => undefined),
      setSession: vi.fn(),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };
    const route: SttCapabilityRoute = {
      /** 中文：测试路由属于 STT 能力域。 */
      domain: 'stt' as const,
      /** 中文：测试流式会话使用设置层选定的 Provider。 */
      providerId: 'openai' as const,
      /** 中文：测试使用 OpenAI 当前窗口服务。 */
      serviceId: 'openai-window',
      /** 中文：OpenAI 当前窗口服务采用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：测试替换路由继续使用设备音频来源。 */
      audioSource: 'audio_device',
      /** 中文：测试路由使用 BYOK，不进入平台计费。 */
      source: 'byok' as const,
      /** 中文：测试路由使用连续音频调度模式。 */
      mode: 'continuous_stream',
      /** 中文：测试流式会话使用的模型。 */
      model: 'whisper-1',
      /** 中文：测试路由的稳定选择身份。 */
      selectionKey: 'stt:openai:byok:whisper-1',
      /** 中文：测试不模拟设置阶段自动降级。 */
      fallbackReason: null,
    };

    startStreamingSession(deps, route);

    expect(startStreaming).toHaveBeenCalledWith(expect.any(Function), route);
  });

  it('forwards partial and final events', () => {
    let callback: ((event: any) => void) | undefined;
    let currentSession: ReturnType<typeof createSession> | undefined;
    const deps = {
      sttEventSubscriptionFacade: {
        subscribe: vi.fn(listener => {
          callback = listener;
          const session = createSession();
          currentSession = session;
          return session;
        }),
      },
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => currentSession),
      setSession: vi.fn(next => {
        currentSession = next;
      }),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    startStreamingSession(deps, testRoute);
    callback?.({ type: 'partial', text: 'hi' });
    callback?.({ type: 'final', text: 'done' });

    expect(deps.onPartial).toHaveBeenCalledWith('hi');
    expect(deps.onFinal).toHaveBeenCalledWith('done');
  });

  it('forwards the generic segment identity with streaming text events', () => {
    let callback: ((event: any) => void) | undefined;
    let currentSession: ReturnType<typeof createSession> | undefined;
    const deps = {
      sttEventSubscriptionFacade: {
        subscribe: vi.fn(listener => {
          callback = listener;
          const session = createSession();
          currentSession = session;
          return session;
        }),
      },
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => currentSession),
      setSession: vi.fn(next => {
        currentSession = next;
      }),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    const segmentIdentity = {
      /** 中文：测试分段身份用于验证流式桥接不丢失边界信息。 */
      sessionId: 'stt-session-1',
      segmentId: 3,
      revision: 1,
    };
    startStreamingSession(deps, testRoute);
    callback?.({
      type: 'partial',
      text: 'partial',
      textMode: 'replace',
      segmentIdentity,
    });
    callback?.({ type: 'final', text: 'final', segmentIdentity });

    expect(deps.onPartial).toHaveBeenCalledWith('partial', {
      /** 中文：流式事件的替换语义必须传到业务 Controller。 */
      replace: true,
      segmentIdentity,
    });
    expect(deps.onFinal).toHaveBeenCalledWith('final', { segmentIdentity });
  });

  it('maps streaming errors and stops the session', async () => {
    const session = createSession();
    let callback: ((event: any) => void) | undefined;
    let currentSession: typeof session | undefined;
    const deps = {
      sttEventSubscriptionFacade: {
        subscribe: vi.fn(listener => {
          callback = listener;
          currentSession = session;
          return session;
        }),
      },
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => currentSession),
      setSession: vi.fn(next => {
        currentSession = next;
      }),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    startStreamingSession(deps, testRoute);
    callback?.({ type: 'error', error: { retryable: true } });

    await Promise.resolve();

    expect(session.stop).toHaveBeenCalledTimes(1);
    expect(session.unsubscribe).toHaveBeenCalledTimes(1);
    expect(deps.onError).toHaveBeenCalledWith({ code: 'retryable' });
  });

  it('stops and cancels active sessions', async () => {
    const session = createSession();
    let currentSession: typeof session | undefined = session;
    const deps = {
      sttEventSubscriptionFacade: undefined,
      sttStreamingMode: 'streaming_only' as const,
      getSession: vi.fn(() => currentSession),
      setSession: vi.fn(next => {
        currentSession = next;
      }),
      onPartial: vi.fn(),
      onFinal: vi.fn(),
      onError: vi.fn(),
    };

    await stopStreamingSession(deps);
    expect(session.stop).toHaveBeenCalledTimes(1);

    currentSession = session;
    await cancelStreamingSession(deps);
    expect(session.cancel).toHaveBeenCalledTimes(1);
  });
});
