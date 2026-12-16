import { createClientTraceId } from 'preload/ai/request/aiRequestHelpers';
import { resolveSttExecutionService } from 'preload/ai/request/stt/sttExecutionServiceResolver';
import type {
  SttExecutionMode,
  SttExecutionOperation,
  SttExecutionRequest,
} from 'preload/ai/request/stt/sttExecutionTypes';
import { createSttExecutionRoute } from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttServiceResolver } from 'preload/ai/request/stt/sttProviderRegistry';
import { executeSttTranscription } from 'preload/ai/request/stt/sttTranscriptionExecution';
// client exposes the batch STT client entry point.
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttAudioInput } from 'shared/stt/types';

/** 中文：STT 单次云端请求的公共最大执行时间，单位为毫秒。 */
const DEFAULT_STT_TIMEOUT_MS = 30_000;

export type SttBatchClient = {
  /** 中文：使用当前冻结 Provider 配置执行一次 STT 音频转写。 */
  transcribe: (
    /** 中文：等待或句窗策略准备好的音频快照。 */
    input: SttAudioInput,
    /** 中文：本次快照对应的公共 STT 模式和生命周期阶段。 */
    options?: SttBatchTranscribeOptions
  ) => Promise<{ text: string }>;
};

/** Batch 调度器传给公共 STT 执行入口的阶段元数据。 */
export type SttBatchTranscribeOptions = {
  /** 中文：请求稳定标识；缺失时由 Client 生成。 */
  requestId?: string;
  /** 中文：同一面试会话内的并发隔离键。 */
  scopeKey?: string;
  /** 中文：本次音频请求所属的 STT 会话唯一标识。 */
  sessionId?: string;
  /** 中文：长占用或句窗按次模式。 */
  mode?: SttExecutionMode;
  /** 中文：partial、final 或 commit 阶段。 */
  operation?: SttExecutionOperation;
};

export type SttBatchClientConfig = {
  /** 中文：设置层在本次请求启动时冻结的完整 STT 路由。 */
  executionRoute: SttCapabilityRoute<string>;
  /** 中文：运行时装配的一份共享 STT Provider Registry。 */
  registry: SttServiceResolver;
  /** 中文：本次 STT 请求的识别语言。 */
  language?: string;
  /** 中文：本次 Batch 客户端共享的取消信号。 */
  signal?: AbortSignal;
  /** 中文：本次 STT 请求的公共最大执行时间，单位为毫秒；缺省使用统一预算。 */
  timeoutMs?: number;
  /** 中文：Server 控制面认证会话。 */
  authStore?: AuthSessionStore;
  /** 中文：可替换的 Server 控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：Server reserve、authorize、report、settle 使用的 API 地址。 */
  reserveApiBaseUrl: string;
  /** 中文：Server 预留失败时使用的兼容金额。 */
  reserveAmount: number;
  /** 中文：Server 预留的最长有效期，单位为秒。 */
  reserveExpiresInSeconds: number;
  /** 中文：跨能力用量事件观察器；不参与 STT 文本结果处理。 */
  onUsageEvent?: AiCapabilityUsageObserver;
};

const resolveTranscribeOptions = (
  /** 中文：Batch 调度器传入的阶段信息，可为空以兼容旧调用方。 */
  options: SttBatchTranscribeOptions | undefined,
  /** 中文：设置层已经冻结在 Route 中的本次 STT 模式。 */
  routeMode: SttExecutionMode
) => ({
  requestId: options?.requestId ?? createClientTraceId(),
  scopeKey: options?.scopeKey,
  sessionId: options?.sessionId,
  mode: options?.mode ?? routeMode,
  operation:
    options?.operation ??
    (routeMode === 'continuous_stream' ? 'final' : 'commit'),
});

/**
 * Creates the single unary STT client port used by all local, BYOK and Server providers.
 */
export const createSttBatchClient = (
  config: SttBatchClientConfig
): SttBatchClient => {
  const route = createSttExecutionRoute(config.executionRoute, {
    /** 中文：文件或实时请求启动时冻结的识别语言。 */
    language: config.language,
  });
  const service = resolveSttExecutionService(route, config.registry);
  const timeoutMs =
    typeof config.timeoutMs === 'number' &&
    Number.isFinite(config.timeoutMs) &&
    config.timeoutMs > 0
      ? config.timeoutMs
      : DEFAULT_STT_TIMEOUT_MS;

  if (route.executionKind !== 'unary' || service.executionKind !== 'unary') {
    throw new Error(
      `STT batch client only supports unary services: ${route.providerId}:${route.serviceId}`
    );
  }

  if (route.source === 'server' && !service.serverExecutionFactory) {
    throw new Error(
      `STT service has no server execution factory: ${route.providerId}:${route.serviceId}`
    );
  }

  return {
    transcribe: async (input, options) => {
      const request: SttExecutionRequest = {
        ...resolveTranscribeOptions(options, route.mode),
        route,
        /** 中文：本次单次请求使用的音频快照。 */
        audio: input,
        /** 中文：Batch 客户端共享的取消信号。 */
        signal: config.signal,
        /** 中文：本次请求使用的公共超时预算。 */
        timeoutMs,
      };
      const serverExecution =
        route.source === 'server'
          ? service.serverExecutionFactory?.create({
              /** 中文：Server 工厂只接收冻结请求和公共控制面配置。 */
              request,
              /** 中文：Server 控制面认证会话。 */
              authStore: config.authStore,
              /** 中文：可替换的 Server 控制面请求执行器。 */
              controlPlaneClient: config.controlPlaneClient,
              /** 中文：reserve、authorize、report、settle 使用的 API 地址。 */
              reserveApiBaseUrl: config.reserveApiBaseUrl,
              /** 中文：Server 预留失败时使用的兼容金额。 */
              reserveAmount: config.reserveAmount,
              /** 中文：Server 预留的最长有效期，单位为秒。 */
              reserveExpiresInSeconds: config.reserveExpiresInSeconds,
            })
          : undefined;
      const result = await executeSttTranscription(request, {
        /** 中文：公共执行器继续消费同一份显式注入 Registry。 */
        registry: config.registry,
        ...(serverExecution
          ? {
              /** 中文：公共执行器始终消费同一次 Server 执行依赖。 */
              createServerExecution: () => serverExecution,
            }
          : {}),
        onUsageEvent: config.onUsageEvent,
      });
      return { text: result.value.text };
    },
  };
};
