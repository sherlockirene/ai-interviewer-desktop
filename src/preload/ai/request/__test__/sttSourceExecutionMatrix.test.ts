import { describe, expect, it, vi } from 'vitest';

import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import {
  executeSttSession,
  type SttSessionExecutionRequest,
} from '../stt/sttSessionExecution';
import { executeSttTranscription } from '../stt/sttTranscriptionExecution';
import { resolveSttExecutionService } from '../stt/sttExecutionServiceResolver';
import type {
  SttExecutionRequest,
  SttSessionContext,
} from '../stt/sttExecutionTypes';
import { createSttExecutionRoute } from '../stt/sttExecutionTypes';
import type {
  SttLocalSessionAdapter,
  SttProviderAdapter,
  SttProviderSession,
  SttStreamingProviderAdapter,
} from '../stt/sttProviderAdapter';
import {
  createSttProviderRegistry,
  type SttProviderRegistry,
  type SttServiceDefinition,
} from '../stt/sttProviderRegistry';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import type {
  SttAudioInput,
  SttAudioSourceKind,
  SttSessionEventContext,
  SttSessionMode,
} from 'shared/stt/types';

/** 中文：矩阵使用一个最小音频快照，验证来源不会改变公共输入形状。 */
const audio: SttAudioInput = {
  audio: new Uint8Array([1, 2, 3]),
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  mimeType: 'audio/wav',
  source: 'device',
};

/** 中文：矩阵中所有成功单元都交付同一个归一化 STT 领域结果。 */
const transcript = {
  text: '矩阵结果',
  segments: [],
  createdAt: 1_000,
  source: 'device' as const,
};

/** 中文：来源与底层执行形态的完整 3×3 验收矩阵。 */
const SOURCE_EXECUTION_MATRIX = [
  { source: 'local', executionKind: 'unary', expected: 'supported' },
  { source: 'local', executionKind: 'streaming', expected: 'supported' },
  { source: 'local', executionKind: 'local_session', expected: 'supported' },
  { source: 'byok', executionKind: 'unary', expected: 'supported' },
  { source: 'byok', executionKind: 'streaming', expected: 'supported' },
  { source: 'byok', executionKind: 'local_session', expected: 'rejected' },
  { source: 'server', executionKind: 'unary', expected: 'supported' },
  { source: 'server', executionKind: 'streaming', expected: 'supported' },
  { source: 'server', executionKind: 'local_session', expected: 'rejected' },
] as const;

type MatrixSource = (typeof SOURCE_EXECUTION_MATRIX)[number]['source'];
type MatrixExecutionKind =
  (typeof SOURCE_EXECUTION_MATRIX)[number]['executionKind'];

type SupportedMatrixCell = Extract<
  (typeof SOURCE_EXECUTION_MATRIX)[number],
  { expected: 'supported' }
>;

/** 中文：只把矩阵中允许执行的单元交给公共入口验收。 */
const SUPPORTED_SOURCE_EXECUTION_MATRIX: readonly SupportedMatrixCell[] =
  SOURCE_EXECUTION_MATRIX.filter(
    (cell): cell is SupportedMatrixCell => cell.expected === 'supported'
  );

/** 中文：四种中性音频来源都必须能接入同一公共执行入口。 */
const AUDIO_SOURCE_MATRIX = [
  'microphone',
  'system_audio',
  'audio_device',
  'recording',
] as const satisfies readonly SttAudioSourceKind[];

/** 中文：把每个合法资源×执行形态单元展开到四种中性音频来源。 */
const SUPPORTED_AUDIO_SOURCE_EXECUTION_MATRIX =
  SUPPORTED_SOURCE_EXECUTION_MATRIX.flatMap(cell =>
    AUDIO_SOURCE_MATRIX.map(audioSource => ({ ...cell, audioSource }))
  );

/** 中文：模式矩阵覆盖连续识别、句窗提交和不匹配拒绝。 */
const EXECUTION_MODE_MATRIX = [
  {
    source: 'byok',
    executionKind: 'unary',
    mode: 'sentence_window_commit',
    supportedModes: ['sentence_window_commit'],
    expected: 'supported',
  },
  {
    source: 'server',
    executionKind: 'unary',
    mode: 'sentence_window_commit',
    supportedModes: ['sentence_window_commit'],
    expected: 'supported',
  },
  {
    source: 'byok',
    executionKind: 'unary',
    mode: 'sentence_window_commit',
    supportedModes: ['continuous_stream'],
    expected: 'rejected',
  },
  {
    source: 'server',
    executionKind: 'streaming',
    mode: 'sentence_window_commit',
    supportedModes: ['continuous_stream'],
    expected: 'rejected',
  },
  {
    source: 'local',
    executionKind: 'local_session',
    mode: 'sentence_window_commit',
    supportedModes: ['continuous_stream'],
    expected: 'rejected',
  },
] as const;

type ExecutionModeMatrixCell = (typeof EXECUTION_MODE_MATRIX)[number];

