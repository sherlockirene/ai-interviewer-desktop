import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { describe, expect, it, vi } from 'vitest';

import { createPreloadSttEventBridge } from '../preloadInterviewFacade.events';
import { createSttSessionRouteContext } from '../../sttSessionRouteContext';

const createRoute = (
  /** 中文：本次事件会话选择的 Provider。 */
  providerId: 'macos' | 'tencent-asr'
): SttCapabilityRoute => ({
  domain: 'stt',
  providerId,
  serviceId: providerId === 'macos' ? 'macos-native' : 'tencent-sentence',
  executionKind: providerId === 'macos' ? 'local_session' : 'unary',
  /** 中文：事件映射测试固定使用设备音频来源。 */
  audioSource: 'audio_device',
  source: providerId === 'macos' ? 'local' : 'server',
  mode: providerId === 'macos' ? 'continuous_stream' : 'sentence_window_commit',
  model: providerId === 'macos' ? null : 'sentence-model',
  selectionKey: `stt:${providerId}`,
  fallbackReason: null,
});

describe('createPreloadSttEventBridge', () => {
  it('转发已由 Preload 投影的 macOS 事件并保留文本语义和分段元数据', () => {
    let emitPartial:
      | ((
          text: string,
          context?: {
            sessionGeneration: number;
            scopeKey: string;
            sessionId: string;
          },
          providerMeta?: { providerId: string; raw?: unknown },
          segmentIdentity?: {
            sessionId: string;
            segmentId: number;
            revision?: number;
          },
          textMode?: 'append' | 'replace'
        ) => void)
      | undefined;
    const listener = vi.fn();
    const sessionRouteContext = createSttSessionRouteContext();
    sessionRouteContext.begin(createRoute('macos'));
    const bridge = createPreloadSttEventBridge({
      baseSttEvents: {
        onPartial: vi.fn(listener => {
          emitPartial = listener;
          return () => undefined;
        }),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      sessionRouteContext,
    });
    bridge.onEvent(listener);
    const session = sessionRouteContext.current();
    if (!session) throw new Error('测试会话上下文未建立');
    const event = {
      sessionId: session.sessionId,
      segmentId: 1,
      revision: 1,
      kind: 'partial' as const,
      text: '临时',
    };
    emitPartial?.('临时', {
        sessionGeneration: session.generation,
        scopeKey: session.scopeKey,
        sessionId: session.sessionId,
      }, {
        providerId: 'macos',
        raw: event,
      }, {
        sessionId: session.sessionId,
        segmentId: event.segmentId,
        revision: event.revision,
      },
      'replace'
    );

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'partial',
        text: '临时',
        textMode: 'replace',
        segmentIdentity: {
          sessionId: event.sessionId,
          segmentId: event.segmentId,
          revision: event.revision,
        },
        providerMeta: { providerId: 'macos', raw: event },
      })
    );
  });

  it('drops an event that only carries a generation without full session identity', () => {
    let emitPartial:
      | ((text: string, context?: { sessionGeneration: number }) => void)
      | undefined;
    const listener = vi.fn();
    const sessionRouteContext = createSttSessionRouteContext();
    const session = sessionRouteContext.begin(createRoute('tencent-asr'));
    const bridge = createPreloadSttEventBridge({
      baseSttEvents: {
        onPartial: vi.fn(nextListener => {
          emitPartial = nextListener;
          return () => undefined;
        }),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      sessionRouteContext,
    });
    bridge.onEvent(listener);

    emitPartial?.('缺少会话身份', { sessionGeneration: session.generation });

    expect(listener).not.toHaveBeenCalled();
  });

  it('drops a macOS event with a reused generation but different session identity', () => {
    let emitPartial:
      | ((
          text: string,
          context?: {
            sessionGeneration: number;
            scopeKey: string;
            sessionId: string;
          },
          providerMeta?: { providerId: string; raw?: unknown }
        ) => void)
      | undefined;
    const listener = vi.fn();
    const sessionRouteContext = createSttSessionRouteContext();
    const session = sessionRouteContext.begin(createRoute('macos'));
    const bridge = createPreloadSttEventBridge({
      baseSttEvents: {
        onPartial: vi.fn(listener => {
          emitPartial = listener;
          return () => undefined;
        }),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      sessionRouteContext,
    });
    bridge.onEvent(listener);

    emitPartial?.('迟到文本', {
        sessionGeneration: session.generation,
        scopeKey: 'stt-scope-other',
        sessionId: 'stt-session-other',
      }, {
        providerId: 'macos',
        raw: {
        sessionId: 'native-session-1',
        segmentId: 1,
        revision: 1,
        kind: 'partial',
        text: '迟到文本',
      },
      }
    );

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps event normalization on the active session after settings change', () => {
    let emitPartial:
      | ((
          text: string,
          context?: {
            sessionGeneration: number;
            scopeKey: string;
            sessionId: string;
          }
        ) => void)
      | undefined;
    const sessionRouteContext = createSttSessionRouteContext();
    const session = sessionRouteContext.begin(createRoute('tencent-asr'));
    const bridge = createPreloadSttEventBridge({
      baseSttEvents: {
        onPartial: vi.fn(listener => {
          emitPartial = listener;
          return () => undefined;
        }),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      sessionRouteContext,
    });
    const listener = vi.fn();
    bridge.onEvent(listener);

    // 中文：模拟设置页已改成 macOS，但当前 Tencent 会话尚未结束。
    emitPartial?.('第一段', {
      sessionGeneration: session.generation,
      scopeKey: session.scopeKey,
      sessionId: session.sessionId,
    });

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'partial',
        text: '第一段',
        providerMeta: { providerId: 'tencent-asr' },
      })
    );
  });

  it('drops events that arrive after the active session has ended', () => {
    let emitPartial:
      | ((
          text: string,
          context?: {
            sessionGeneration: number;
            scopeKey: string;
            sessionId: string;
          }
        ) => void)
      | undefined;
    const sessionRouteContext = createSttSessionRouteContext();
    const session = sessionRouteContext.begin(createRoute('tencent-asr'));
    const bridge = createPreloadSttEventBridge({
      baseSttEvents: {
        onPartial: vi.fn(listener => {
          emitPartial = listener;
          return () => undefined;
        }),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      sessionRouteContext,
    });
    const listener = vi.fn();
    bridge.onEvent(listener);

    emitPartial?.('活动会话内容', {
      sessionGeneration: session.generation,
      scopeKey: session.scopeKey,
      sessionId: session.sessionId,
    });
    sessionRouteContext.end(session.generation);
    emitPartial?.('迟到内容', {
      sessionGeneration: session.generation,
      scopeKey: session.scopeKey,
      sessionId: session.sessionId,
    });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ text: '活动会话内容' })
    );
  });

  it('drops an old session event after a new session has started', () => {
    let emitPartial:
      | ((
          text: string,
          context?: {
            sessionGeneration: number;
            scopeKey: string;
            sessionId: string;
          }
        ) => void)
      | undefined;
    const sessionRouteContext = createSttSessionRouteContext();
    const firstSession = sessionRouteContext.begin(createRoute('tencent-asr'));
    const bridge = createPreloadSttEventBridge({
      baseSttEvents: {
        onPartial: vi.fn(listener => {
          emitPartial = listener;
          return () => undefined;
        }),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn(() => () => undefined),
      },
      sessionRouteContext,
    });
    const listener = vi.fn();
    bridge.onEvent(listener);

    emitPartial?.('第一会话内容', {
      sessionGeneration: firstSession.generation,
      scopeKey: firstSession.scopeKey,
      sessionId: firstSession.sessionId,
    });
    sessionRouteContext.end(firstSession.generation);
    const secondSession = sessionRouteContext.begin(createRoute('tencent-asr'));

    // 中文：模拟第一会话的迟到事件在第二会话已启动后才抵达。
    emitPartial?.('第一会话迟到内容', {
      sessionGeneration: firstSession.generation,
      scopeKey: firstSession.scopeKey,
      sessionId: firstSession.sessionId,
    });
    emitPartial?.('第二会话内容', {
      sessionGeneration: secondSession.generation,
      scopeKey: secondSession.scopeKey,
      sessionId: secondSession.sessionId,
    });

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ text: '第一会话内容' })
    );
    expect(listener).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ text: '第二会话内容' })
    );
  });
});
