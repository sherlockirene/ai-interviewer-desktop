import type { SttListenConfig, SttTranscript } from 'shared/stt/types';
import type { AiCapabilityLifecycleEvent } from '../aiCapabilityExecution';
import {
  type AiCapabilitySession,
  executeAiCapabilitySession,
} from '../aiCapabilitySessionExecution';
import { composeProviderResultObservers } from './sttExecutionObservers';
import {
  createSttSessionPlaceholderAudio,
  createSttSessionTranscript,
  normalizeSttAudioForRoute,
  resolveSttUsageUnit,
} from './sttExecutionPrimitives';
import { resolveSttExecutionService } from './sttExecutionServiceResolver';
import type {
  SttExecutionDependencies,
  SttExecutionRequest,
  SttSessionContext,
  SttSessionEventMetadata,
} from './sttExecutionTypes';
import { createSttLocalSessionProvider } from './sttLocalSessionProvider';
import type {
  SttProviderSession,
  SttProviderSessionEvent,
  SttStreamingProviderAdapter,
} from './sttProviderAdapter';
import { createSttTextProjector } from './sttTextProjector';

/** 中文：一次 STT 长会话启动请求；后续音频通过返回的会话句柄发送。 */
export type SttSessionExecutionRequest = {
  /** 中文：本次长会话的稳定请求标识。 */
  requestId: string;
  /** 中文：同一业务会话内的并发隔离键。 */
  scopeKey?: string;
  /** 中文：跨进程关联本次长会话的唯一标识。 */
  sessionId?: string;
  /** 中文：本次会话的音频调度模式。 */
  mode: SttExecutionRequest['mode'];
  /** 中文：设置层已经冻结的 Provider + Service 路由。 */
  route: SttExecutionRequest['route'];
  /** 中文：打开 Provider 会话时可选的初始音频占位或首个片段。 */
  initialAudio?: SttExecutionRequest['audio'];
  /** 中文：local Session 启动时冻结的完整会话身份；云端 Session 不需要重复传递。 */
  sessionContext?: SttSessionContext;
  /** 中文：local Adapter 启动时使用的语言、设备和 VAD 配置快照。 */
  listenConfig?: SttListenConfig;
  /** 中文：调用方主动取消本次会话的信号。 */
  signal?: AbortSignal;
  /** 中文：公共会话最大执行时间，单位为毫秒。 */
  timeoutMs?: number;
};

/**
 * STT streaming 长连接的公共执行入口。
 *
 * 业务只提供冻结 Route 和音频片段；Service 的 streamingAdapter 负责厂商
 * 协议，公共 AI 会话负责取消、超时、事件身份以及 Server 计费收口。
 * local_session 和 streaming 都通过同一个公共 AI Session 句柄；macOS
 * 原生 IPC 和其他本地模型协议只在各自 Local Adapter 边界内实现。
 */
