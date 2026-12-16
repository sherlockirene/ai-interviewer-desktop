import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { createSttCapabilitySelectionKey } from 'shared/stt/capabilityRoute';
import type {
  SttStreamingEvent,
} from 'shared/stt/types';
import { AiSessionController } from '../controllers/AiSessionController';
// Shared test helpers for InterviewApplicationService specs.
import { vi } from 'vitest';
import type {
  MockSttEventSubscription,
  MockSttEventSubscriptionSession,
} from './MockSttEventSubscription';

export const sampleAnswer = {
  summary: 'Use token buckets per tenant.',
  keyPoints: ['Refill tokens on interval', 'Store counters in Redis'],
  explanation: 'Token buckets allow bursts while enforcing average limits.',
};

export const createSttFacade = () => ({
  startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
  stopListening: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn().mockResolvedValue(undefined),
});

/** 中文：应用服务测试沿用设置默认的 macOS STT 路由。 */
export const testSttRoute: SttCapabilityRoute = Object.freeze({
  /** 中文：测试路由属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：默认测试使用本机 macOS 识别。 */
  providerId: 'macos',
  /** 中文：默认测试使用 macOS 原生 STT 服务。 */
  serviceId: 'macos-native',
  /** 中文：macOS 服务采用本地会话执行形态。 */
  executionKind: 'local_session',
  /** 中文：实时应用服务测试固定使用设备音频来源。 */
  audioSource: 'audio_device',
  /** 中文：本机识别不进入云端计费。 */
  source: 'local',
  /** 中文：默认测试会话使用连续音频调度模式。 */
  mode: 'continuous_stream',
  /** 中文：本机识别没有远端模型。 */
  model: null,
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:macos:local:',
  /** 中文：测试不模拟自动降级。 */
  fallbackReason: null,
});

/** 中文：按测试选择生成完整的 STT 路由，避免测试通过隐式 Provider 状态启动。 */
export const createTestSttRoute = (
  /** 中文：本次测试会话显式选择的 STT Provider。 */
  providerId: SttCapabilityRoute['providerId']
): SttCapabilityRoute => {
  const source = providerId === 'macos' ? 'local' : 'server';
  const model = providerId === 'macos' ? null : 'test-stt-model';
  return Object.freeze({
    /** 中文：测试路由属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：测试会话实际选择的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId: providerId === 'macos' ? 'macos-native' : 'tencent-sentence',
    /** 中文：本地服务使用会话形态，云端测试服务使用单次形态。 */
    executionKind: providerId === 'macos' ? 'local_session' : 'unary',
    /** 中文：实时应用测试把音频设备来源冻结在会话路由中。 */
    audioSource: 'audio_device',
    /** 中文：云端测试使用 Server 来源，本地测试使用 macOS local。 */
    source,
    /** 中文：本地连续会话与云端句窗服务使用各自调度模式。 */
    mode: providerId === 'macos' ? 'continuous_stream' : 'sentence_window_commit',
    /** 中文：测试会话实际使用的模型；本地能力没有远端模型。 */
    model,
    /** 中文：用于断言请求选择和会话关联的稳定身份。 */
    selectionKey: createSttCapabilitySelectionKey(providerId, source, model),
    /** 中文：测试不模拟设置同步阶段的自动降级。 */
    fallbackReason: null,
  });
};

export const baseStreamChunk = new Uint8Array([9, 8, 7]);

export const createEventSubscriptionFacade = (
  /** 中文：测试用事件订阅源；不模拟 Provider 协议或底层请求。 */
  source: MockSttEventSubscription
) => {
  let session: MockSttEventSubscriptionSession | null = null;
  const facade = {
    subscribe: (
      /** 中文：接收测试用归一化 STT 事件。 */
      onEvent: (event: SttStreamingEvent) => void,
      /** 中文：传入当前冻结路由，验证订阅边界不读取设置。 */
      route: SttCapabilityRoute
    ) => {
      session = source.subscribe(onEvent, route);
      return session;
    },
  };
  return {
    facade,
    getSession: () => session,
  };
};

export const requireStreamingSession = (
  session: MockSttEventSubscriptionSession | null
) => {
  if (!session) {
    throw new Error('Expected streaming session to be active.');
  }
  return session;
};

/**
 * Creates a mock AI orchestrator for testing.
 */
export const createAiOrchestrator = () => new AiSessionController();
