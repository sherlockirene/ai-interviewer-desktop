import {
  type SttSessionContext,
  createSttExecutionRoute,
} from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServerExecutionOptions } from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServiceResolver } from 'preload/ai/request/stt/sttProviderRegistry';
import type { SttStoredAudioExecutionDependencies } from 'preload/ai/request/stt/sttStoredAudioExecution';
import { preloadLogger } from 'preload/logger';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionSession,
} from 'shared/stt/fileTranscription';
import {
  createSttFileTranscriptionError,
  isSttFileTranscriptionError,
} from 'shared/stt/fileTranscription';
import type { SttAudioSourceRegistry } from '../../audio/sttAudioSourceRegistry';
import type { SttBatchClient } from '../orchestration/batch/infra/client';
import {
  type SttStreamingSessionRuntime,
  createSttStreamingSessionRuntime,
} from '../orchestration/streaming/streamingSessionRuntime';
import {
  type BoundAudioFileTranscriptionRuntime,
  createBoundAudioFileTranscriptionRuntime,
  readWavFormat,
} from '../runtime/replay/boundAudioFileTranscription';

/** 中文：读取已关闭录音文件的最小端口，文件协调器不依赖具体文件系统。 */
export type SttStoredAudioReader = (
  /** 中文：已关闭 WAV 文件的绝对路径。 */
  storageRef: string,
  /** 中文：取消文件读取时继续传递的信号。 */
  signal?: AbortSignal
) => Promise<Uint8Array>;

/** 中文：创建 unary 文件客户端的端口，路由和取消信号由公共链路冻结。 */
export type SttUnaryFileClientFactory = (input: {
  /** 中文：设置边界冻结的 Provider + Service 路由。 */
  route: SttCapabilityRoute<string>;
  /** 中文：本次文件任务的公共取消信号。 */
  signal: AbortSignal;
  /** 中文：本次文件任务启动时冻结的识别语言。 */
  language?: string;
  /** 中文：本次文件任务启动时冻结的识别配置。 */
  listenConfig?: SttFileTranscriptionRequest['listenConfig'];
}) => SttBatchClient;

/** 中文：文件转写协调器依赖，业务层只提供输入端口，不提供 Provider 分支。 */
export type SttFileTranscriptionCoordinatorDependencies = {
  /** 中文：运行时唯一 STT Service Registry，负责解析冻结路由。 */
  providerRegistry: SttServiceResolver;
  /** 中文：统一音频来源注册表，保存音频也必须经过同一输入抽象。 */
  audioSourceRegistry: SttAudioSourceRegistry;
  /** 中文：保存音频读取端口，便于测试替换和取消传播。 */
  readFile: SttStoredAudioReader;
  /** 中文：普通 unary 文件请求的公共客户端工厂。 */
  createUnaryClient: SttUnaryFileClientFactory;
  /** 中文：测试或宿主注入的文件运行时；注入后不重复创建。 */
  fileTranscriptionRuntime?: BoundAudioFileTranscriptionRuntime;
  /** 中文：公共用量观察器，文件路径不自行计算或上报计费。 */
  onUsageEvent?: AiCapabilityUsageObserver;
  /** 中文：Streaming 文件会话复用的公共 Server 控制面参数。 */
  serverExecutionOptions?: SttServerExecutionOptions;
  /** 中文：Provider 原生文件协议复用的公共计费配置。 */
  storedAudioExecution?: Omit<
    SttStoredAudioExecutionDependencies,
    'registry' | 'signal'
  >;
};

/** 中文：文件转写协调器暴露给 STT Facade 的最小业务入口。 */
export type SttFileTranscriptionCoordinator = {
  /** 中文：执行一个已经冻结 Provider 路由的已保存音频转写请求。 */
  transcribeBoundAudio: BoundAudioFileTranscriptionRuntime['transcribe'];
  /** 中文：按稳定请求 ID真正取消对应的文件任务。 */
  cancelBoundAudioTranscription: BoundAudioFileTranscriptionRuntime['cancel'];
};