export const executeSttSession = (
  /** 中文：设置层冻结的 STT 会话请求。 */
  request: SttSessionExecutionRequest,
  /** 中文：Provider Registry、计费和统一事件观察依赖。 */
  dependencies: SttExecutionDependencies
): AiCapabilitySession<SttExecutionRequest['audio'], SttTranscript> => {
  const providerId = request.route.providerId.trim().toLowerCase();
  const service = resolveSttExecutionService(
    request.route,
    dependencies.registry
  );
  const isLocalSession = service.executionKind === 'local_session';
  if (!isLocalSession && service.executionKind !== 'streaming') {
    throw new Error(
      `STT service session shape mismatch: ${providerId}:${request.route.serviceId}`
    );
  }
  if (service.executionKind !== request.route.executionKind) {
    throw new Error(
      `STT service execution shape mismatch: ${providerId}:${request.route.serviceId}`
    );
  }
  if (request.route.mode !== request.mode) {
    throw new Error(
      `STT route mode mismatch: ${providerId}:${request.route.serviceId}`
    );
  }
  if (!service.capability.supportedModes.includes(request.mode)) {
    throw new Error(
      `STT service ${providerId}:${request.route.serviceId} does not support mode ${request.mode}`
    );
  }
  const streamingAdapter = service.streamingAdapter;
  const localSessionAdapter = service.sessionAdapter;
  if (!isLocalSession && !streamingAdapter) {
    throw new Error(
      `STT service has no session adapter: ${providerId}:${request.route.serviceId}`
    );
  }
  if (isLocalSession && !localSessionAdapter) {
    throw new Error(
      `STT local service has no session adapter: ${providerId}:${request.route.serviceId}`
    );
  }
  const localSessionContext = request.sessionContext;
  if (isLocalSession && !localSessionContext) {
    throw new Error(
      `STT local session requires session context: ${providerId}:${request.route.serviceId}`
    );
  }
  const executionScopeKey = localSessionContext?.scopeKey ?? request.scopeKey;
  const executionSessionId =
    localSessionContext?.sessionId ?? request.sessionId;
  /** 中文：当前冻结 Service 独立持有文本投影状态，跨会话不共享基线。 */
  const textProjector = createSttTextProjector(
    service.capability.textNormalization
  );
  /** 中文：最近一次 Provider 事件所属的识别分段，用于 stop 结果去重。 */
  let latestSegmentIdentity: SttProviderSessionEvent['segmentIdentity'];
  /** 中文：最近一次已交付 final 所属的识别分段。 */
  let latestFinalSegmentId: number | undefined;
  /** 中文：没有分段身份时的 final 去重标记，仅作为无身份兼容兜底。 */
  let finalEventWithoutIdentityDelivered = false;

  const initialAudio = normalizeSttAudioForRoute(
    request.initialAudio ??
      createSttSessionPlaceholderAudio(request.route.audioSource),
    request.route
  );
  const openRequest: SttExecutionRequest = {
    requestId: request.requestId,
    ...(executionScopeKey ? { scopeKey: executionScopeKey } : {}),
    ...(executionSessionId ? { sessionId: executionSessionId } : {}),
    mode: request.mode,
    /** 中文：长会话打开阶段统一使用 partial 操作名，实际结束由 session.stop 决定。 */
    operation: 'partial',
    route: request.route,
    audio: initialAudio,
    ...(request.signal ? { signal: request.signal } : {}),
    ...(request.timeoutMs ? { timeoutMs: request.timeoutMs } : {}),
  };
  const executionContext = {
    /** 中文：长会话使用统一 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：公共生命周期中的稳定会话操作名。 */
    operation: 'recognize_session',
    /** 中文：使用 Route 冻结的 Provider。 */
    providerId,
    /** 中文：使用 Route 冻结的模型。 */
    model: request.route.model,
    /** 中文：使用 Route 冻结的来源。 */
    source: request.route.source,
    /** 中文：公共会话的稳定请求标识。 */
    requestKey: request.requestId,
    /** 中文：公共会话的并发隔离作用域。 */
    scopeKey: executionScopeKey,
    /** 中文：不同会话可并行，同一会话由显式句柄控制。 */
    cancelPolicy: 'parallel' as const,
  };
  const serverExecution =
    request.route.source === 'server'
      ? service.serverSessionFactory?.create({
          /** 中文：长会话工厂只消费冻结请求和公共控制面参数。 */
          request: openRequest,
          ...(dependencies.serverExecutionOptions
            ? { serverExecutionOptions: dependencies.serverExecutionOptions }
            : {}),
        })
      : undefined;
  const onProviderResult = composeProviderResultObservers(
    serverExecution?.onProviderResult,
    dependencies.onProviderResult
  );

  const session = executeAiCapabilitySession<
    SttExecutionRequest['audio'],
    SttTranscript,
    SttSessionEventMetadata
  >({
    executionContext,
    ...(serverExecution ? { descriptor: serverExecution.descriptor } : {}),
    ...(serverExecution ? { controlPlane: serverExecution.controlPlane } : {}),
    signal: request.signal,
    timeoutMs: request.timeoutMs,
    /** 中文：按 Service 声明选择请求或时长单位，长连接不在公共层伪造秒数。 */
    usageUnit: resolveSttUsageUnit(service),
    onUsageEvent: dependencies.onUsageEvent,
    onLifecycleEvent: (event: AiCapabilityLifecycleEvent): void => {
      /** 中文：公共生命周期事件同时交给 Debug 与 Server 观察器。 */
      dependencies.onLifecycleEvent?.(event);
      serverExecution?.onLifecycleEvent?.(event);
    },
    ...(onProviderResult ? { onProviderResult } : {}),
    ...(serverExecution?.onProviderFailure
      ? { onProviderFailure: serverExecution.onProviderFailure }
      : {}),
    ...(serverExecution?.mapProviderError
      ? { mapProviderError: serverExecution.mapProviderError }
      : {}),
    onEvent: dependencies.onSessionEvent,
    openProviderSession: async context => {
      if (isLocalSession) {
        return createSttLocalSessionProvider({
          /** 中文：本地 Session 只消费设置层冻结的路由和配置。 */
          request,
          /** 中文：Registry 解析出的本地 Service 负责 Adapter 绑定。 */
          service,
          /** 中文：本地 Session 必须沿用启动时冻结的会话身份。 */
          sessionContext: localSessionContext as SttSessionContext,
          /** 中文：本地 Session 没有首个音频时使用统一设备占位。 */
          initialAudio,
          /** 中文：本地 Service 使用自己的文本归一化策略。 */
          textProjector,
          /** 中文：停止录音和公共事件观察仍由能力执行依赖接收。 */
          dependencies,
        });
      }
      const resolvedStreamingAdapter =
        streamingAdapter as SttStreamingProviderAdapter;
      const providerSession: SttProviderSession =
        await resolvedStreamingAdapter.open({
          /** 中文：Provider 会话只消费冻结的 STT 请求，不读取设置状态。 */
          request: openRequest,
          /** 中文：公共执行层注入计费授权、链路和取消信号。 */
          context,
        });
      dependencies.onStreamingTurnFinalizer?.(
        providerSession.finalizeCurrentTurn?.bind(providerSession) ?? null
      );
      /** 中文：停止结果缺少当前分段 final 事件时，沿用同一投影器补发一次。 */
      let emitProjectedProviderEvent:
        | ((event: SttProviderSessionEvent) => void)
        | null = null;
      return {
        /** 中文：公共会话的通用 send 映射到 STT 音频发送端口。 */
        send: (audio: SttExecutionRequest['audio']) =>
          providerSession.sendAudio(
            normalizeSttAudioForRoute(audio, request.route)
          ),
        /** 中文：公共会话的 stop 复用 Provider 结果，并避免重复交付 final。 */
        stop: async () => {
          const result = await providerSession.stop();
          const providerUsage = result.usage ?? providerSession.getUsage?.();
          const resultWithUsage =
            result.usage === undefined && providerUsage !== undefined
              ? { ...result, usage: providerUsage }
              : result;
          const finalForLatestSegmentAlreadyDelivered =
            latestSegmentIdentity?.segmentId !== undefined
              ? latestFinalSegmentId === latestSegmentIdentity.segmentId
              : finalEventWithoutIdentityDelivered;
          if (
            !finalForLatestSegmentAlreadyDelivered &&
            resultWithUsage.value?.text &&
            resultWithUsage.finishReason !== 'failed' &&
            resultWithUsage.finishReason !== 'cancelled' &&
            resultWithUsage.finishReason !== 'timeout'
          ) {
            emitProjectedProviderEvent?.({
              phase: 'final',
              text: resultWithUsage.value.text,
              ...(resultWithUsage.usage
                ? { usage: resultWithUsage.usage }
                : {}),
              ...(resultWithUsage.providerRequestId
                ? { providerRequestId: resultWithUsage.providerRequestId }
                : {}),
              ...(resultWithUsage.finishReason
                ? { finishReason: resultWithUsage.finishReason }
                : {}),
              ...(latestSegmentIdentity
                ? { segmentIdentity: latestSegmentIdentity }
                : {}),
            });
          }
          return resultWithUsage;
        },
        /** 中文：公共会话的 cancel 复用 Provider 真正断开能力。 */
        cancel: async () => {
          try {
            // 中文：取消可能早于最后一条 SSE 到达，先交付 Adapter 已确认的用量快照。
            serverExecution?.onProviderUsage?.(providerSession.getUsage?.());
          } catch {
            // 中文：计费观察器异常不能阻断底层 Provider 的真实取消。
          }
          await providerSession.cancel();
        },
        /** 中文：把 STT 文本事件转换为公共 AI 会话领域值。 */
        onEvent: listener => {
          const deliverProjectedProviderEvent = (
            /** 中文：Provider 事件已经过协议归一化，尚未进入公共文本交付。 */
            event: SttProviderSessionEvent
          ) => {
            try {
              // 中文：Server 计费只观察用量快照，不参与 Provider 事件交付。
              serverExecution?.onProviderUsage?.(event.usage);
            } catch {
              // 中文：计费观察器异常不能阻断当前事件继续交付给业务。
            }
            if (event.segmentIdentity) {
              /** 中文：最新分段身份随 partial/final 一起推进，支持同会话多分段。 */
              latestSegmentIdentity = event.segmentIdentity;
            }
            if (event.phase === 'final') {
              if (event.segmentIdentity) {
                latestFinalSegmentId = event.segmentIdentity.segmentId;
              } else {
                finalEventWithoutIdentityDelivered = true;
              }
            }
            const projection =
              event.phase === 'failed'
                ? undefined
                : textProjector.project({
                    phase: event.phase,
                    text: event.text,
                    ...(event.textMode ? { textMode: event.textMode } : {}),
                    ...(event.segmentIdentity
                      ? { segmentId: event.segmentIdentity.segmentId }
                      : {}),
                  });
            listener({
              phase: event.phase,
              ...(event.phase === 'failed'
                ? {}
                : {
                    value: createSttSessionTranscript(
                      projection?.text ?? event.text,
                      initialAudio.source
                    ),
                  }),
              ...(projection?.textMode
                ? { textMode: projection.textMode }
                : {}),
              ...(event.usage ? { usage: event.usage } : {}),
              ...(event.providerRequestId
                ? { providerRequestId: event.providerRequestId }
                : {}),
              ...(event.errorCode ? { errorCode: event.errorCode } : {}),
              ...(event.finishReason
                ? { finishReason: event.finishReason }
                : {}),
              ...(event.segmentIdentity
                ? {
                    /** 中文：公共 AI 会话只透传已归一化的 STT 分段身份。 */
                    segmentIdentity: event.segmentIdentity,
                  }
                : {}),
            });
          };
          emitProjectedProviderEvent = deliverProjectedProviderEvent;
          const unsubscribe = providerSession.onEvent(
            deliverProjectedProviderEvent
          );
          return () => {
            unsubscribe();
            if (emitProjectedProviderEvent === deliverProjectedProviderEvent) {
              emitProjectedProviderEvent = null;
            }
          };
        },
      };
    },
  });

  return session;
};
