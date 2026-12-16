// OCR API exposure for renderer usage.

import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { OcrRecognitionRequest, OcrResult } from 'shared/ocr/types';
import { isScreenshotCaptureCancelled } from 'shared/screenshot/captureCancellation';
import { preloadLogger } from '../logger';
import type { createAuthorizationAPI } from '../permissions/authorizationAPI';
import { formatPreloadError } from '../utils/formatPreloadError';
import { captureScreenshot } from './captureScreenshot';
import {
  type OcrProviderRegistry,
  executeOcrRecognition,
} from './ocrExecution';

import { createOcrRuntimeDependencies } from './ocrRuntimeDependencies';

type AuthorizationAPI = ReturnType<typeof createAuthorizationAPI>;

/** 中文：OCR API 的可替换识别依赖，供测试隔离 Provider 和公共执行链。 */
export type OcrRecognitionExecutor = (
  /** 中文：设置层冻结的 OCR 路由与截图输入。 */
  request: OcrRecognitionRequest & { signal?: AbortSignal }
) => Promise<OcrResult>;

export type OcrApiDependencies = Parameters<
  typeof createOcrRuntimeDependencies
>[0] & {
  /** 中文：运行时装配根注入的唯一 OCR Provider Registry。 */
  registry: OcrProviderRegistry;
  /** 中文：可选的识别实现；生产默认使用 preload 公共 OCR 执行入口。 */
  recognizeScreenshot?: OcrRecognitionExecutor;
  /** 中文：跨能力用量事件观察器；不参与截图或 OCR 结果解析。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
};

/**
 * Create the OCR API surface exposed to the renderer.
 */
export const createOcrAPI = (
  /** 中文：屏幕截图权限能力。 */
  authorization: AuthorizationAPI,
  /** 中文：运行时装配根注入的 OCR Registry 和可替换识别依赖。 */
  dependencies: OcrApiDependencies
) => {
  if (!dependencies.registry) {
    throw new Error('ocr_provider_registry_required');
  }
  const activeRecognitions = new Map<string, AbortController>();
  const recognizeScreenshot =
    dependencies.recognizeScreenshot ??
    (async (request: OcrRecognitionRequest): Promise<OcrResult> => {
      const result = await executeOcrRecognition(request, {
        /** 中文：默认 OCR 识别只使用根注入的 Registry。 */
        ...createOcrRuntimeDependencies(dependencies),
        registry: dependencies.registry,
        onUsageEvent: dependencies.onCapabilityUsageEvent,
      });
      return result.value;
    });

  return {
    /** 中文：按业务请求身份取消，信号贯穿原有 OCR 执行/计费与 Provider。 */
    cancelRecognition: async (requestKey: string): Promise<boolean> => {
      const controller = activeRecognitions.get(requestKey);
      if (!controller) return false;
      controller.abort();
      return true;
    },
    captureScreenshot: async () => {
      if (!authorization?.detect || !authorization?.authorize) {
        throw new Error('authorization_unavailable');
      }

      try {
        /** 中文：真实截图必须直接消费用户手势，不能先等待异步来源探针。 */
        return await captureScreenshot();
      } catch (error) {
        if (isScreenshotCaptureCancelled(error)) return undefined;
        /** 中文：截图失败后才读取原始权限，避免权限探针阻断真实截图。 */
        const detected = await authorization
          .detect({ lane: 'screen_capture' })
          .catch(() => undefined);
        const status = detected?.screenCapture?.status;
        preloadLogger.warn('[ocr] capture failure permission snapshot', {
          screenPermission: status ?? 'unavailable',
        });
        if (
          status === 'not_determined' ||
          status === 'denied' ||
          status === 'restricted'
        ) {
          /** 中文：只有真实截图失败且系统权限未授予时才打开授权恢复流程。 */
          const recovered = await authorization.authorize({
            lane: 'screen_capture',
          });
          // 中文：系统状态可能已变化；恢复检测已授予时保留原始截图失败，不能再宣称未授权。
          if (recovered?.screenCapture?.status === 'granted')
            throw new Error(formatPreloadError(error));
          throw new Error('permission_requesting');
        }
        throw new Error(formatPreloadError(error));
      }
    },

    // 新增：开发模式重置权限
    resetScreenPermission: async () => {
      if (!authorization?.reset) {
        throw new Error('reset_unavailable');
      }
      return await authorization.reset('screen_capture');
    },

    /** 中文：使用设置层冻结的 OCR 路由识别截图，返回领域标准结果。 */
    recognizeScreenshot: async (request: OcrRecognitionRequest) => {
      const startedAt = Date.now();
      const controller = new AbortController();
      const key = request.requestKey;
      if (key && activeRecognitions.has(key))
        throw new Error('ocr_request_already_running');
      if (key) activeRecognitions.set(key, controller);
      preloadLogger.info('[ocr] recognition requested', {
        /** 中文：本次识别固定使用的 Provider，不在执行中重新选择。 */
        providerId: request.route.providerId,
        /** 中文：关联请求身份，用于串联截图、识别和公共生命周期日志。 */
        requestKey: request.requestKey ?? null,
        /** 中文：业务作用域，用于区分并行会话。 */
        scopeKey: request.scopeKey ?? null,
        /** 中文：截图元数据，不记录图像和识别文本。 */
        byteLength: request.input.image.byteLength,
        width: request.input.width,
        height: request.input.height,
      });
      try {
        const result = await recognizeScreenshot({
          ...request,
          signal: controller.signal,
        });
        preloadLogger.info('[ocr] recognition completed', {
          /** 中文：识别结果的可观测摘要，不记录完整文本。 */
          providerId: request.route.providerId,
          requestKey: request.requestKey ?? null,
          textLength: result.text.trim().length,
          blockCount: result.blocks.length,
          elapsedMs: Date.now() - startedAt,
        });
        return result;
      } catch (error) {
        preloadLogger.error('[ocr] recognition failed', {
          /** 中文：记录失败阶段和原因，避免业务层只看到泛化错误。 */
          providerId: request.route.providerId,
          requestKey: request.requestKey ?? null,
          errorMessage: error instanceof Error ? error.message : String(error),
          elapsedMs: Date.now() - startedAt,
        });
        throw new Error(formatPreloadError(error));
      } finally {
        if (key && activeRecognitions.get(key) === controller)
          activeRecognitions.delete(key);
      }
    },
  };
};
