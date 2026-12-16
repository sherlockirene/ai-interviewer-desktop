import type { SttSessionEventContext, SttTranscript } from 'shared/stt/types';
import {
  createSttSessionTranscript,
  normalizeSttAudioForRoute,
} from './sttExecutionPrimitives';
import type {
  SttExecutionDependencies,
  SttExecutionRequest,
  SttSessionContext,
} from './sttExecutionTypes';
import type {
  SttLocalProviderSessionEvent,
  SttLocalSessionAdapter,
} from './sttProviderAdapter';
import type { SttServiceDefinition } from './sttProviderRegistry';
import { createSttSessionEventFilter } from './sttSessionEventFilter';
import type { SttTextProjector } from './sttTextProjector';

/** 中文：把公共会话身份映射为本地 Adapter 事件必须携带的身份结构。 */
const toSttLocalSessionEventContext = (
  /** 中文：公共 AI Session 持有的不可变 STT 会话身份。 */
  context: SttSessionContext
): SttSessionEventContext => ({
  /** 中文：跨进程事件沿用公共会话代次。 */
  sessionGeneration: context.generation,
  /** 中文：跨进程事件沿用公共业务作用域。 */
  scopeKey: context.scopeKey,
  /** 中文：跨进程事件沿用公共会话唯一标识。 */
  sessionId: context.sessionId,
});

/** 中文：本地长会话已经确认的一个最终分段；有身份时用于修订同一分段。 */
type FinalTranscriptSegment = {
  /** 中文：Provider 归一化后的最终文本。 */
  text: string;
  /** 中文：可选的稳定分段键；没有身份的 Provider 按事件顺序追加。 */
  key?: string;
};

/** 中文：把事件中的分段身份转换为公共层可比较的稳定键。 */
const getFinalTranscriptSegmentKey = (
  /** 中文：Provider 提供的最终分段身份；缺失时返回空值。 */
  identity: SttLocalProviderSessionEvent['segmentIdentity']
): string | undefined => {
  if (!identity) {
    return undefined;
  }
  return `${identity.sessionId}:${identity.segmentId}`;
};

/** 中文：汇总最终分段，兼容同一分段修订和无身份 Provider 的重复事件。 */
const mergeFinalTranscriptSegments = (
  /** 中文：当前会话已经确认的最终分段列表。 */
  segments: FinalTranscriptSegment[],
  /** 中文：本次事件投影后的最终文本。 */
  text: string,
  /** 中文：本次事件的可选分段身份。 */
  identity: SttLocalProviderSessionEvent['segmentIdentity']
): void => {
  const normalizedText = text.trim();
  if (!normalizedText) {
    return;
  }

  const key = getFinalTranscriptSegmentKey(identity);
  if (key) {
    const existing = segments.find(segment => segment.key === key);
    if (existing) {
      // 中文：同一分段的后续版本是修订，不应重复追加到全文末尾。
      existing.text = normalizedText;
      return;
    }
    segments.push({ key, text: normalizedText });
    return;
  }

  const last = segments.at(-1);
  if (last?.text === normalizedText) {
    // 中文：无分段身份时至少过滤连续重复的最终事件，避免全文重复。
    return;
  }
  segments.push({ text: normalizedText });
};

/** 中文：按识别顺序拼接已经确认的最终分段，作为停止结果返回。 */
const buildFinalTranscriptText = (
  /** 中文：当前会话已经确认的最终分段列表。 */
  segments: FinalTranscriptSegment[]
): string => segments.map(segment => segment.text).join('\n');

/** 中文：本地 Session 适配包装所需的冻结请求、投影器和公共观察依赖。 */
type SttLocalSessionProviderInput = {
  /** 中文：本地 Session 请求的冻结路由、身份和启动配置。 */
  request: {
    route: SttExecutionRequest['route'];
    listenConfig?: import('shared/stt/types').SttListenConfig;
  };
  /** 中文：Registry 解析出的本地 Service 定义。 */
  service: SttServiceDefinition;
  /** 中文：本地 Session 必须具备的完整公共会话身份。 */
  sessionContext: SttSessionContext;
  /** 中文：打开阶段使用的统一音频来源占位。 */
  initialAudio: SttExecutionRequest['audio'];
  /** 中文：按 Service 声明创建的文本投影器。 */
  textProjector: SttTextProjector;
  /** 中文：本地停止录音结果和事件观察回调。 */
  dependencies: SttExecutionDependencies;
};

