// Unit tests for the application-layer STT event subscription test source.
import { describe, expect, it } from 'vitest';

import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { MockSttEventSubscription } from './MockSttEventSubscription';

const testRoute: SttCapabilityRoute = Object.freeze({
  /** 中文：测试路由属于 STT 能力域。 */
  domain: 'stt' as const,
  /** 中文：测试订阅会话使用 OpenAI Provider。 */
  providerId: 'openai' as const,
  /** 中文：测试订阅会话使用 OpenAI 窗口服务。 */
  serviceId: 'openai-window',
  /** 中文：测试路由对应单次执行形态。 */
  executionKind: 'unary',
  /** 中文：测试订阅会话使用设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：测试订阅会话使用 BYOK 来源。 */
  source: 'byok' as const,
  /** 中文：测试订阅会话使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：测试订阅会话使用的模型。 */
  model: 'whisper-1',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:openai:byok:whisper-1',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
});

describe('MockSttEventSubscription', () => {
  it('按虚拟音频写入顺序发出预设 partial 和 final 事件', () => {
    const events: string[] = [];
    const source = new MockSttEventSubscription({
      chunkEvents: [
        [{ type: 'partial', text: 'hello' }],
        [{ type: 'final', text: 'hello world' }],
      ],
    });
    const session = source.subscribe(event => {
      if (event.type !== 'error') {
        events.push(`${event.type}:${event.text}`);
      }
    }, testRoute);

    session.write(new Uint8Array([1, 2, 3]));
    session.write(new Uint8Array([1, 2, 3]));

    expect(events).toEqual(['partial:hello', 'final:hello world']);
  });

  it('取消后停止发出事件', async () => {
    const events: string[] = [];
    const source = new MockSttEventSubscription({
      chunkEvents: [[{ type: 'partial', text: 'first' }]],
    });
    const session = source.subscribe(event => {
      events.push(event.type);
    }, testRoute);

    session.write(new Uint8Array([1, 2, 3]));
    await session.cancel();
    session.write(new Uint8Array([1, 2, 3]));

    expect(events).toContain('partial');
    expect(events).toContain('error');
    expect(events).toHaveLength(2);
  });
});
