/** 中文：统一执行 Provider 原生保存音频转写请求。 */
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import type {
  AiCapabilityLifecycleEvent,
  AiCapabilityTransportResult,
} from '../aiCapabilityExecution';
import { executeAiCapabilityOperation } from '../aiCapabilityExecution';
import { composeProviderResultObservers } from './sttExecutionObservers';
import { resolveSttStoredAudioUsageUnit } from './sttExecutionPrimitives';
import { resolveSttExecutionService } from './sttExecutionServiceResolver';
import { createSttExecutionRoute } from './sttExecutionTypes';
import type { SttExecutionDependencies } from './sttExecutionTypes';
import type { SttStoredAudioProviderResult } from './sttProviderAdapter';
import type { SttServiceResolver } from './sttProviderRegistry';

/** 中文：保存音频执行入口所需的 Registry、计费和观察依赖。 */
export type SttStoredAudioExecutionDependencies = {
  /** 中文：根据冻结 Provider + Service 路由取得唯一文件协议适配器。 */
  registry: SttServiceResolver;
  /** 中文：本次保存音频任务的公共取消信号。 */
  signal?: AbortSignal;
  /** 中文：Server 控制面认证会话。 */
  authStore?: AuthSessionStore;
  /** 中文：可替换的 Server 控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：Server reserve、authorize、report、settle 使用的 API 地址。 */
  reserveApiBaseUrl?: string;
  /** 中文：Server 预留失败时使用的兼容金额。 */
  reserveAmount?: number;
  /** 中文：Server 预留的最长有效期，单位为秒。 */
  reserveExpiresInSeconds?: number;
  /** 中文：文件 Provider 结果的公共观察器。 */
  onProviderResult?: (
    /** 中文：Provider 原生文件结果和用量信封。 */
    result: SttStoredAudioProviderResult
  ) => void | Promise<void>;
  /** 中文：公共生命周期观察器，用于 Debug 和 telemetry。 */
  onLifecycleEvent?: (event: AiCapabilityLifecycleEvent) => void;
  /** 中文：跨能力用量观察器；不参与文件文本处理。 */
  onUsageEvent?: SttExecutionDependencies['onUsageEvent'];
};

/**
 * 中文：保存音频唯一公共执行入口。
 * Provider 文件协议只负责请求；Server 仍通过公共计费生命周期收口。
 */
export const executeSttStoredAudioTranscription = async (
  /** 中文：设置层已经冻结的保存音频请求和 Provider 路由。 */
  request: SttFileTranscriptionRequest,
  /** 中文：Provider Registry、Server 计费和取消传播依赖。 */
  dependencies: SttStoredAudioExecutionDependencies
): Promise<AiCapabilityTransportResult<SttFileTranscriptionResult>> => {
  const route = createSttExecutionRoute(request.route, {
    /** 中文：保存音频识别语言在执行开始时一次性冻结。 */
    language: request.language ?? request.listenConfig?.language,
  });
  const service = resolveSttExecutionService(route, dependencies.registry);
  const providerId = route.providerId.trim().toLowerCase();
  const storedAudioAdapter = service.storedAudioAdapter;
  if (
    service.capability.storedAudio.executionKind !== 'provider_native' ||
    !storedAudioAdapter
  ) {
    throw new Error(
      `STT service has no provider-native stored audio adapter: ${providerId}:${route.serviceId}`
    );
  }

  const frozenRequest = Object.freeze({
    ...request,
    /** 中文：Provider 文件协议只能消费执行开始时冻结的路由。 */
    route: Object.freeze({ ...request.route }),
  });
  const serverExecution =
    route.source === 'server'
      ? service.storedAudioServerExecutionFactory?.create({
          /** 中文：Server 文件工厂只接收冻结请求和公共控制面配置。 */
          request: frozenRequest,
          /** 中文：Server 控制面认证会话。 */
          authStore: dependencies.authStore,
          /** 中文：可替换的 Server 控制面请求执行器。 */
          controlPlaneClient: dependencies.controlPlaneClient,
          /** 中文：reserve、authorize、report、settle 使用的 API 地址。 */
          reserveApiBaseUrl: dependencies.reserveApiBaseUrl ?? '',
          /** 中文：Server 预留失败时使用的兼容金额。 */
          reserveAmount: dependencies.reserveAmount ?? 60,
          /** 中文：Server 预留的最长有效期，单位为秒。 */
          reserveExpiresInSeconds: dependencies.reserveExpiresInSeconds ?? 300,
        })
      : undefined;
  if (route.source === 'server' && !serverExecution) {
    throw new Error(
      `STT service has no provider-native stored audio server execution factory: ${providerId}:${route.serviceId}`
    );
  }

  const executionContext = {
    /** 中文：保存音频仍属于统一 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：公共生命周期中的保存音频稳定操作名。 */
    operation: 'transcribe_stored_audio',
    /** 中文：使用 Route 冻结的 Provider。 */
    providerId,
    /** 中文：使用 Route 冻结的模型。 */
    model: route.model,
    /** 中文：local、BYOK、Server 来源由设置路由决定。 */
    source: route.source,
    /** 中文：保存音频请求的稳定关联键。 */
    requestKey: request.requestId,
    /** 中文：保存音频任务的并发隔离作用域。 */
    scopeKey: request.scopeKey,
    /** 中文：不同保存音频请求允许并行。 */
    cancelPolicy: 'parallel' as const,
  };
  const onLifecycleEvent = (event: AiCapabilityLifecycleEvent): void => {
    dependencies.onLifecycleEvent?.(event);
    serverExecution?.onLifecycleEvent?.(event);
  };

  return executeAiCapabilityOperation<SttFileTranscriptionResult>({
    executionContext,
    ...(serverExecution ? { descriptor: serverExecution.descriptor } : {}),
    ...(serverExecution ? { controlPlane: serverExecution.controlPlane } : {}),
    signal: dependencies.signal,
    usageUnit: resolveSttStoredAudioUsageUnit(service),
    onUsageEvent: dependencies.onUsageEvent,
    onLifecycleEvent,
    ...(serverExecution?.onProviderFailure
      ? { onProviderFailure: serverExecution.onProviderFailure }
      : {}),
    ...(serverExecution?.mapProviderError
      ? { mapProviderError: serverExecution.mapProviderError }
      : {}),
    executeProvider: async context => {
      const signal = context.signal ?? new AbortController().signal;
      const cancelProvider = () => {
        void storedAudioAdapter.cancel?.(request.requestId);
      };
      if (storedAudioAdapter.cancel) {
        signal.addEventListener('abort', cancelProvider, { once: true });
      }
      try {
        return await storedAudioAdapter.transcribe({
          /** 中文：Provider 文件协议只接收已冻结的保存音频请求。 */
          request: frozenRequest,
          /** 中文：公共取消信号必须传入底层文件请求。 */
          signal,
          /** 中文：Provider 从公共上下文读取 Server 授权，不读取设置。 */
          context,
        });
      } finally {
        if (storedAudioAdapter.cancel) {
          signal.removeEventListener('abort', cancelProvider);
        }
      }
    },
    onProviderResult: composeProviderResultObservers(
      serverExecution?.onProviderResult,
      dependencies.onProviderResult
    ),
  });
};
