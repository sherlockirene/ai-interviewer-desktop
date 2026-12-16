/** 中文：OCR 协议适配器注册与解析，不执行请求或准备凭据。 */
import type { OcrProvider } from 'shared/ocr/types';
import type { OcrCapabilityRoute } from 'shared/ocr/capabilityRoute';
import type { AppError } from 'shared/appError';
import {
  type AiCapabilityProviderRegistration,
  type AiCapabilityRegistry,
  createAiCapabilityRegistry,
} from '../ai/core/capabilityProviderRegistry';

/** 中文：OCR Registry 统一提供域标识、列举、存在性和 Provider 解析。 */
export type OcrProviderRegistry = AiCapabilityRegistry<
  string,
  string,
  OcrProvider
>;

/** 中文：单个 OCR Provider 的领域运行时实现入口。 */
export type OcrProviderRuntimeEntry = {
  /** 中文：负责图像文字识别的领域 Provider 实现。 */
  provider: OcrProvider;
};

/** 中文：OCR Provider 统一使用 providerId + entry 注册。 */
export type OcrProviderRuntimeRegistration =
  AiCapabilityProviderRegistration<OcrProviderRuntimeEntry>;

/** 中文：创建 OCR Registry 时传入的完整运行时注册项。 */
export type CreateOcrProviderRegistryOptions = {
  /** 中文：由唯一 ProviderPackage 装配根投影出的完整注册描述。 */
  providerRegistrations?: readonly OcrProviderRuntimeRegistration[];
};

/**
 * 中文：创建 OCR Provider 注册表；额外注册项用于测试隔离或扩展适配器。
 * 默认实例只持有主进程 Provider 的 IPC 适配器，Tesseract Worker 由主进程复用。
 */
export const createOcrProviderRegistry = (
  /** 中文：本次应用实例完整的 OCR Provider 注册项。 */
  options: CreateOcrProviderRegistryOptions = {}
): OcrProviderRegistry => {
  const registrations = options.providerRegistrations ?? [];
  const providers = new Map<string, OcrProvider>();
  for (const registration of registrations) {
    const providerId = registration.providerId.trim().toLowerCase();
    if (!providerId) {
      throw new Error('ocr_provider_id_cannot_be_empty');
    }
    if (!registration.entry.provider) {
      throw new Error(`ocr_provider_required:${providerId}`);
    }
    if (providers.has(providerId)) {
      throw new Error(`Duplicate OCR provider registration: ${providerId}`);
    }
    providers.set(providerId, registration.entry.provider);
  }

  return createAiCapabilityRegistry<string, string, OcrProvider>({
    /** 中文：OCR Provider 注册表属于图像文字识别能力域。 */
    domain: 'ocr',
    /** 中文：Provider 键来自当前显式注册的 OCR 实现。 */
    keys: [...providers.keys()],
    /** 中文：设置层 Provider 输入归一化为稳定小写键。 */
    normalizeQuery: query =>
      typeof query === 'string' ? query.trim().toLowerCase() : null,
    /** 中文：解析后的 Provider 只返回已注册的 OCR 实现。 */
    resolveKey: key => {
      const provider = providers.get(key);
      if (!provider) {
        throw new Error(`ocr_provider_not_configured:${key}`);
      }
      return provider;
    },
    /** 中文：未知 OCR Provider 显式失败并保留统一应用错误码。 */
    createMissingError: key => {
      const error = new Error(`ocr_provider_not_configured:${key}`) as Error & {
        code?: string;
      };
      error.code = 'provider_not_configured';
      return error;
    },
  });
};

/** 中文：从已冻结的 OCR 路由选择唯一 Provider；未知 Provider 显式失败。 */
export const resolveOcrProvider = (
  /** 中文：设置边界已经解析完成的 OCR 路由。 */
  route: OcrCapabilityRoute,
  /** 中文：OCR Provider 注册表。 */
  registry: OcrProviderRegistry
): OcrProvider => {
  try {
    return registry.resolve(route.providerId);
  } catch {
    throw {
      /** 中文：未注册 Provider 时不允许进入 OCR 公共执行或截图后的识别请求。 */
      code: 'provider_not_configured',
      /** 中文：稳定说明失败发生在 OCR 运行时 Provider 装配边界。 */
      reason: 'ocr_provider_not_registered',
    } satisfies AppError;
  }
};
