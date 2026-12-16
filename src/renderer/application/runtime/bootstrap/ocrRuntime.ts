import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { mapErrorToNotification } from 'renderer/application/domain/notification/mappings/shared/notificationMappings';
import {
  OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION,
  OCR_RECOGNITION_FAILED_NOTIFICATION,
} from 'renderer/application/domain/notification/mappings/shared/ocrNotifications';
import type { NotificationCapabilityContext } from 'renderer/application/domain/notification/types/notificationTypes';
import type { OcrCapabilityRoute } from 'shared/ocr/capabilityRoute';
// OCR 运行时装配：设置边界解析路由，领域服务执行识别，页面只接收结果。
import type { OcrImageInput, OcrResult } from 'shared/ocr/types';
import type { OcrRecognitionRequest } from 'shared/ocr/types';
import { getNotificationRuntime } from './notificationRuntime';

import { getSelectedOcrCapabilityRoute } from '../factories/ocrCapabilityRoute';
import { getWindowLogger } from '../factories/runtimeHelpers';

type OcrRuntime = {
  /** 中文：使用当前设置选择的 OCR 路由识别截图。 */
  recognizeScreenshot: (input: OcrImageInput) => Promise<OcrResult>;
};

/** 中文：Renderer 到 preload 的 OCR 识别桥接；不包含 Provider 实现。 */
export type OcrRecognitionBridge = (
  /** 中文：本次识别使用的路由和截图输入。 */
  request: OcrRecognitionRequest
) => Promise<OcrResult>;

/** 中文：OCR 运行时依赖；测试可注入桥接实现，生产使用 window.App。 */
export type OcrRuntimeDependencies = {
  /** 中文：可选的 preload OCR 公共执行桥接。 */
  recognizeScreenshot?: OcrRecognitionBridge;
  /** 中文：OCR 失败时复用的公共通知中心；生产默认使用应用单例。 */
  notificationCenter?: Pick<NotificationCenter, 'notify'>;
};

let runtimeInstance: OcrRuntime | null = null;

/** 中文：创建 OCR 运行时；Provider 注册只在运行时装配边界发生。 */
export const createOcrRuntime = (
  /** 中文：可选的 preload 桥接，供测试隔离和运行时装配。 */
  dependencies: OcrRuntimeDependencies = {}
): OcrRuntime => ({
  recognizeScreenshot: async (input: OcrImageInput): Promise<OcrResult> => {
    let route: OcrCapabilityRoute | null = null;
    try {
      route = getSelectedOcrCapabilityRoute();
      if (!route) {
        const error = new Error('ocr_provider_not_configured') as Error & {
          code?: string;
        };
        error.code = 'provider_not_configured';
        throw error;
      }
      const recognize =
        dependencies.recognizeScreenshot ??
        (typeof window !== 'undefined'
          ? window.App?.ocr?.recognizeScreenshot
          : undefined);
      if (!recognize) {
        const error = new Error('ocr_runtime_unavailable') as Error & {
          code?: string;
        };
        error.code = 'provider_not_configured';
        throw error;
      }
      return await recognize({ input, route });
    } catch (error) {
      const capabilityContext: NotificationCapabilityContext = route
        ? {
            domain: 'ocr',
            providerId: route.providerId,
            source: route.source,
          }
        : { domain: 'ocr' };
      const mapped = mapErrorToNotification({
        source: 'ai',
        error,
        capabilityContext,
      });
      const errorCode =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code ?? '')
          : '';
      const missingRoute = !route && errorCode === 'provider_not_configured';
      let notification = mapped.notification;
      if (missingRoute) {
        notification = OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION;
      } else if (
        ['fatal_unknown', 'retryable_network', 'retryable_model'].includes(
          mapped.productState ?? ''
        )
      ) {
        notification = {
          ...OCR_RECOGNITION_FAILED_NOTIFICATION,
          capabilityContext:
            mapped.notification?.capabilityContext ?? capabilityContext,
          dedupeKey: `${OCR_RECOGNITION_FAILED_NOTIFICATION.dedupeKey}:${route?.providerId ?? '-'}:${route?.source ?? '-'}`,
        };
      }
      getWindowLogger()?.warn('[ocr] recognition workflow failed', {
        stage: 'recognition',
        providerId: route?.providerId ?? null,
        code: notification?.code ?? 'retryable',
        reason: notification?.reason ?? null,
      });
      if (notification) {
        (
          dependencies.notificationCenter ?? getNotificationRuntime().center
        ).notify(notification);
      }
      throw error;
    }
  },
});

/** 中文：返回 OCR 单例运行时；每次识别重新读取设置并冻结本次路由。 */
export const getOcrRuntime = (): OcrRuntime => {
  if (!runtimeInstance) {
    runtimeInstance = createOcrRuntime();
  }
  return runtimeInstance;
};

/** 中文：仅供 Story/Test 隔离运行时单例，不影响生产业务。 */
export const resetOcrRuntimeForStories = (): void => {
  runtimeInstance = null;
};

export type { OcrRuntime };