/** 创建独立的文件转写协调器，不改变实时 STT 的生命周期。 */
export const createSttFileTranscriptionCoordinator = (
  /** 中文：文件协调器所需的公共端口和运行时 Registry。 */
  deps: SttFileTranscriptionCoordinatorDependencies
): SttFileTranscriptionCoordinator => {
  const createStreamingFileSession = (input: {
    /** 中文：文件业务边界冻结的 Provider 路由和稳定请求身份。 */
    request: SttFileTranscriptionRequest;
    /** 中文：公共会话执行器生成的冻结上下文。 */
    context: SttSessionContext;
    /** 中文：公共取消信号，贯穿文件读取、音频发送和 Provider 会话。 */
    signal: AbortSignal;
  }): SttFileTranscriptionSession => {
    let streamingRuntime: SttStreamingSessionRuntime | null = null;
    const result = (async () => {
      let stage: 'read' | 'decode' | 'session_start' | 'session_finish' =
        'read';
      try {
        const audio = await deps.readFile(
          input.request.storageRef,
          input.signal
        );
        if (input.signal.aborted) {
          throw new DOMException(
            'STT file transcription cancelled',
            'AbortError'
          );
        }
        stage = 'decode';
        const format = readWavFormat(audio);
        const audioInput = deps.audioSourceRegistry.create('recording', {
          /** 中文：保存音频已读取完成，输入源只负责解码和分块。 */
          readAudio: async () => ({
            audio,
            format,
            mimeType: 'audio/wav' as const,
            source: 'device' as const,
            /** 中文：保存音频显式标记为 recording，不伪装成实时设备来源。 */
            audioSource: 'recording' as const,
          }),
          /** 中文：文件输入片段使用稳定的当前时间作为诊断时间戳。 */
          now: () => Date.now(),
        });
        const route = createSttExecutionRoute(input.request.route, {
          /** 中文：保存音频任务启动时冻结识别语言，不读取后续设置。 */
          language:
            input.request.language ?? input.request.listenConfig?.language,
        });
        /** 中文：从公共输入端和路由装配开始，失败应归类为 Session 启动阶段。 */
        stage = 'session_start';
        streamingRuntime = createSttStreamingSessionRuntime({
          /** 中文：保存音频和实时设备共享同一个 STT 音频输入端口。 */
          audioInput,
          /** 中文：文件输入使用 WAV 自身格式和统一分块大小。 */
          audioConfig: {
            sampleRate: format.sampleRate,
            channels: format.channels,
            chunkSize: 4096,
            mode: 'device',
            /** 中文：文件输入来源进入公共 Session 前冻结为 recording。 */
            audioSource: 'recording',
          },
          /** 中文：文件输入的 Provider、Service 和来源全部沿用冻结路由。 */
          request: {
            requestId: input.request.requestId,
            scopeKey: input.context.scopeKey,
            sessionId: input.context.sessionId,
            mode: route.mode,
            route,
            /** 中文：本地 Session 必须从请求中取得同一份冻结会话身份。 */
            sessionContext: input.context,
            /** 中文：保存音频沿用任务开始时冻结的识别配置。 */
            ...(input.request.listenConfig
              ? { listenConfig: input.request.listenConfig }
              : {}),
            signal: input.signal,
          },
          /** 中文：文件重识别复用公共会话的作用域、代次和会话身份。 */
          sessionContext: input.context,
          /** 中文：Streaming Provider 与 Server 会话工厂仍由同一 Registry 解析。 */
          dependencies: {
            registry: deps.providerRegistry,
            onUsageEvent: deps.onUsageEvent,
            serverExecutionOptions: deps.serverExecutionOptions,
          },
          /** 中文：文件业务只等待最终结果，不订阅增量展示事件。 */
          onEvent: () => undefined,
        });
        await streamingRuntime.start();
        stage = 'session_finish';
        const finalResult = await streamingRuntime.stop();
        return {
          requestId: input.request.requestId,
          text: finalResult?.value?.text?.trim() ?? '',
        };
      } catch (error) {
        await streamingRuntime?.cancel().catch(() => undefined);
        if (
          isSttFileTranscriptionError(error) ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          throw error;
        }
        throw createSttFileTranscriptionError({
          stage,
          providerId: input.request.route.providerId,
          serviceId: input.request.route.serviceId,
          requestId: input.request.requestId,
          cause: error,
        });
      }
    })();
    return {
      /** 中文：文件 Streaming Session 的最终结果沿用绑定音频业务契约。 */
      result,
      /** 中文：取消真正停止文件输入、Provider 会话和公共计费收口。 */
      cancel: async () => {
        await streamingRuntime?.cancel();
      },
    };
  };

  const runtime =
    deps.fileTranscriptionRuntime ??
    createBoundAudioFileTranscriptionRuntime({
      /** 中文：普通 unary 和 streaming 统一从同一个 Provider Registry 解析。 */
      providerRegistry: deps.providerRegistry,
      readFile: deps.readFile,
      createUnaryClient: deps.createUnaryClient,
      /** 中文：保存音频的 streaming Service 复用公共长会话执行器。 */
      createStreamingSession: createStreamingFileSession,
      /** 中文：Provider 原生文件协议也复用公共计费执行器。 */
      storedAudioExecution: deps.storedAudioExecution,
    });

  return {
    transcribeBoundAudio: async input => {
      try {
        return await runtime.transcribe(input);
      } catch (error) {
        if (isSttFileTranscriptionError(error)) {
          preloadLogger.warn('stt.file_transcription.failed', {
            requestId: error.requestId,
            providerId: error.providerId,
            serviceId: error.serviceId,
            stage: error.stage,
            ...(error.causeMessage ? { causeMessage: error.causeMessage } : {}),
          });
        }
        throw error;
      }
    },
    cancelBoundAudioTranscription: requestId => runtime.cancel(requestId),
  };
};
