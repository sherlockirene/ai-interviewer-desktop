import { decodeSnapshotPcm16 } from 'lib/audio-core/vad/postprocess/decodeSnapshotPcm16';
import type {
  SherpaOnnxRuntimeEvent,
  SherpaOnnxRuntimePort,
  SherpaOnnxRuntimeSession,
} from 'shared/stt/sherpaOnnxRuntime';
import type {
  SttAudioInput,
  SttListenConfig,
  SttSessionEventContext,
} from 'shared/stt/types';
import type { SttExecutionRoute } from './sttExecutionTypes';
import type {
  SttLocalProviderSessionEvent,
  SttLocalSessionAdapter,
  SttLocalSessionBinding,
} from './sttProviderAdapter';

/** 中文：兼容 Adapter 测试和装配方使用的本地运行时类型别名。 */
export type { SherpaOnnxRuntimeEvent, SherpaOnnxRuntimeSession };
/** 中文：Provider Adapter 接受的本地模型运行时端口。 */
export type SherpaOnnxRuntime = SherpaOnnxRuntimePort;

/** 中文：本地 Adapter 创建依赖；资源解析由主进程运行时负责。 */
export type SherpaOnnxSttAdapterOptions = Readonly<{
  /** 中文：创建模型识别会话的本地运行时或 IPC 端口。 */
  runtime: SherpaOnnxRuntime;
}>;

const INVALID_ROUTE_ERROR = {
  code: 'provider_not_configured' as const,
  reason: 'invalid_local_sherpa_onnx_route' as const,
};

const assertLocalSherpaOnnxRoute = (route: SttExecutionRoute): void => {
  if (
    route.domain !== 'stt' ||
    route.providerId !== 'local-sherpa-onnx' ||
    route.serviceId !== 'streaming-zipformer-zh-int8' ||
    route.executionKind !== 'local_session' ||
    route.mode !== 'continuous_stream' ||
    route.source !== 'local'
  ) {
    throw INVALID_ROUTE_ERROR;
  }
};

const toFloat32Pcm = (
  /** 中文：公共音频层解码出的 PCM16 样本。 */
  samples: Int16Array
): Float32Array => {
  const normalized = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    normalized[index] = (samples[index] ?? 0) / 32_768;
  }
  return normalized;
};

const toRuntimeFailure = (error: unknown) => {
  const errorCode =
    error && typeof error === 'object' && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined;
  /** 中文：Provider 已归一化的原因优先保留，避免重复包裹后丢失诊断信息。 */
  const errorReason =
    error && typeof error === 'object' && 'reason' in error
      ? (error as { reason?: unknown }).reason
      : undefined;
  const reason =
    typeof errorCode === 'string'
      ? typeof errorReason === 'string'
        ? errorReason
        : errorCode === 'retryable' || errorCode === 'provider_not_configured'
          ? 'local_stt_runtime_failed'
          : errorCode
      : 'local_stt_runtime_failed';
  return {
    /** 中文：资源清单问题是配置不可执行，运行时初始化失败仍允许用户重试。 */
    code:
      reason.startsWith('local_stt_') && reason !== 'local_stt_runtime_failed'
        ? ('provider_not_configured' as const)
        : ('retryable' as const),
    /** 中文：保留稳定内部原因供日志和诊断，不让 UI 依赖内部错误类型。 */
    reason,
    /** 中文：保留底层错误文案供公共错误映射和诊断展示。 */
    ...(error instanceof Error && error.message
      ? { message: error.message }
      : error && typeof error === 'object' && 'message' in error
        ? { message: String((error as { message?: unknown }).message) }
        : {}),
  };
};

