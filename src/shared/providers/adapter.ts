// src/shared/providers/adapter.ts
import type { AiProviderTransport } from 'lib/ai/AiProvider';
import type { AppError } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';

/** 中文：Provider Adapter 发现模型能力时接收的统一输入。 */
export type ProviderModelCapabilityDiscoveryInput = {
  /** 中文：当前 Provider 的地址、密钥和模型配置。 */
  config: {
    apiKey: string;
    baseUrl: string;
    model: string;
  };
  /** 中文：模型目录接口返回的模型标识；Adapter 只需处理这些模型。 */
  models: string[];
  /** 中文：调用方取消目录验证时，用于终止底层能力探测。 */
  signal?: AbortSignal;
};

/** 中文：Provider 自己负责把协议元数据转换为统一模型能力快照。 */
export type ProviderModelCapabilityDiscoveryAdapter = (
  input: ProviderModelCapabilityDiscoveryInput
) => Promise<AuthModelCapabilities>;

export interface ProviderRuntimeAdapter {
  createProvider: (
    config: {
      apiKey: string;
      model: string;
      baseUrl: string;
      /** 当前 Provider 按模型声明的能力，用于协议级能力协商。 */
      modelCapabilities?: AuthModelCapabilities;
    },
    signalProvider: () => AbortSignal | undefined
  ) => AiProviderTransport;

  mapProviderError: (error: unknown) => AppError;

  /** 中文：可选的 Provider 专属能力发现；Manifest 声明 provider_adapter 时使用。 */
  discoverModelCapabilities?: ProviderModelCapabilityDiscoveryAdapter;

  normalizeByokApiKey?: (apiKey: string) => string;
  // eslint-disable-next-line @stylistic/useLiteralKeys
  supportsServerBindingEndpoint?: boolean;
}

export const validateProviderAdapter = (
  module: unknown,
  providerId: string
): void => {
  if (!module || typeof module !== 'object') {
    throw new Error(`Provider "${providerId}" must export an object`);
  }

  const mod = module as Record<string, unknown>;

  if (typeof mod.createProvider !== 'function') {
    throw new Error(
      `Provider "${providerId}" must export createProvider function. Example: export const createProvider = (config) => new MyProvider(config)`
    );
  }

  if (typeof mod.mapProviderError !== 'function') {
    throw new Error(
      `Provider "${providerId}" must export mapProviderError function. `
    );
  }
};
