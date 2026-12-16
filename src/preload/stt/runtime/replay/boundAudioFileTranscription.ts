// 在 preload 通过 STT Provider Registry 执行绑定音频文件转写。
import {
  type AiCapabilityExecutionScope,
  createAiCapabilityExecutionScope,
} from 'preload/ai/request/aiCapabilityExecutionScope';
import {
  type SttSessionContext,
  createSttExecutionRoute,
} from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServiceResolver } from 'preload/ai/request/stt/sttProviderRegistry';
import {
  type SttStoredAudioExecutionDependencies,
  executeSttStoredAudioTranscription,
} from 'preload/ai/request/stt/sttStoredAudioExecution';
import type { SttBatchClient } from 'preload/stt/orchestration/batch/infra/client';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
  SttFileTranscriptionSession,
} from 'shared/stt/fileTranscription';
import {
  createSttFileTranscriptionError,
  isSttFileTranscriptionError,
} from 'shared/stt/fileTranscription';
import type { SttAudioInput } from 'shared/stt/types';

type FileExecutionScope = AiCapabilityExecutionScope<
  SttSessionContext,
  never,
  never,
  never
>;

/** 绑定音频文件转写 runtime 的进程边界依赖。 */
export type BoundAudioFileTranscriptionDeps = {
  /** 中文：按冻结 Provider + Service 路由选择运行时服务，不在 runtime 内分支 Provider。 */
  providerRegistry: SttServiceResolver;
  /** 中文：读取已关闭 WAV；普通 unary 通过该输入进入公共执行链。 */
  readFile?: (
    /** 中文：已关闭 WAV 的绝对路径。 */
    storageRef: string,
    /** 中文：取消文件读取时传递给文件系统的信号。 */
    signal?: AbortSignal
  ) => Promise<Uint8Array>;
  /** 中文：创建公共 STT unary 客户端，不携带 Provider 专属文件旁路逻辑。 */
  createUnaryClient?: (
    /** 中文：普通 unary 文件请求的冻结路由和公共取消配置。 */
    input: {
      /** 中文：设置层在请求开始时冻结的 Provider + Service 路由。 */
      route: SttCapabilityRoute<string>;
      /** 中文：文件请求的公共取消信号。 */
      signal: AbortSignal;
      /** 中文：本次文件请求的识别语言。 */
      language?: string;
      /** 中文：本次文件请求的可选识别配置。 */
      listenConfig?: SttFileTranscriptionRequest['listenConfig'];
    }
  ) => SttBatchClient;
  /** 中文：将保存音频作为输入源接入公共 streaming Session，不创建第二条执行链。 */
  createStreamingSession?: (input: {
    /** 中文：文件请求启动时冻结的路由和稳定身份。 */
    request: SttFileTranscriptionRequest<string>;
    /** 中文：公共会话执行器生成的冻结上下文。 */
    context: SttSessionContext;
    /** 中文：公共会话取消信号，必须继续传给 Provider 和音频输入源。 */
    signal: AbortSignal;
  }) => SttFileTranscriptionSession;
  /** 中文：Provider 原生文件协议所需的公共计费和生命周期观察配置。 */
  storedAudioExecution?: Omit<
    SttStoredAudioExecutionDependencies,
    'registry' | 'signal'
  >;
};

/** 绑定音频文件转写 runtime 的公开入口。 */
export type BoundAudioFileTranscriptionRuntime = {
  /** 转写单个已关闭音频文件。 */
  transcribe: (
    /** 文件路径、冻结 provider 和稳定请求 ID。 */
    input: SttFileTranscriptionRequest<string>
  ) => Promise<SttFileTranscriptionResult>;
  /** 按请求 ID 真正取消当前保存音频任务。 */
  cancel: (
    /** 需要精确取消的稳定请求 ID。 */
    requestId: string
  ) => void;
};

export const readWavFormat = (
  /** 中文：待解析的完整 WAV 字节。 */
  audio: Uint8Array
): SttAudioInput['format'] => {
  if (audio.byteLength < 36) {
    throw { code: 'invalid_audio', reason: 'wav_header_invalid' };
  }
  const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  const bitDepth = view.getUint16(34, true);
  if (bitDepth !== 16) {
    throw { code: 'invalid_audio', reason: 'wav_bit_depth_unsupported' };
  }
  return {
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    bitDepth: 16,
  };
};