/** 中文：矩阵测试可控制 Provider 是否等待公共取消信号。 */
type MatrixRuntimeOptions = {
  /** 中文：让 unary Provider 保持 pending，用于验证取消和超时。 */
  holdUnary?: boolean;
  /** 中文：unary Provider 真正开始后通知测试继续触发取消或超时。 */
  onUnaryStarted?: () => void;
  /** 中文：为并发测试生成可区分的最终文本。 */
  transcriptText?: string;
  /** 中文：本次矩阵单元使用的中性音频来源。 */
  audioSource?: SttAudioSourceKind;
  /** 中文：本次矩阵单元使用的音频调度模式。 */
  mode?: SttSessionMode;
  /** 中文：Service 声明允许的模式；可与路由模式不同以测试拒绝。 */
  supportedModes?: readonly SttSessionMode[];
};

/** 中文：为 Server 单元提供可观察的公共控制面替身。 */
const createControlPlane = (): MeteredControlPlane => ({
  reserve: vi.fn().mockResolvedValue({
    usageIntentId: 'matrix-intent',
    traceId: 'matrix-trace',
  }),
  authorize: vi.fn().mockResolvedValue({
    egressTicket: 'matrix-ticket',
    nonce: 'matrix-nonce',
    expiresAt: '2026-09-11T00:00:00.000Z',
    providerAuth: { delivery: 'none' as const },
  }),
  report: vi.fn().mockResolvedValue({ ok: true }),
  settle: vi.fn().mockResolvedValue({ ok: true }),
  cancel: vi.fn().mockResolvedValue({ ok: true }),
});

/** 中文：Server 单元使用与执行形态一致的最小计费描述。 */
const createServerDescriptor = (
  /** 中文：当前矩阵单元使用的 Provider 标识。 */
  providerId: string,
  /** 中文：当前矩阵单元使用的底层执行形态。 */
  executionKind: MatrixExecutionKind
): MeteredOperationDescriptor => ({
  domain: 'stt',
  providerType: 'STT',
  providerId,
  operation: executionKind === 'streaming' ? 'recognize_session' : 'transcribe_final',
  model: 'matrix-model',
  mode: 'server',
  isServerManaged: true,
  reserve: {
    usageUnit: 'second',
    usageQuantity: 1,
    idempotencyKeyPrefix: 'stt-matrix',
  },
  authorize: { requestDigest: `matrix-${providerId}-${executionKind}` },
});

/** 中文：一个矩阵单元的公共测试替身和可观察调用记录。 */
type MatrixRuntime = {
  /** 中文：按冻结路由构造的 Registry。 */
  registry: SttProviderRegistry;
  /** 中文：该单元对应的冻结能力路由。 */
  route: SttCapabilityRoute<string>;
  /** 中文：普通 unary Adapter 的调用记录。 */
  unaryAdapter?: SttProviderAdapter;
  /** 中文：长连接 Adapter 的调用记录。 */
  streamingAdapter?: SttStreamingProviderAdapter;
  /** 中文：本地会话 Adapter 的调用记录。 */
  localSessionAdapter?: SttLocalSessionAdapter;
  /** 中文：长连接 Provider 会话，用于验证真实取消和事件隔离。 */
  providerSession?: SttProviderSession;
  /** 中文：向长连接 Provider 注入一条归一化事件。 */
  emitProviderEvent?: (
    /** 中文：矩阵测试注入的 Provider 事件。 */
    event: Parameters<SttProviderSession['onEvent']>[0] extends (
      event: infer TEvent
    ) => void
      ? TEvent
      : never
  ) => void;
  /** 中文：向本地 Session Adapter 注入一条归一化事件。 */
  emitLocalEvent?: (
    /** 中文：矩阵测试注入的本地 Provider 事件。 */
    event: Parameters<SttLocalSessionAdapter['onEvent']>[0] extends (
      event: infer TEvent
    ) => void
      ? TEvent
      : never
  ) => void;
  /** 中文：Server 单元的控制面调用记录。 */
  controlPlane?: MeteredControlPlane;
  /** 中文：Server 单元收到的公共生命周期事件。 */
  serverLifecycleEvents: ReturnType<typeof vi.fn>;
};