const emitRuntimeEvents = (
  /** 中文：当前公共会话的本地 Provider 事件监听集合。 */
  listeners: Set<(event: SttLocalProviderSessionEvent) => void>,
  /** 中文：当前冻结会话身份，禁止事件串到其他会话。 */
  context: SttSessionEventContext,
  /** 中文：为每个模型事件生成同一会话内单调递增的分段身份。 */
  nextIdentity: (phase: SherpaOnnxRuntimeEvent['phase']) => {
    sessionId: string;
    segmentId: number;
    revision: number;
  },
  /** 中文：模型运行时返回的累计文本事件。 */
  events: readonly SherpaOnnxRuntimeEvent[]
): void => {
  for (const event of events) {
    const text = event.text.trim();
    if (!text) {
      continue;
    }
    const publicEvent: SttLocalProviderSessionEvent = {
      /** 中文：模型临时和最终事件保持公共阶段语义。 */
      phase: event.phase,
      /** 中文：模型结果采用累计快照，公共层必须替换当前文本。 */
      text,
      textMode: 'replace',
      /** 中文：事件身份始终沿用启动时冻结的会话上下文。 */
      context,
      segmentIdentity: nextIdentity(event.phase),
      raw: event,
    };
    for (const listener of listeners) {
      listener(publicEvent);
    }
  }
};

/**
 * 中文：创建 sherpa-onnx 本地会话 Provider 绑定。
 *
 * 该 Adapter 只处理公共 WAV 到模型 PCM 的转换和模型事件映射，
 * 不处理音频采集、VAD、证据保存、业务解析或 Provider 选择。
 */