/**
 * 中文：把本地 Session Adapter 包装为公共 MeteredProviderSession。
 *
 * Adapter 仍负责原生 IPC 或本地模型协议；这里仅补齐公共会话需要的
 * ready 之后输入、事件缓冲、文本投影、真实停止和最终结果端口。
 */
export const createSttLocalSessionProvider = async ({
  request,
  service,
  sessionContext,
  initialAudio,
  textProjector,
  dependencies,
}: SttLocalSessionProviderInput) => {
  const adapter = service.sessionAdapter as SttLocalSessionAdapter | undefined;
  if (!adapter) {
    throw new Error(
      `STT local session adapter is missing: ${request.route.providerId}:${request.route.serviceId}`
    );
  }

  type LocalMeteredEvent = import(
    'preload/controlPlane/metered/meteredSessionLifecycle'
  ).MeteredSessionEvent<
    SttTranscript,
    import('./sttExecutionTypes').SttSessionEventMetadata
  >;
  const eventListeners = new Set<(event: LocalMeteredEvent) => void>();
  const pendingEvents: LocalMeteredEvent[] = [];
  const eventFilter = createSttSessionEventFilter(sessionContext);
  const eventContext = toSttLocalSessionEventContext(sessionContext);
  let latestTranscript = createSttSessionTranscript('', initialAudio.source);
  /** 中文：独立于页面增量事件保存的完整最终转写，避免停止时只返回最后一句。 */
  const finalTranscriptSegments: FinalTranscriptSegment[] = [];
  let stopPromise: Promise<
    Awaited<ReturnType<SttLocalSessionAdapter['stop']>>
  > | null = null;
  let cancelPromise: Promise<void> | null = null;
  let unsubscribeProviderEvents: (() => void) | null = null;
  let providerEventsClosed = false;

  const closeProviderEvents = (): void => {
    if (providerEventsClosed) {
      return;
    }
    providerEventsClosed = true;
    unsubscribeProviderEvents?.();
    unsubscribeProviderEvents = null;
  };

  const stopLocalSession = async (): Promise<
    Awaited<ReturnType<SttLocalSessionAdapter['stop']>>
  > => {
    if (!stopPromise) {
      stopPromise = adapter.stop();
    }
    return stopPromise;
  };

  const cancelLocalSession = async (): Promise<void> => {
    if (!cancelPromise) {
      cancelPromise = adapter.cancel
        ? adapter.cancel()
        : stopLocalSession().then(() => undefined);
    }
    await cancelPromise;
  };

  const emitEvent = (event: LocalMeteredEvent): void => {
    if (eventListeners.size === 0) {
      pendingEvents.push(event);
      return;
    }
    for (const listener of eventListeners) {
      try {
        listener(event);
      } catch {
        // 中文：单个公共会话观察器异常不能影响本地 Adapter 继续工作。
      }
    }
  };

  const onProviderEvent = (
    /** 中文：本地 Adapter 已归一化且携带完整会话身份的事件。 */
    event: SttLocalProviderSessionEvent
  ): void => {
    if (providerEventsClosed || !eventFilter(event)) {
      return;
    }
    const projectedEvent = service.eventProjector
      ? service.eventProjector(event)
      : event;
    if (!projectedEvent) {
      return;
    }
    const projection =
      projectedEvent.phase === 'failed'
        ? undefined
        : textProjector.project({
            phase: projectedEvent.phase,
            text: projectedEvent.text,
            ...(projectedEvent.textMode
              ? { textMode: projectedEvent.textMode }
              : {}),
            ...(projectedEvent.segmentIdentity
              ? { segmentId: projectedEvent.segmentIdentity.segmentId }
              : {}),
          });
    const value =
      projectedEvent.phase === 'failed'
        ? undefined
        : createSttSessionTranscript(
            projection?.text ?? projectedEvent.text,
            initialAudio.source
          );
    if (value) {
      latestTranscript = value;
      if (projectedEvent.phase === 'final') {
        mergeFinalTranscriptSegments(
          finalTranscriptSegments,
          value.text,
          projectedEvent.segmentIdentity
        );
      }
    }
    emitEvent({
      phase: projectedEvent.phase,
      ...(value ? { value } : {}),
      ...(projection?.textMode ? { textMode: projection.textMode } : {}),
      ...(projectedEvent.usage ? { usage: projectedEvent.usage } : {}),
      ...(projectedEvent.providerRequestId
        ? { providerRequestId: projectedEvent.providerRequestId }
        : {}),
      ...(projectedEvent.errorCode || projectedEvent.error?.reason
        ? {
            errorCode: projectedEvent.errorCode ?? projectedEvent.error?.reason,
          }
        : {}),
      ...(projectedEvent.finishReason
        ? { finishReason: projectedEvent.finishReason }
        : {}),
      ...(projectedEvent.segmentIdentity
        ? { segmentIdentity: projectedEvent.segmentIdentity }
        : {}),
      /** 中文：保留 Adapter 已归一化的 Provider 原文，供诊断和兼容展示使用。 */
      providerMeta: {
        providerId: request.route.providerId,
        ...(projectedEvent.raw !== undefined
          ? { raw: projectedEvent.raw }
          : {}),
      },
    });
  };

  unsubscribeProviderEvents = adapter.onEvent(onProviderEvent);
  try {
    await adapter.startListening({
      /** 中文：本地 Adapter 只接收冻结的执行路由，不读取设置状态。 */
      route: request.route,
      /** 中文：路由的音频来源是回放和实时输入共同的唯一事实，优先于可选配置。 */
      config: {
        ...(request.listenConfig ?? {}),
        /** 中文：即使调用方未传配置，回放也必须声明 recording 来源。 */
        audioSource: request.route.audioSource,
      },
      /** 中文：本地 Adapter 事件必须沿用公共 Session 身份。 */
      context: eventContext,
    });
  } catch (error) {
    closeProviderEvents();
    await stopLocalSession().catch(() => undefined);
    throw error;
  }

  return {
    /** 中文：所有本地会话都通过公共来源端口接收统一音频片段。 */
    send: async (audio: SttExecutionRequest['audio']): Promise<void> => {
      await adapter.sendAudio(normalizeSttAudioForRoute(audio, request.route));
    },
    /** 中文：正常停止只执行一次真实 Adapter 停止并返回完整最终文本。 */
    stop: async () => {
      const stopResult = await stopLocalSession();
      // 中文：原生 Provider 可能在 stop 响应中补交最后一批事件；必须先走
      // 同一个事件投影和全文聚合，再读取最终结果，避免空结果落库。
      for (const event of stopResult?.events ?? []) {
        onProviderEvent(event);
      }
      const finalText = buildFinalTranscriptText(finalTranscriptSegments);
      return {
        /** 中文：有最终分段时返回全文；没有 final 时保持原有最新 partial 兜底。 */
        value: finalText
          ? createSttSessionTranscript(finalText, initialAudio.source)
          : latestTranscript,
        finishReason: 'succeeded' as const,
      };
    },
    /** 中文：取消调用真实取消端口，不等待或伪造 Provider 最终文本。 */
    cancel: async (): Promise<void> => {
      await cancelLocalSession();
    },
    /** 中文：公共 Session 订阅本地归一化事件并接收启动期间的缓冲事件。 */
    onEvent: (listener: (event: LocalMeteredEvent) => void) => {
      eventListeners.add(listener);
      for (const event of pendingEvents.splice(0)) {
        try {
          listener(event);
        } catch {
          // 中文：启动期间的单个迟到事件交付异常不能影响会话资源释放。
        }
      }
      return (): void => {
        eventListeners.delete(listener);
        if (eventListeners.size === 0) {
          closeProviderEvents();
        }
      };
    },
  };
};
