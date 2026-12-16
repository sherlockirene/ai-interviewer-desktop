// Unit tests for the renderer projection over the unified STT event bridge.
import { describe, expect, it, vi } from 'vitest';

import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttEventContext,
  SttStreamingEvent,
} from 'shared/stt/types';
import type {
  SttUnifiedEvent,
  SttUnifiedEventBridge,
} from '../stt/sttProviderTypes';
import { PreloadSttEventSubscriptionSource } from '../preload/sttEventSubscriptionFacade';
import { createSttSessionRouteContext } from '../preload/sttSessionRouteContext';

type EventBridgeHarness = {
  bridge: SttUnifiedEventBridge;
  emit: (event: SttUnifiedEvent) => void;
  subscribed: ReturnType<typeof vi.fn>;
};

/** 中文：测试构造事件时保留各事件分支自己的字段，避免联合类型被压成公共字段。 */
type SttUnifiedEventPayload =
  | Omit<Extract<SttUnifiedEvent, { kind: 'partial' }>, 'context' | 'sessionGeneration'>
  | Omit<Extract<SttUnifiedEvent, { kind: 'final' }>, 'context' | 'sessionGeneration'>
  | Omit<Extract<SttUnifiedEvent, { kind: 'error' }>, 'context' | 'sessionGeneration'>;

const createEventBridge = (): EventBridgeHarness => {
  let listener: ((event: SttUnifiedEvent) => void) | undefined;
  const subscribed = vi.fn();
  const bridge: SttUnifiedEventBridge = {
    onEvent: nextListener => {
      listener = nextListener;
      subscribed();
      return () => {
        listener = undefined;
      };
    },
  };
  return {
    bridge,
    emit: event => listener?.(event),
    subscribed,
  };
};

const createSessionRoute = (
  /** 中文：测试使用的 STT Provider。 */
  providerId: 'macos' | 'tencent-asr'
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：本次流式会话使用的 Provider。 */
    providerId,
    /** 中文：测试会话使用 Provider 下的当前 STT 服务。 */
    serviceId: providerId === 'macos' ? 'macos-native' : 'tencent-sentence',
    /** 中文：本地服务使用会话形态，云端测试服务使用单次形态。 */
    executionKind: providerId === 'macos' ? 'local_session' : 'unary',
    /** 中文：事件订阅会话固定使用设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：macOS 使用本地能力，云端测试使用 Server 能力。 */
    source: providerId === 'macos' ? ('local' as const) : ('server' as const),
    /** 中文：本地连续会话和云端句窗服务使用各自模式。 */
    mode: providerId === 'macos' ? 'continuous_stream' : 'sentence_window_commit',
    /** 中文：本地能力没有模型，云端测试使用固定模型。 */
    model: providerId === 'macos' ? null : 'sentence-model',
    /** 中文：用于测试与会话日志关联的稳定选择身份。 */
    selectionKey: `stt:${providerId}`,
    /** 中文：测试不模拟设置阶段自动降级。 */
    fallbackReason: null,
  });

const createSessionRouteContext = (providerId: 'macos' | 'tencent-asr') => {
  const context = createSttSessionRouteContext();
  context.begin(createSessionRoute(providerId));
  return context;
};

const createEvent = (
  /** 中文：统一事件使用的完整 STT 会话身份或路由快照。 */
  context:
    | SttEventContext
    | { generation: number; scopeKey: string; sessionId: string },
  /** 中文：统一事件的业务阶段。 */
  event: SttUnifiedEventPayload
): SttUnifiedEvent => {
  const eventContext: SttEventContext =
    'generation' in context
      ? {
          sessionGeneration: context.generation,
          scopeKey: context.scopeKey,
          sessionId: context.sessionId,
        }
      : context;
  return {
    ...event,
    context: eventContext,
    sessionGeneration: eventContext.sessionGeneration,
  } as SttUnifiedEvent;
};

