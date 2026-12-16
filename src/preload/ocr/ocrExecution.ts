/** 中文：OCR 三来源共用执行；协议、凭据和计费终态分别由 Adapter 与公共层负责。 */
import { OcrService } from 'lib/ocr/OcrService';
import {
  executeAiCapabilityOperation,
  type AiCapabilityLifecycleEvent,
  type AiCapabilityTransportResult,
} from 'preload/ai/request/aiCapabilityExecution';
import { createClientTraceId } from 'preload/ai/request/aiRequestHelpers';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import { isOcrCapabilitySourceSupported } from 'shared/ocr/capabilityRoute';
import type {
  OcrRecognitionRequest,
  OcrResult,
  OcrProviderResult,
} from 'shared/ocr/types';
import {
  resolveOcrProvider,
  type OcrProviderRegistry,
} from './ocrProviderRegistry';
import {
  prepareOcrSource,
  type OcrSourceDependencies,
} from './ocrSourcePreparation';
export {
  createOcrProviderRegistry,
  resolveOcrProvider,
} from './ocrProviderRegistry';
export type {
  OcrProviderRegistry,
  OcrProviderRuntimeRegistration,
  OcrProviderRuntimeEntry,
  CreateOcrProviderRegistryOptions,
} from './ocrProviderRegistry';

/** 中文：由组合根提供的 OCR 协议、凭据、计费及观测依赖。 */
export type OcrExecutionDependencies = OcrSourceDependencies & {
  /** 中文：当前应用实例的协议适配器注册表。 */ registry: OcrProviderRegistry;
  /** 中文：只读生命周期观察器。 */ onLifecycleEvent?: (
    event: AiCapabilityLifecycleEvent
  ) => void;
  /** 中文：只读跨能力用量观察器。 */ onUsageEvent?: AiCapabilityUsageObserver;
};
/** 中文：业务只提交冻结路由与截图，消费统一 OCR 结果。 */
export const executeOcrRecognition = async (
  /** 中文：本次截图识别请求及公共取消信号。 */ request: OcrRecognitionRequest & {
    signal?: AbortSignal;
  },
  /** 中文：实例内的协议与安全执行依赖。 */ dependencies: OcrExecutionDependencies
): Promise<AiCapabilityTransportResult<OcrResult>> => {
  const route = freezeAiCapabilityRoute(request.route);
  const provider = resolveOcrProvider(route, dependencies.registry);
  if (
    route.domain !== 'ocr' ||
    !isOcrCapabilitySourceSupported(route.source, provider.sources)
  )
    throw {
      code: 'provider_not_configured',
      reason: 'ocr_source_not_supported',
    };
  const requestKey = request.requestKey ?? createClientTraceId();
  let receipt: OcrProviderResult | undefined;
  const prepared = await prepareOcrSource(
    { ...request, route, requestKey },
    provider,
    dependencies,
    () => receipt
  );
  const service = new OcrService({
    recognize: async (input, options) => {
      const result = await provider.recognize(input, options);
      receipt = result;
      return result;
    },
  });
  return executeAiCapabilityOperation<OcrResult>({
    executionContext: {
      domain: 'ocr',
      operation: 'recognize_screenshot',
      providerId: route.providerId,
      model: route.model ?? undefined,
      source: route.source,
      requestKey,
      scopeKey: request.scopeKey,
      cancelPolicy: 'parallel',
    },
    descriptor: prepared.descriptor,
    controlPlane: prepared.controlPlane,
    signal: request.signal,
    timeoutMs: request.timeoutMs,
    onLifecycleEvent: dependencies.onLifecycleEvent,
    usageUnit: route.source === 'local' ? 'request' : 'token',
    onUsageEvent: dependencies.onUsageEvent,
    executeProvider: async ({ signal, authorize }) => {
      if (signal?.aborted)
        throw new DOMException('OCR recognition cancelled', 'AbortError');
      const value = await service.recognize(request.input, {
        signal,
        requestId: requestKey,
        route: freezeAiCapabilityRoute({
          ...prepared.route,
          baseUrl: authorize?.binding?.endpoint ?? prepared.route.baseUrl,
        }),
        authentication: prepared.authentication(authorize),
      });
      return {
        value,
        usage: receipt?.usage,
        providerRequestId: receipt?.providerRequestId,
      };
    },
  });
};