/** 创建隔离的绑定音频文件转写 runtime。 */
export const createBoundAudioFileTranscriptionRuntime = (
  /** 文件 Provider Registry。 */
  deps: BoundAudioFileTranscriptionDeps
): BoundAudioFileTranscriptionRuntime => {
  /** 中文：每个绑定文件请求各自拥有独立业务作用域，取消不能影响其他文件。 */
  const active = new Map<string, FileExecutionScope>();
  /** 中文：文件请求在当前 preload 运行时内使用单调递增的会话代次。 */
  let nextSessionGeneration = 0;

  const runWithFailureContext = async <TValue>(input: {
    /** 中文：当前文件任务的 Provider + Service 路由。 */
    route: SttCapabilityRoute<string>;
    /** 中文：当前文件任务的稳定请求 ID。 */
    requestId: string;
    /** 中文：底层 Session 或 Provider 执行阶段。 */
    stage: 'session' | 'provider';
    /** 中文：实际文件任务执行函数。 */
    run: () => Promise<TValue>;
  }): Promise<TValue> => {
    try {
      return await input.run();
    } catch (error) {
      if (
        isSttFileTranscriptionError(error) ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw error;
      }
      throw createSttFileTranscriptionError({
        stage: input.stage,
        providerId: input.route.providerId,
        serviceId: input.route.serviceId,
        requestId: input.requestId,
        cause: error,
      });
    }
  };

  return {
    transcribe: async input => {
      if (active.has(input.requestId)) {
        throw { code: 'conflict', reason: 'request_already_active' };
      }

      // 中文：文件转写必须先拥有设置层冻结的完整路由，再交给 Registry 选择适配器。
      if (!input.route) {
        throw {
          code: 'provider_not_configured',
          reason: 'stt_route_required',
        };
      }

      /** 中文：复制路由，防止调用方在异步保存音频期间改写 Provider 选择。 */
      const frozenCapabilityRoute = Object.freeze({ ...input.route });
      /** 中文：复制文件请求配置，保证执行期间只消费启动时的设置快照。 */
      const frozenRequest = Object.freeze({
        ...input,
        route: frozenCapabilityRoute,
      });
      const service = deps.providerRegistry.resolve({
        providerId: frozenCapabilityRoute.providerId,
        serviceId: frozenCapabilityRoute.serviceId,
      });
      const sessionId =
        frozenRequest.sessionId ??
        `stt-file-session-${frozenRequest.requestId}`;
      const scopeKey =
        frozenRequest.scopeKey ?? `stt-file-scope-${frozenRequest.requestId}`;
      const context: SttSessionContext = Object.freeze({
        /** 中文：从设置路由生成只读的文件执行路由。 */
        route: createSttExecutionRoute(frozenCapabilityRoute, {
          language: frozenRequest.language,
        }),
        /** 中文：绑定保存音频任务的并发隔离作用域。 */
        scopeKey,
        /** 中文：当前文件会话的单调代次，用于迟到结果诊断。 */
        generation: ++nextSessionGeneration,
        /** 中文：当前文件请求跨层关联使用的会话身份。 */
        sessionId,
      });
      /** 中文：streaming 与 local_session 文件任务都持有同一个公共 Session 句柄。 */
      let streamingSession: SttFileTranscriptionSession | undefined;
      const storedAudioAdapter = service.storedAudioAdapter;
      const session = createAiCapabilityExecutionScope<
        SttSessionContext,
        never,
        never,
        never
      >({
        context,
        onCancel: async () => {
          /** 中文：取消通过公共 Session 句柄下传，保持各 Provider 计费事实不被回滚。 */
          await streamingSession?.cancel();
        },
      });
      active.set(frozenRequest.requestId, session);
      try {
        if (storedAudioAdapter) {
          return await runWithFailureContext({
            route: frozenRequest.route,
            requestId: frozenRequest.requestId,
            stage: 'provider',
            run: () =>
              session.run(async ({ context: sessionContext, signal }) => {
                const result = await executeSttStoredAudioTranscription(
                  Object.freeze({
                    ...frozenRequest,
                    /** 中文：公共作用域为 Provider 文件协议补齐稳定并发身份。 */
                    scopeKey: sessionContext.scopeKey,
                    sessionId: sessionContext.sessionId,
                  }),
                  {
                    /** 中文：原生文件执行继续使用同一份 Provider Registry。 */
                    registry: deps.providerRegistry,
                    /** 中文：公共取消信号继续贯穿 Provider 文件协议。 */
                    signal,
                    ...(deps.storedAudioExecution ?? {}),
                  }
                );
                return {
                  requestId: frozenRequest.requestId,
                  text: result.value.text.trim(),
                };
              }),
          });
        }
        if (
          service.executionKind === 'streaming' ||
          service.executionKind === 'local_session'
        ) {
          if (
            (service.executionKind === 'streaming' &&
              !service.streamingAdapter) ||
            !deps.createStreamingSession
          ) {
            throw {
              code: 'provider_not_configured',
              reason: 'stt_session_file_unsupported',
            };
          }
          const createStreamingSession = deps.createStreamingSession;
          return await runWithFailureContext({
            route: frozenRequest.route,
            requestId: frozenRequest.requestId,
            stage: 'session',
            run: () =>
              session.run(({ context: sessionContext, signal }) => {
                const createdSession = createStreamingSession({
                  /** 中文：保存音频沿用启动时冻结的完整请求，不重新选择 Provider。 */
                  request: Object.freeze({
                    ...frozenRequest,
                    scopeKey: sessionContext.scopeKey,
                    sessionId: sessionContext.sessionId,
                  }),
                  context: sessionContext,
                  signal,
                });
                streamingSession = createdSession;
                return createdSession.result;
              }),
          });
        }
        if (!deps.readFile || !deps.createUnaryClient) {
          throw {
            code: 'provider_not_configured',
            reason: 'stt_unary_file_runtime_unsupported',
          };
        }
        const readFile = deps.readFile;
        const createUnaryClient = deps.createUnaryClient;
        return await runWithFailureContext({
          route: frozenRequest.route,
          requestId: frozenRequest.requestId,
          stage: 'provider',
          run: () =>
            session.run(async ({ context: sessionContext, signal }) => {
              const audio = await readFile(frozenRequest.storageRef, signal);
              if (signal.aborted) {
                throw new DOMException(
                  'STT file transcription cancelled',
                  'AbortError'
                );
              }
              const client = createUnaryClient({
                /** 中文：普通 unary 沿用调用方冻结的 Provider + Service 路由。 */
                route: frozenRequest.route,
                /** 中文：公共取消信号继续传入通用 STT 客户端。 */
                signal,
                /** 中文：文件请求使用启动时冻结的语言配置。 */
                language: frozenRequest.language,
                ...(frozenRequest.listenConfig
                  ? { listenConfig: frozenRequest.listenConfig }
                  : {}),
              });
              const result = await client.transcribe(
                {
                  /** 中文：文件内容作为公共 STT 音频输入。 */
                  audio,
                  /** 中文：公共客户端只接收已验证的 WAV 格式。 */
                  format: readWavFormat(audio),
                  /** 中文：当前绑定音频契约固定使用 WAV。 */
                  mimeType: 'audio/wav',
                  /** 中文：复盘文件在物理层来自设备侧录音。 */
                  source: 'device',
                  /** 中文：保存音频的中性来源始终是 recording。 */
                  audioSource: 'recording',
                },
                {
                  /** 中文：文件请求沿用冻结的稳定请求 ID。 */
                  requestId: frozenRequest.requestId,
                  /** 中文：文件请求沿用公共会话隔离作用域。 */
                  scopeKey: sessionContext.scopeKey,
                  /** 中文：文件请求沿用公共 STT 会话身份。 */
                  sessionId: sessionContext.sessionId,
                  /** 中文：保存音频 unary 使用启动时冻结的执行模式。 */
                  mode: sessionContext.route.mode,
                  /** 中文：单次文件请求只交付最终文本。 */
                  operation:
                    sessionContext.route.mode === 'continuous_stream'
                      ? 'final'
                      : 'commit',
                }
              );
              return {
                requestId: frozenRequest.requestId,
                text: result.text.trim(),
              };
            }),
        });
      } finally {
        if (active.get(frozenRequest.requestId) === session) {
          active.delete(frozenRequest.requestId);
        }
      }
    },
    cancel: requestId => {
      const session = active.get(requestId);
      if (session) {
        void session.cancel();
      }
    },
  };
};