export const createSherpaOnnxSttSessionProviderAdapter = (
  /** 中文：只注入本地模型运行时端口，不让 Adapter 读取资源文件。 */
  options: SherpaOnnxSttAdapterOptions
): SttLocalSessionBinding => {
  const listeners = new Set<(event: SttLocalProviderSessionEvent) => void>();
  let session: SherpaOnnxRuntimeSession | null = null;
  let context: SttSessionEventContext | null = null;
  let stopPromise: Promise<void> | null = null;
  let cancelPromise: Promise<void> | null = null;
  /** 中文：重新创建本地识别流时复用启动时冻结的语言与会话身份。 */
  let openInput: Parameters<SherpaOnnxRuntime['open']>[0] | null = null;
  /** 中文：每个模型流使用独立运行时身份，允许先准备下一流再封存旧流。 */
  let segmentSequence = 0;
  /** 中文：当前问题中模型已确认的端点分段，收尾时与最后尾音合并。 */
  let confirmedSegments: string[] = [];
  let transcriptSegmentId = 1;
  let transcriptRevision = 0;
  const nextIdentity = (phase: SherpaOnnxRuntimeEvent['phase']) => {
    if (!context) throw new Error('stt_not_running');
    const identity = {
      sessionId: context.sessionId,
      segmentId: transcriptSegmentId,
      revision: ++transcriptRevision,
    };
    if (phase === 'final') {
      transcriptSegmentId += 1;
      transcriptRevision = 0;
    }
    return identity;
  };

  const adapter: SttLocalSessionAdapter = {
    /** 中文：本地 Adapter 只接受设置层已经冻结的合法 Route。 */
    providerId: 'local-sherpa-onnx',
    startListening: async ({ route, config, context: nextContext }) => {
      assertLocalSherpaOnnxRoute(route);
      if (session) {
        return;
      }
      let nextSession: SherpaOnnxRuntimeSession;
      try {
        openInput = {
          /** 中文：让 IPC 或本地运行时按公共会话身份隔离模型流。 */
          sessionId: nextContext.sessionId,
          sampleRate: 16_000,
          ...(config?.language ? { language: config.language } : {}),
        };
        nextSession = await options.runtime.open(openInput);
      } catch (error) {
        throw toRuntimeFailure(error);
      }
      session = nextSession;
      segmentSequence = 0;
      confirmedSegments = [];
      transcriptSegmentId = 1;
      transcriptRevision = 0;
      context = nextContext;
      stopPromise = null;
      cancelPromise = null;
    },
    sendAudio: async (input: SttAudioInput) => {
      if (!session || !context) {
        throw {
          code: 'conflict' as const,
          reason: 'stt_not_running' as const,
        };
      }
      const activeSession = session;
      const activeContext = context;
      const samples = decodeSnapshotPcm16(input);
      if (samples.length === 0) {
        return;
      }
      try {
        const events = await activeSession.pushPcm(
          input.format.sampleRate,
          toFloat32Pcm(samples)
        );
        // 中文：取消期间可能有已排队的 PCM 返回，不能把旧事件投递到新会话。
        if (session !== activeSession || context !== activeContext) {
          return;
        }
        for (const event of events) {
          if (event.phase === 'final' && event.text.trim())
            confirmedSegments.push(event.text.trim());
        }
        emitRuntimeEvents(listeners, activeContext, nextIdentity, events);
      } catch (error) {
        throw toRuntimeFailure(error);
      }
    },
    onEvent: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    cancel: async () => {
      if (cancelPromise) {
        await cancelPromise;
        return;
      }
      if (stopPromise) {
        await stopPromise;
        return;
      }
      if (!session || !context) {
        return;
      }

      const activeSession = session;
      cancelPromise = (async () => {
        try {
          // 中文：内部取消不调用 finish，避免取消时伪造 final 识别结果。
          await activeSession.close();
        } finally {
          if (session === activeSession) {
            session = null;
            context = null;
          }
        }
      })();
      await cancelPromise;
    },
    stop: async () => {
      if (cancelPromise) {
        await cancelPromise;
        return undefined;
      }
      if (!session || !context) {
        return undefined;
      }
      if (!stopPromise) {
        const activeSession = session;
        const activeContext = context;
        stopPromise = (async () => {
          try {
            const events = await activeSession.finish();
            emitRuntimeEvents(listeners, activeContext, nextIdentity, events);
          } finally {
            await activeSession.close();
            if (session === activeSession) {
              session = null;
              context = null;
            }
          }
        })();
      }
      await stopPromise;
      return undefined;
    },
  };

  return {
    adapter,
    extensions: {
      /** 中文：该操作由公共音频边界串行调用，旧流结束后创建下一轮流。 */
      finalizeCurrentSegment: async () => {
        if (
          !session ||
          !context ||
          !openInput ||
          stopPromise ||
          cancelPromise
        ) {
          throw {
            code: 'conflict' as const,
            reason: 'stt_not_running' as const,
          };
        }
        const current = session;
        const currentContext = context;
        let next: SherpaOnnxRuntimeSession | null = null;
        try {
          // 中文：先准备下一流，避免资源不足时结束旧流并丢失待识别音频。
          next = await options.runtime.open({
            ...openInput,
            sessionId: `${currentContext.sessionId}:segment:${++segmentSequence}`,
          });
          if (session !== current || context !== currentContext) {
            await next.close();
            throw {
              code: 'conflict' as const,
              reason: 'stt_session_changed' as const,
            };
          }
          const events = await current.finish();
          await current.close();
          if (session !== current || context !== currentContext) {
            await next.close();
            throw {
              code: 'conflict' as const,
              reason: 'stt_session_changed' as const,
            };
          }
          session = next;
          const tail = events
            .filter(event => event.phase === 'final')
            .map(event => event.text.trim())
            .filter(Boolean);
          const text = [...confirmedSegments, ...tail].join('\n');
          confirmedSegments = [];
          const boundary = {
            sessionId: currentContext.sessionId,
            segmentId: transcriptSegmentId,
          };
          transcriptSegmentId += 1;
          transcriptRevision = 0;
          return { text, boundary };
        } catch (error) {
          if (next && session === current && context === currentContext) {
            await next.close().catch(() => undefined);
          }
          throw toRuntimeFailure(error);
        }
      },
    },
  };
};

/** 中文：保留配置类型在 Adapter 边界可被公共装配调用。 */
export type SherpaOnnxSttListenConfig = SttListenConfig;