const createMatrixRuntime = (
  /** 中文：本次矩阵单元的资源来源。 */
  source: MatrixSource,
  /** 中文：本次矩阵单元的底层执行形态。 */
  executionKind: MatrixExecutionKind,
  /** 中文：本次矩阵单元的测试行为控制项。 */
  options: MatrixRuntimeOptions = {}
): MatrixRuntime => {
  const providerId = 'matrix-provider';
  const serviceId = `matrix-${source}-${executionKind}`;
  const mode = options.mode ?? 'continuous_stream';
  const audioSource = options.audioSource ?? 'audio_device';
  const controlPlane =
    source === 'server' && executionKind !== 'local_session'
      ? createControlPlane()
      : undefined;
  const runtimeTranscript = {
    ...transcript,
    text: options.transcriptText ?? transcript.text,
  };
  const unaryAdapter: SttProviderAdapter = {
    providerId,
    transcribe: vi.fn(async input => {
      options.onUnaryStarted?.();
      if (options.holdUnary) {
        await new Promise<never>((_, reject) => {
          const abortError = new DOMException(
            'matrix unary cancelled',
            'AbortError'
          );
          const signal = input.context.signal;
          const onAbort = () => reject(abortError);
          if (!signal || signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener('abort', onAbort, { once: true });
        });
      }
      return { value: runtimeTranscript };
    }),
  };
  const providerEventListeners = new Set<
    Parameters<SttProviderSession['onEvent']>[0]
  >();
  const providerSession: SttProviderSession = {
    sendAudio: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue({ value: runtimeTranscript }),
    cancel: vi.fn().mockResolvedValue(undefined),
    onEvent: vi.fn(currentListener => {
      providerEventListeners.add(currentListener);
      return () => providerEventListeners.delete(currentListener);
    }),
  };
  const streamingAdapter: SttStreamingProviderAdapter = {
    providerId,
    open: vi.fn().mockResolvedValue(providerSession),
  };
  const localEventListeners = new Set<
    Parameters<SttLocalSessionAdapter['onEvent']>[0]
  >();
  const localSessionAdapter: SttLocalSessionAdapter = {
    providerId,
    startListening: vi.fn().mockResolvedValue(undefined),
    /** 中文：矩阵中的本地会话必须接收公共来源发送的音频片段。 */
    sendAudio: vi.fn().mockResolvedValue(undefined),
    onEvent: vi.fn(currentListener => {
      localEventListeners.add(currentListener);
      return () => localEventListeners.delete(currentListener);
    }),
    stop: vi.fn().mockResolvedValue(undefined),
  };
  const serverLifecycleEvents = vi.fn();
  const supportedSources: readonly MatrixSource[] =
    executionKind === 'local_session' ? (['local'] as const) : [source];
  const serverBillingKind =
    supportedSources.includes('server')
      ? executionKind === 'streaming'
        ? ('per_session_duration' as const)
        : ('per_request' as const)
      : null;
  const capabilityBase =
    executionKind === 'local_session'
      ? getSttServiceCapability('macos', 'macos-native')
      : getSttServiceCapability('openai', 'openai-window');
  const service: SttServiceDefinition = {
    providerId,
    serviceId,
    executionKind,
    supportedSources,
    serverBillingKind,
    capability: {
      ...capabilityBase,
      serviceId,
      executionKind,
      supportedSources,
      serverBillingKind,
      /** 中文：矩阵只验证实时来源×执行形态，保存音频统一走公共输入。 */
      storedAudio: {
        executionKind: 'common_audio',
        serverBillingKind,
      },
      supportedModes: options.supportedModes ?? [mode],
    },
    ...(executionKind === 'unary' ? { adapter: unaryAdapter } : {}),
    ...(executionKind === 'streaming' ? { streamingAdapter } : {}),
    ...(executionKind === 'local_session'
      ? { sessionAdapter: localSessionAdapter }
      : {}),
    ...(source === 'server' && executionKind === 'unary'
      ? {
          serverExecutionFactory: {
            providerId,
            create: vi.fn(() => ({
              descriptor: createServerDescriptor(providerId, executionKind),
              controlPlane: controlPlane!,
              onLifecycleEvent: serverLifecycleEvents,
            })),
          },
        }
      : {}),
    ...(source === 'server' && executionKind === 'streaming'
      ? {
          serverSessionFactory: {
            providerId,
            create: vi.fn(() => ({
              descriptor: createServerDescriptor(providerId, executionKind),
              controlPlane: controlPlane!,
              onLifecycleEvent: serverLifecycleEvents,
            })),
          },
        }
      : {}),
  };
  const registry = createSttProviderRegistry([
    {
      providerId,
      services: [service],
    },
  ]);
  const route: SttCapabilityRoute<string> = Object.freeze({
    domain: 'stt',
    providerId,
    serviceId,
    executionKind,
    mode,
    /** 中文：矩阵单元显式冻结中性音频来源。 */
    audioSource,
    source,
    model: source === 'local' ? null : 'matrix-model',
    selectionKey: `stt:${providerId}:${source}:${serviceId}`,
    fallbackReason: null,
  });
  return {
    registry,
    route,
    unaryAdapter: executionKind === 'unary' ? unaryAdapter : undefined,
    streamingAdapter: executionKind === 'streaming' ? streamingAdapter : undefined,
    localSessionAdapter:
      executionKind === 'local_session' ? localSessionAdapter : undefined,
    providerSession:
      executionKind === 'streaming' ? providerSession : undefined,
    emitProviderEvent: event => {
      for (const listener of providerEventListeners) {
        listener(event);
      }
    },
    emitLocalEvent: event => {
      for (const listener of localEventListeners) {
        listener(event);
      }
    },
    controlPlane,
    serverLifecycleEvents,
  };
};

const createUnaryRequest = (
  /** 中文：把矩阵路由包装成公共 unary 执行请求。 */
  route: SttCapabilityRoute<string>
): SttExecutionRequest => ({
  requestId: `request-${route.serviceId}`,
  scopeKey: 'matrix-scope',
  sessionId: `session-${route.serviceId}`,
  mode: route.mode,
  operation: route.mode === 'continuous_stream' ? 'final' : 'commit',
  route: createSttExecutionRoute(route),
  audio,
});

/** 中文：构造所有 streaming/local_session 单元共用的公共 Session 请求。 */
const createSessionRequest = (
  /** 中文：本次矩阵单元的测试运行时。 */
  runtime: MatrixRuntime,
  /** 中文：并发测试为请求追加的稳定后缀。 */
  suffix = 'primary'
): SttSessionExecutionRequest => {
  const route = createSttExecutionRoute(runtime.route);
  const sessionContext: SttSessionContext | undefined =
    runtime.route.executionKind === 'local_session'
      ? Object.freeze({
          /** 中文：本地 Session 沿用同一个冻结执行路由。 */
          route,
          /** 中文：每个矩阵请求使用独立作用域。 */
          scopeKey: `matrix-scope-${suffix}`,
          /** 中文：每个矩阵请求使用独立会话代次。 */
          generation: 1,
          /** 中文：每个矩阵请求使用独立会话身份。 */
          sessionId: `session-${runtime.route.serviceId}-${suffix}`,
        })
      : undefined;
  return {
    /** 中文：每个矩阵请求使用独立稳定请求标识。 */
    requestId: `request-${runtime.route.serviceId}-${suffix}`,
    /** 中文：云端会话也使用独立并发隔离作用域。 */
    scopeKey: `matrix-scope-${suffix}`,
    /** 中文：云端会话使用独立会话身份。 */
    sessionId: `session-${runtime.route.serviceId}-${suffix}`,
    mode: route.mode,
    route,
    initialAudio: audio,
    ...(sessionContext ? { sessionContext } : {}),
  };
};

/** 中文：把公共 Session 身份转换成本地 Adapter 的跨层事件身份。 */
const toSessionEventContext = (
  /** 中文：本次本地矩阵请求的冻结会话身份。 */
  context: SttSessionContext
): SttSessionEventContext => ({
  /** 中文：事件沿用当前会话代次。 */
  sessionGeneration: context.generation,
  /** 中文：事件沿用当前会话作用域。 */
  scopeKey: context.scopeKey,
  /** 中文：事件沿用当前会话唯一标识。 */
  sessionId: context.sessionId,
});

describe('STT source × executionKind matrix', () => {
  it.each(SOURCE_EXECUTION_MATRIX)(
    '$source × $executionKind 的公共入口和来源约束',
    async ({ source, executionKind, expected }) => {
      const runtime = createMatrixRuntime(source, executionKind);

      if (expected === 'rejected') {
        await expect(
          Promise.resolve().then(() =>
            resolveSttExecutionService(
              runtime.route,
              runtime.registry
            )
          )
        ).rejects.toMatchObject({
          code: 'provider_not_configured',
          reason: 'stt_execution_source_unsupported',
        });
        if (runtime.unaryAdapter) {
          expect(runtime.unaryAdapter.transcribe).not.toHaveBeenCalled();
        }
        if (runtime.streamingAdapter) {
          expect(runtime.streamingAdapter.open).not.toHaveBeenCalled();
        }
        if (runtime.localSessionAdapter) {
          expect(
            runtime.localSessionAdapter.startListening
          ).not.toHaveBeenCalled();
        }
        if (runtime.controlPlane) {
          expect(runtime.controlPlane.reserve).not.toHaveBeenCalled();
        }
        return;
      }

      if (executionKind === 'unary') {
        const service = resolveSttExecutionService(
          runtime.route,
          runtime.registry
        );
        const request = createUnaryRequest(runtime.route);
        const lifecycle = vi.fn();
        const result = await executeSttTranscription(
          request,
          {
            registry: runtime.registry,
            ...(source === 'server' && service.serverExecutionFactory
              ? {
                  createServerExecution: request =>
                    service.serverExecutionFactory!.create({
                      request,
                      reserveApiBaseUrl: 'https://matrix.example',
                      reserveAmount: 1,
                      reserveExpiresInSeconds: 60,
                    }),
                }
              : {}),
            /** 中文：验证 unary 也通过统一公共生命周期交付终态。 */
            onLifecycleEvent: lifecycle,
          }
        );
        expect(result.value).toEqual(transcript);
        expect(Object.isFrozen(request.route)).toBe(true);
        expect(runtime.unaryAdapter?.transcribe).toHaveBeenCalledWith(
          expect.objectContaining({
            request: expect.objectContaining({ route: request.route }),
          })
        );
        expect(lifecycle.mock.calls.map(([event]) => event.state)).toEqual([
          'started',
          'succeeded',
        ]);
      } else if (executionKind === 'streaming') {
        const request = createSessionRequest(runtime);
        const lifecycle = vi.fn();
        const onSessionEvent = vi.fn();
        const session = executeSttSession(request, {
          /** 中文：streaming 单元必须从统一公共 Session 入口启动。 */
          registry: runtime.registry,
          /** 中文：验证 Provider 增量经过统一事件契约交付。 */
          onSessionEvent,
          /** 中文：验证长会话具有统一 started/succeeded 终态。 */
          onLifecycleEvent: lifecycle,
        });
        await session.ready;
        runtime.emitProviderEvent?.({
          /** 中文：模拟当前 Provider 长连接的一条归一化 partial。 */
          phase: 'partial',
          text: '矩阵 partial',
          segmentIdentity: {
            /** 中文：事件属于当前冻结的长会话。 */
            sessionId: request.sessionId!,
            /** 中文：事件属于当前识别分段。 */
            segmentId: 1,
            /** 中文：事件是当前分段的第一版修订。 */
            revision: 1,
          },
        });
        const result = await session.stop();
        expect(result.value).toEqual(transcript);
        expect(Object.isFrozen(request.route)).toBe(true);
        expect(runtime.streamingAdapter?.open).toHaveBeenCalledOnce();
        expect(runtime.streamingAdapter?.open).toHaveBeenCalledWith(
          expect.objectContaining({
            request: expect.objectContaining({ route: request.route }),
          })
        );
        expect(onSessionEvent).toHaveBeenCalledWith(
          expect.objectContaining({
            phase: 'partial',
            requestKey: request.requestId,
            scopeKey: request.scopeKey,
          })
        );
        expect(lifecycle.mock.calls.map(([event]) => event.state)).toEqual([
          'started',
          'succeeded',
        ]);
      } else {
        const request = createSessionRequest(runtime);
        const context = request.sessionContext as SttSessionContext;
        const lifecycle = vi.fn();
        const onSessionEvent = vi.fn();
        const session = executeSttSession(request, {
          /** 中文：local_session 也必须从统一公共 Session 入口启动。 */
          registry: runtime.registry,
          /** 中文：验证本地事件经过统一公共事件契约交付。 */
          onSessionEvent,
          /** 中文：验证本地会话具有统一公共生命周期终态。 */
          onLifecycleEvent: lifecycle,
        });
        await session.ready;
        runtime.emitLocalEvent?.({
          /** 中文：模拟本地模型的一条归一化 partial。 */
          phase: 'partial',
          text: '矩阵 partial',
          context: toSessionEventContext(context),
          segmentIdentity: {
            /** 中文：事件属于当前冻结的本地会话。 */
            sessionId: context.sessionId,
            /** 中文：事件属于当前识别分段。 */
            segmentId: 1,
            /** 中文：事件是当前分段的第一版修订。 */
            revision: 1,
          },
        });
        const result = await session.stop();
        expect(result.value).toEqual(
          expect.objectContaining({ text: '矩阵 partial' })
        );
        expect(Object.isFrozen(request.route)).toBe(true);
        expect(
          runtime.localSessionAdapter?.startListening
        ).toHaveBeenCalledOnce();
        expect(
          runtime.localSessionAdapter?.startListening
        ).toHaveBeenCalledWith(
          expect.objectContaining({ route: request.route })
        );
        expect(runtime.localSessionAdapter?.stop).toHaveBeenCalledOnce();
        expect(onSessionEvent).toHaveBeenCalledWith(
          expect.objectContaining({
            phase: 'partial',
            requestKey: request.requestId,
            scopeKey: request.scopeKey,
          })
        );
        expect(lifecycle.mock.calls.map(([event]) => event.state)).toEqual([
          'started',
          'succeeded',
        ]);
      }

      if (source === 'server') {
        expect(runtime.controlPlane?.reserve).toHaveBeenCalledOnce();
        expect(runtime.controlPlane?.authorize).toHaveBeenCalledOnce();
        expect(runtime.controlPlane?.report).toHaveBeenCalledOnce();
        expect(runtime.controlPlane?.settle).toHaveBeenCalledOnce();
        expect(
          runtime.serverLifecycleEvents.mock.calls.map(([event]) => event.state)
        ).toEqual(['started', 'succeeded']);
      } else {
        expect(runtime.controlPlane).toBeUndefined();
      }
    }
  );

  it.each(SUPPORTED_AUDIO_SOURCE_EXECUTION_MATRIX)(
    '$source × $executionKind × $audioSource 沿用同一公共执行入口',
    async ({ source, executionKind, audioSource }) => {
      const runtime = createMatrixRuntime(source, executionKind, {
        /** 中文：每个单元显式传入来源，禁止测试夹具替执行层推导来源。 */
        audioSource,
      });
      const frozenRoute = createSttExecutionRoute(runtime.route);

      expect(frozenRoute.audioSource).toBe(audioSource);
      expect(Object.isFrozen(frozenRoute)).toBe(true);

      if (executionKind === 'unary') {
        const service = resolveSttExecutionService(
          runtime.route,
          runtime.registry
        );
        const result = await executeSttTranscription(
          createUnaryRequest(runtime.route),
          {
            registry: runtime.registry,
            ...(source === 'server' && service.serverExecutionFactory
              ? {
                  createServerExecution: currentRequest =>
                    service.serverExecutionFactory!.create({
                      request: currentRequest,
                      reserveApiBaseUrl: 'https://matrix.example',
                      reserveAmount: 1,
                      reserveExpiresInSeconds: 60,
                    }),
                }
              : {}),
          }
        );

        expect(result.value.text).toBe(transcript.text);
        expect(runtime.unaryAdapter?.transcribe).toHaveBeenCalledWith(
          expect.objectContaining({
            request: expect.objectContaining({
              route: expect.objectContaining({ audioSource }),
            }),
          })
        );
      } else {
        const request = createSessionRequest(runtime);
        const session = executeSttSession(request, {
          /** 中文：streaming 和 local_session 共用同一个公共 Session 入口。 */
          registry: runtime.registry,
        });
        await session.ready;
        if (executionKind === 'local_session') {
          const context = request.sessionContext as SttSessionContext;
          runtime.emitLocalEvent?.({
            /** 中文：本地会话用一条统一事件验证最终文本交付。 */
            phase: 'partial',
            text: transcript.text,
            context: toSessionEventContext(context),
          });
        }
        const result = await session.stop();

        expect(result.value.text).toBe(transcript.text);
        if (executionKind === 'streaming') {
          expect(runtime.streamingAdapter?.open).toHaveBeenCalledWith(
            expect.objectContaining({
              request: expect.objectContaining({
                route: expect.objectContaining({ audioSource }),
              }),
            })
          );
        } else {
          expect(
            runtime.localSessionAdapter?.startListening
          ).toHaveBeenCalledWith(
            expect.objectContaining({
              route: expect.objectContaining({ audioSource }),
            })
          );
        }
      }

      if (source === 'server') {
        expect(runtime.controlPlane?.reserve).toHaveBeenCalledOnce();
        expect(runtime.controlPlane?.settle).toHaveBeenCalledOnce();
      } else {
        expect(runtime.controlPlane).toBeUndefined();
      }
    }
  );

  it.each(EXECUTION_MODE_MATRIX)(
    '$source × $executionKind × $mode 按 Service 能力声明决定支持或拒绝',
    async ({ source, executionKind, mode, supportedModes, expected }) => {
      const runtime = createMatrixRuntime(source, executionKind, {
        /** 中文：路由模式和 Service 声明均由矩阵单元显式控制。 */
        mode,
        supportedModes,
      });

      if (expected === 'rejected') {
        if (executionKind === 'unary') {
          await expect(
            executeSttTranscription(
              createUnaryRequest(runtime.route),
              { registry: runtime.registry }
            )
          ).rejects.toThrow(`does not support mode ${mode}`);
          expect(runtime.unaryAdapter?.transcribe).not.toHaveBeenCalled();
        } else {
          expect(() =>
            executeSttSession(createSessionRequest(runtime), {
              registry: runtime.registry,
            })
          ).toThrow(`does not support mode ${mode}`);
          if (executionKind === 'streaming') {
            expect(runtime.streamingAdapter?.open).not.toHaveBeenCalled();
          } else {
            expect(
              runtime.localSessionAdapter?.startListening
            ).not.toHaveBeenCalled();
          }
        }
        if (runtime.controlPlane) {
          expect(runtime.controlPlane.reserve).not.toHaveBeenCalled();
        }
        return;
      }

      const service = resolveSttExecutionService(
        runtime.route,
        runtime.registry
      );
      const result = await executeSttTranscription(
        createUnaryRequest(runtime.route),
        {
          registry: runtime.registry,
          ...(source === 'server' && service.serverExecutionFactory
            ? {
                createServerExecution: currentRequest =>
                  service.serverExecutionFactory!.create({
                    request: currentRequest,
                    reserveApiBaseUrl: 'https://matrix.example',
                    reserveAmount: 1,
                    reserveExpiresInSeconds: 60,
                  }),
              }
            : {}),
        }
      );

      expect(result.value.text).toBe(transcript.text);
      expect(runtime.unaryAdapter?.transcribe).toHaveBeenCalledWith(
        expect.objectContaining({
          request: expect.objectContaining({
            mode,
            route: expect.objectContaining({ mode }),
          }),
        })
      );
    }
  );

  it.each(SUPPORTED_SOURCE_EXECUTION_MATRIX)(
    '$source × $executionKind 的公共入口支持真实取消并只产生一个取消终态',
    async ({ source, executionKind }) => {
      const lifecycle = vi.fn();
      let resolveProviderStarted: (() => void) | undefined;
      const providerStarted = new Promise<void>(resolve => {
        resolveProviderStarted = resolve;
      });
      const runtime = createMatrixRuntime(source, executionKind, {
        /** 中文：unary 取消测试等待公共 AbortSignal，而不是自行超时。 */
        holdUnary: executionKind === 'unary',
        /** 中文：确保 Server 取消发生在 Provider 已进入执行边界之后。 */
        onUnaryStarted: () => resolveProviderStarted?.(),
      });

      if (executionKind === 'unary') {
        const controller = new AbortController();
        const request = {
          ...createUnaryRequest(runtime.route),
          signal: controller.signal,
        };
        const service = resolveSttExecutionService(
          runtime.route,
          runtime.registry
        );
        const pending = executeSttTranscription(request, {
          registry: runtime.registry,
          ...(source === 'server' && service.serverExecutionFactory
            ? {
                createServerExecution: currentRequest =>
                  service.serverExecutionFactory!.create({
                    request: currentRequest,
                    reserveApiBaseUrl: 'https://matrix.example',
                    reserveAmount: 1,
                    reserveExpiresInSeconds: 60,
                  }),
              }
            : {}),
          /** 中文：统一生命周期记录取消终态，供重复终态断言使用。 */
          onLifecycleEvent: lifecycle,
        });
        await providerStarted;
        controller.abort();
        await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      } else {
        const request = createSessionRequest(runtime);
        const session = executeSttSession(request, {
          /** 中文：Session 取消必须进入公共生命周期，而非只改变页面状态。 */
          registry: runtime.registry,
          onLifecycleEvent: lifecycle,
        });
        await session.ready;
        await session.cancel();
        if (executionKind === 'streaming') {
          expect(runtime.providerSession?.cancel).toHaveBeenCalledOnce();
        } else {
          expect(runtime.localSessionAdapter?.stop).toHaveBeenCalledOnce();
        }
      }

      const terminalStates = lifecycle.mock.calls
        .map(([event]) => event.state)
        .filter(state =>
          ['succeeded', 'failed', 'cancelled', 'timeout'].includes(state)
        );
      expect(terminalStates).toEqual(['cancelled']);
      if (source === 'server') {
        expect(runtime.controlPlane?.report).toHaveBeenCalledOnce();
        expect(runtime.controlPlane?.settle).toHaveBeenCalledOnce();
      }
    }
  );

  it.each(SUPPORTED_SOURCE_EXECUTION_MATRIX)(
    '$source × $executionKind 的公共入口超时后只产生一个超时终态',
    async ({ source, executionKind }) => {
      const lifecycle = vi.fn();
      let resolveProviderStarted: (() => void) | undefined;
      const providerStarted = new Promise<void>(resolve => {
        resolveProviderStarted = resolve;
      });
      const runtime = createMatrixRuntime(source, executionKind, {
        /** 中文：超时测试让 unary Provider 等待公共超时信号。 */
        holdUnary: executionKind === 'unary',
        /** 中文：确保 timeout 观察的是 Provider 执行阶段而非 reserve 阶段。 */
        onUnaryStarted: () => resolveProviderStarted?.(),
      });

      if (executionKind === 'unary') {
        const service = resolveSttExecutionService(
          runtime.route,
          runtime.registry
        );
        const pending = executeSttTranscription(
          {
            ...createUnaryRequest(runtime.route),
            /** 中文：短预算只用于验证公共 timeout 终态，不代表生产预算。 */
            timeoutMs: 10,
          },
          {
            registry: runtime.registry,
            ...(source === 'server' && service.serverExecutionFactory
              ? {
                  createServerExecution: currentRequest =>
                    service.serverExecutionFactory!.create({
                      request: currentRequest,
                      reserveApiBaseUrl: 'https://matrix.example',
                      reserveAmount: 1,
                      reserveExpiresInSeconds: 60,
                    }),
                }
              : {}),
            /** 中文：统一生命周期记录公共预算耗尽后的终态。 */
            onLifecycleEvent: lifecycle,
          }
        );
        await providerStarted;
        await expect(pending).rejects.toMatchObject({
          name: 'AbortError',
          __aiTimeout: true,
        });
      } else {
        const session = executeSttSession(
          {
            ...createSessionRequest(runtime),
            /** 中文：短预算只用于验证公共 Session 超时终态。 */
            timeoutMs: 10,
          },
          {
            /** 中文：Session 超时由统一公共生命周期负责取消底层会话。 */
            registry: runtime.registry,
            onLifecycleEvent: lifecycle,
          }
        );
        await session.ready;
        await vi.waitFor(() => {
          const terminalStates = lifecycle.mock.calls
            .map(([event]) => event.state)
            .filter(state =>
              ['succeeded', 'failed', 'cancelled', 'timeout'].includes(state)
            );
          expect(terminalStates).toEqual(['timeout']);
        });
        await session.cancel();
        if (executionKind === 'streaming') {
          expect(runtime.providerSession?.cancel).toHaveBeenCalledOnce();
        } else {
          expect(runtime.localSessionAdapter?.stop).toHaveBeenCalledOnce();
        }
      }

      const terminalStates = lifecycle.mock.calls
        .map(([event]) => event.state)
        .filter(state =>
          ['succeeded', 'failed', 'cancelled', 'timeout'].includes(state)
        );
      expect(terminalStates).toEqual(['timeout']);
      if (source === 'server') {
        expect(runtime.controlPlane?.report).toHaveBeenCalledOnce();
        expect(runtime.controlPlane?.settle).toHaveBeenCalledOnce();
      }
    }
  );

  it.each(SUPPORTED_SOURCE_EXECUTION_MATRIX)(
    '$source × $executionKind 的两个公共请求保持结果和事件隔离',
    async ({ source, executionKind }) => {
      const first = createMatrixRuntime(source, executionKind, {
        /** 中文：第一个请求使用独立最终文本，便于确认结果不串线。 */
        transcriptText: '矩阵结果 A',
      });
      const second = createMatrixRuntime(source, executionKind, {
        /** 中文：第二个请求使用独立最终文本，便于确认结果不串线。 */
        transcriptText: '矩阵结果 B',
      });

      if (executionKind === 'unary') {
        const run = async (runtime: MatrixRuntime, suffix: string) => {
          const service = resolveSttExecutionService(
            runtime.route,
            runtime.registry
          );
          return executeSttTranscription(
            {
              ...createUnaryRequest(runtime.route),
              requestId: `request-${suffix}`,
            },
            {
              registry: runtime.registry,
              ...(source === 'server' && service.serverExecutionFactory
                ? {
                    createServerExecution: currentRequest =>
                      service.serverExecutionFactory!.create({
                        request: currentRequest,
                        reserveApiBaseUrl: 'https://matrix.example',
                        reserveAmount: 1,
                        reserveExpiresInSeconds: 60,
                      }),
                  }
                : {}),
            }
          );
        };
        const [firstResult, secondResult] = await Promise.all([
          run(first, 'A'),
          run(second, 'B'),
        ]);
        const expectedText = ['矩阵结果 A', '矩阵结果 B'];
        expect(firstResult.value.text).toBe(expectedText[0]);
        expect(secondResult.value.text).toBe(expectedText[1]);
        expect(firstResult.requestKey).toBe('request-A');
        expect(secondResult.requestKey).toBe('request-B');
      } else {
        const firstEvents = vi.fn();
        const secondEvents = vi.fn();
        const firstRequest = createSessionRequest(first, 'A');
        const secondRequest = createSessionRequest(second, 'B');
        const firstSession = executeSttSession(firstRequest, {
          /** 中文：第一个公共 Session 使用自己的 Registry 和事件观察器。 */
          registry: first.registry,
          onSessionEvent: firstEvents,
        });
        const secondSession = executeSttSession(secondRequest, {
          /** 中文：第二个公共 Session 使用自己的 Registry 和事件观察器。 */
          registry: second.registry,
          onSessionEvent: secondEvents,
        });
        await Promise.all([firstSession.ready, secondSession.ready]);
        if (executionKind === 'streaming') {
          first.emitProviderEvent?.({
            /** 中文：第一条事件只能进入第一个公共 Session。 */
            phase: 'partial',
            text: 'partial A',
          });
          second.emitProviderEvent?.({
            /** 中文：第二条事件只能进入第二个公共 Session。 */
            phase: 'partial',
            text: 'partial B',
          });
        } else {
          const firstContext = firstRequest.sessionContext as SttSessionContext;
          const secondContext = secondRequest.sessionContext as SttSessionContext;
          first.emitLocalEvent?.({
            /** 中文：第一条本地事件携带第一会话身份。 */
            phase: 'partial',
            text: 'partial A',
            context: toSessionEventContext(firstContext),
          });
          second.emitLocalEvent?.({
            /** 中文：第二条本地事件携带第二会话身份。 */
            phase: 'partial',
            text: 'partial B',
            context: toSessionEventContext(secondContext),
          });
        }
        const [firstResult, secondResult] = await Promise.all([
          firstSession.stop(),
          secondSession.stop(),
        ]);
        expect(firstResult.value.text).toBe(
          executionKind === 'local_session' ? 'partial A' : '矩阵结果 A'
        );
        expect(secondResult.value.text).toBe(
          executionKind === 'local_session' ? 'partial B' : '矩阵结果 B'
        );
        expect(firstEvents).toHaveBeenCalledWith(
          expect.objectContaining({ requestKey: firstRequest.requestId })
        );
        expect(secondEvents).toHaveBeenCalledWith(
          expect.objectContaining({ requestKey: secondRequest.requestId })
        );
        expect(
          firstEvents.mock.calls.some(([event]) => event.requestKey === secondRequest.requestId)
        ).toBe(false);
        expect(
          secondEvents.mock.calls.some(([event]) => event.requestKey === firstRequest.requestId)
        ).toBe(false);
      }

      if (source === 'server') {
        expect(first.controlPlane?.reserve).toHaveBeenCalledOnce();
        expect(second.controlPlane?.reserve).toHaveBeenCalledOnce();
        expect(first.controlPlane?.settle).toHaveBeenCalledOnce();
        expect(second.controlPlane?.settle).toHaveBeenCalledOnce();
      }
    }
  );
});