describe('PreloadSttEventSubscriptionSource', () => {
  it('只把统一事件桥投影为流式展示事件', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('tencent-asr');
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn<(event: SttStreamingEvent) => void>();
    source.subscribe(onEvent, createSessionRoute('tencent-asr'));

    events.emit(
      createEvent(session, {
        kind: 'partial',
        text: '你好',
        textMode: 'replace',
        segmentIdentity: {
          sessionId: 'stt-session-1',
          segmentId: 7,
          revision: 2,
        },
      })
    );
    events.emit(
      createEvent(session, {
        kind: 'final',
        text: '你好世界',
        segmentIdentity: {
          sessionId: 'stt-session-1',
          segmentId: 7,
          revision: 3,
        },
      })
    );
    events.emit(
      createEvent(session, {
        kind: 'error',
        error: { code: 'retryable' },
      })
    );

    expect(events.subscribed).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenNthCalledWith(1, {
      type: 'partial',
      text: '你好',
      textMode: 'replace',
      segmentIdentity: {
        sessionId: 'stt-session-1',
        segmentId: 7,
        revision: 2,
      },
    });
    expect(onEvent).toHaveBeenNthCalledWith(2, {
      type: 'final',
      text: '你好世界',
      segmentIdentity: {
        sessionId: 'stt-session-1',
        segmentId: 7,
        revision: 3,
      },
    });
    expect(onEvent).toHaveBeenNthCalledWith(3, {
      type: 'error',
      error: {
        code: 'provider_error',
        message: 'retryable',
        retryable: true,
        appCode: 'retryable',
      },
    });
  });

  it('停止流式展示后解除统一事件订阅', async () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('tencent-asr');
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn();
    const subscription = source.subscribe(
      onEvent,
      createSessionRoute('tencent-asr')
    );

    await subscription.stop();
    events.emit(
      createEvent(session, {
        kind: 'partial',
        text: '停止后的迟到内容',
      })
    );

    expect(onEvent).not.toHaveBeenCalled();
  });

  it('活动会话结束后丢弃统一事件桥中的迟到事件', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('tencent-asr');
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn();
    source.subscribe(onEvent, createSessionRoute('tencent-asr'));

    events.emit(
      createEvent(session, {
        kind: 'partial',
        text: '活动会话',
      })
    );
    sessionRouteContext.end(session.generation);
    events.emit(
      createEvent(session, {
        kind: 'partial',
        text: '迟到事件',
      })
    );

    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith({
      type: 'partial',
      text: '活动会话',
    });
  });

  it('新会话开始后丢弃旧代际事件', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('tencent-asr');
    const firstSession = sessionRouteContext.current();
    if (!firstSession) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn();
    source.subscribe(onEvent, createSessionRoute('tencent-asr'));

    events.emit(
      createEvent(firstSession, {
        kind: 'partial',
        text: '第一代内容',
      })
    );
    sessionRouteContext.end(firstSession.generation);
    const secondSession = sessionRouteContext.begin(
      createSessionRoute('tencent-asr')
    );
    events.emit(
      createEvent(firstSession, {
        kind: 'partial',
        text: '旧会话迟到内容',
      })
    );
    events.emit(
      createEvent(secondSession, {
        kind: 'partial',
        text: '第二代内容',
      })
    );

    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith({
      type: 'partial',
      text: '第一代内容',
    });
  });

  it('丢弃作用域或会话身份不匹配的统一事件', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('tencent-asr');
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn();
    source.subscribe(onEvent, createSessionRoute('tencent-asr'));

    events.emit(
      createEvent(
        {
          ...session,
          scopeKey: 'stt-scope-other',
          sessionId: 'stt-session-other',
        },
        {
          kind: 'partial',
          text: '错误身份内容',
        }
      )
    );

    expect(onEvent).not.toHaveBeenCalled();
  });

  it('缺少完整会话身份时丢弃统一事件', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('tencent-asr');
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn();
    source.subscribe(onEvent, createSessionRoute('tencent-asr'));

    events.emit(
      createEvent(
        {
          /** 中文：故意只保留代次，验证边界不会放行不完整身份。 */
          sessionGeneration: session.generation,
        },
        {
          kind: 'partial',
          text: '缺少完整身份',
        }
      )
    );

    expect(onEvent).not.toHaveBeenCalled();
  });

  it('没有统一事件桥时明确报告不可用，而不读取 window.App', () => {
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext: createSessionRouteContext('tencent-asr'),
    });
    const onEvent = vi.fn();

    source.subscribe(onEvent, createSessionRoute('tencent-asr'));

    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: {
        code: 'provider_error',
        message: 'Streaming bridge unavailable.',
        retryable: false,
      },
    });
  });

  it('没有预先建立会话时先绑定显式路由再订阅统一事件', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSttSessionRouteContext();
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });
    const onEvent = vi.fn();
    const route = createSessionRoute('tencent-asr');

    source.subscribe(onEvent, route);
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    events.emit(
      createEvent(session, {
        kind: 'partial',
        text: '启动前已绑定',
      })
    );

    expect(session.route).toEqual(route);
    expect(onEvent).toHaveBeenCalledWith({
      type: 'partial',
      text: '启动前已绑定',
    });
  });

  it('流式入口复用调用方已经建立的会话代际', () => {
    const events = createEventBridge();
    const sessionRouteContext = createSessionRouteContext('macos');
    const existing = sessionRouteContext.current();
    if (!existing) throw new Error('测试会话上下文未建立');
    const source = new PreloadSttEventSubscriptionSource({
      sessionRouteContext,
      eventBridge: events.bridge,
    });

    source.subscribe(() => undefined, createSessionRoute('macos'));
    events.emit(
      createEvent(existing, {
        kind: 'partial',
        text: '复用同一代际',
      })
    );

    expect(sessionRouteContext.current()?.generation).toBe(existing.generation);
  });
});
