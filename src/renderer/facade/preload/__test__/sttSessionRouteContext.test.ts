import { describe, expect, it } from 'vitest';

import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttProviderId } from 'shared/stt/types';

import {
  createSttSessionRouteContext,
  isSameSttCapabilityRoute,
} from '../sttSessionRouteContext';
import { createSttCapabilitySelectionKey } from 'shared/stt/capabilityRoute';

const createRoute = (
  /** 中文：本次测试会话选择的 Provider。 */
  providerId: SttProviderId
): SttCapabilityRoute => ({
  domain: 'stt',
  providerId,
  serviceId: providerId === 'macos' ? 'macos-native' : providerId === 'openai' ? 'openai-window' : 'tencent-sentence',
  executionKind: providerId === 'macos' ? 'local_session' : 'unary',
  /** 中文：会话上下文测试固定使用设备音频来源。 */
  audioSource: 'audio_device',
  source: providerId === 'macos' ? 'local' : 'byok',
  mode: providerId === 'tencent-asr' ? 'sentence_window_commit' : 'continuous_stream',
  model: providerId === 'macos' ? null : 'test-model',
  selectionKey: `stt:${providerId}`,
  fallbackReason: null,
});

describe('createSttSessionRouteContext', () => {
  it('keeps the started session route stable after the next route is selected', () => {
    const context = createSttSessionRouteContext();
    const first = context.begin(createRoute('openai'));

    context.begin(createRoute('tencent-asr'));

    expect(first.route.providerId).toBe('openai');
    expect(context.current()?.route.providerId).toBe('tencent-asr');
  });

  it('does not let an older session end a newer session', () => {
    const context = createSttSessionRouteContext();
    const first = context.begin(createRoute('openai'));
    const second = context.begin(createRoute('tencent-asr'));

    context.end(first.generation);

    expect(context.current()).toBe(second);
  });

  it('returns an immutable route snapshot', () => {
    const context = createSttSessionRouteContext();
    const snapshot = context.begin(createRoute('openai'));

    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.route)).toBe(true);
  });

  it('为每个活动会话分配独立的跨进程会话身份', () => {
    const context = createSttSessionRouteContext();
    const first = context.begin(createRoute('openai'));
    const second = context.begin(createRoute('tencent-asr'));

    expect(first.sessionId).toMatch(/^stt-session-/);
    expect(first.scopeKey).toBe(`stt-scope-${first.sessionId}`);
    expect(second.sessionId).not.toBe(first.sessionId);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(second)).toBe(true);
  });

  it('把音频来源纳入路由身份，避免不同来源复用同一会话', () => {
    const microphoneRoute = {
      ...createRoute('openai'),
      /** 中文：第一条路由使用麦克风来源。 */
      audioSource: 'microphone' as const,
    };
    const systemAudioRoute = {
      ...microphoneRoute,
      /** 中文：第二条路由切换为系统音频来源。 */
      audioSource: 'system_audio' as const,
    };

    expect(isSameSttCapabilityRoute(microphoneRoute, systemAudioRoute)).toBe(
      false
    );
    expect(
      createSttCapabilitySelectionKey(
        'openai',
        'byok',
        'test-model',
        'openai-window',
        'microphone'
      )
    ).not.toBe(
      createSttCapabilitySelectionKey(
        'openai',
        'byok',
        'test-model',
        'openai-window',
        'system_audio'
      )
    );
  });
});
