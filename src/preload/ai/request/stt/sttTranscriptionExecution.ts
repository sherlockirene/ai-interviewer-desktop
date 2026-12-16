/** 中文：统一执行一次 STT 按次转写请求。 */
import type { AiCapabilityLifecycleEvent } from '../aiCapabilityExecution';
import { executeAiCapabilityOperation } from '../aiCapabilityExecution';
import { composeProviderResultObservers } from './sttExecutionObservers';
import {
  normalizeSttAudioForRoute,
  resolveSttUsageUnit,
} from './sttExecutionPrimitives';
import { resolveSttExecutionService } from './sttExecutionServiceResolver';
import type {
  SttExecutionDependencies,
  SttExecutionRequest,
  SttExecutionResult,
  SttProviderResult,
} from './sttExecutionTypes';

export type { SttExecutionRequest } from './sttExecutionTypes';

/**
 * STT 按次请求的公共执行入口。
 * 只负责一次 Provider 操作，取消、超时和 Server 计费仍归公共生命周期。
 */
export const executeSttTranscription = async (
  /** 中文：设置层解析后冻结的 STT 请求参数。 */
  request: SttExecutionRequest,
  /** 中文：Provider Registry、Server 计费和生命周期观察依赖。 */
  dependencies: SttExecutionDependencies
): Promise<SttExecutionResult> => {
  const providerId = request.route.providerId.trim().toLowerCase();
  const service = resolveSttExecutionService(
    request.route,
    dependencies.registry
  );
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
  const adapter = service.adapter;
  if (!adapter) {
    throw new Error(
      `STT service has no unary adapter: ${providerId}:${request.route.serviceId}`
    );
  }
  const executionRequest: SttExecutionRequest = {
    ...request,
    /** 中文：所有 Provider 输入在公共边界绑定冻结 Route 的来源身份。 */
    audio: normalizeSttAudioForRoute(request.audio, request.route),
  };

  const executionContext = {
    /** 中文：本次请求所属的统一 AI 能力域。 */
    domain: 'stt' as const,
    /** 中文：公共生命周期中的稳定操作名称。 */
    operation: `transcribe_${request.operation}`,
    /** 中文：本次冻结后实际使用的 Provider。 */
    providerId,
    /** 中文：本次冻结后实际使用的模型。 */
    model: request.route.model,
    /** 中文：本地、BYOK 和 Server 的来源语义由设置层确定。 */
    source: request.route.source,
    /** 中文：本次请求的稳定关联键。 */
    requestKey: request.requestId,
    /** 中文：同一业务会话内用于并发隔离的作用域。 */
    scopeKey: request.scopeKey,
    /** 中文：不同会话允许并行，同一请求的取消由显式 signal 控制。 */
    cancelPolicy: 'parallel' as const,
  };

  const serverExecution =
    executionRequest.route.source === 'server'
      ? dependencies.createServerExecution?.(executionRequest)
      : undefined;
  const onLifecycleEvent = (event: AiCapabilityLifecycleEvent): void => {
    dependencies.onLifecycleEvent?.(event);
    serverExecution?.onLifecycleEvent?.(event);
  };

  return executeAiCapabilityOperation({
    executionContext,
    ...(serverExecution ? { descriptor: serverExecution.descriptor } : {}),
    ...(serverExecution ? { controlPlane: serverExecution.controlPlane } : {}),
    signal: request.signal,
    timeoutMs: request.timeoutMs,
    /** 中文：按 Service 声明选择请求或时长单位，不伪造实际用量。 */
    usageUnit: resolveSttUsageUnit(service),
    onUsageEvent: dependencies.onUsageEvent,
    onLifecycleEvent,
    ...(serverExecution?.onProviderFailure
      ? { onProviderFailure: serverExecution.onProviderFailure }
      : {}),
    ...(serverExecution?.mapProviderError
      ? { mapProviderError: serverExecution.mapProviderError }
      : {}),
    executeProvider: async context => {
      const providerResult: SttProviderResult = await adapter.transcribe({
        /** 中文：把原始请求和公共授权上下文一起交给 Provider 适配器。 */
        request: executionRequest,
        context,
      });
      return providerResult;
    },
    onProviderResult: composeProviderResultObservers(
      serverExecution?.onProviderResult,
      dependencies.onProviderResult
    ),
  });
};
