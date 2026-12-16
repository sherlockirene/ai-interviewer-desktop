import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';
// Provider validation facade for preload AI flows.
import type { AppError } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';

import { preloadLogger } from '../logger';
import { readSettingsSnapshot } from './core/aiConfig';
import { createProviderError } from './core/providerError';
import type { AiProviderRegistry } from './core/providerRegistry';
import { resolveProviderValidationAdapter } from './core/providerValidationRegistry';

type ProviderValidationResult = {
  ok: boolean;
  models?: string[];
  /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
  modelCatalogsByDomain?: ModelCatalogsByDomain;
  modelCapabilities?: AuthModelCapabilities;
  error?: AppError;
};

type ProviderModelValidationResult = {
  ok: boolean;
  /** 中文：单模型验证阶段发现的能力，供设置页更新当前模型缓存。 */
  modelCapabilities?: AuthModelCapabilities;
  error?: AppError;
};

const createProviderNotConfiguredResult = (): {
  ok: false;
  error: AppError;
} => ({
  ok: false,
  error: createProviderError('provider_not_configured'),
});

type ValidationOperation = 'validate' | 'listModels' | 'validateModel';

const logValidationStart = (
  providerId: AiProviderId,
  op: ValidationOperation
) => {
  preloadLogger.info('[provider.validation.start]', {
    providerId,
    op,
  });
};

const logValidationResult = (input: {
  providerId: AiProviderId;
  op: ValidationOperation;
  registryProviderResolved: boolean;
  ok: boolean;
  errorCode?: AppError['code'] | null;
  modelCount?: number;
}) => {
  preloadLogger[input.ok ? 'info' : 'warn'](
    input.ok ? '[provider.validation.ok]' : '[provider.validation.fail]',
    {
      providerId: input.providerId,
      op: input.op,
      registryProviderResolved: input.registryProviderResolved,
      code: input.errorCode ?? null,
      ...(input.modelCount !== undefined
        ? { modelCount: input.modelCount }
        : {}),
    }
  );
};

const resolveValidationAdapter = async (
  providerId: AiProviderId,
  op: ValidationOperation,
  /** 中文：本次应用实例注入的 LLM Provider Registry。 */
  providerRegistry: AiProviderRegistry
) => {
  logValidationStart(providerId, op);
  const snapshot = await readSettingsSnapshot();
  const runtimeProvider = providerRegistry.isRuntimeProvider(providerId)
    ? providerId
    : null;
  if (!runtimeProvider) {
    logValidationResult({
      providerId,
      op,
      registryProviderResolved: false,
      ok: false,
      errorCode: 'provider_not_configured',
    });
    return {
      ok: false as const,
      error: createProviderNotConfiguredResult().error,
    };
  }
  return {
    ok: true as const,
    snapshot,
    adapter: resolveProviderValidationAdapter(runtimeProvider),
  };
};

export const createAiValidationApi = (
  /** 中文：Preload 装配根注入的唯一 LLM Provider Registry。 */
  providerRegistry: AiProviderRegistry
) => ({
  validateProvider: async (
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<ProviderValidationResult> => {
    const resolved = await resolveValidationAdapter(
      providerId,
      'validate',
      providerRegistry
    );
    if (!resolved.ok) {
      return { ok: false, error: resolved.error };
    }
    const result = await resolved.adapter.validate(resolved.snapshot, config);
    logValidationResult({
      providerId,
      op: 'validate',
      registryProviderResolved: true,
      ok: result.ok,
      errorCode: result.error?.code ?? null,
      modelCount: result.models?.length ?? 0,
    });
    return result;
  },
  listProviderModels: async (
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<ProviderValidationResult> => {
    const resolved = await resolveValidationAdapter(
      providerId,
      'listModels',
      providerRegistry
    );
    if (!resolved.ok) {
      return { ok: false, error: resolved.error };
    }
    if (!resolved.adapter.listModels) {
      logValidationResult({
        providerId,
        op: 'listModels',
        registryProviderResolved: true,
        ok: false,
        errorCode: 'provider_not_configured',
      });
      return createProviderNotConfiguredResult();
    }
    const result = await resolved.adapter.listModels(resolved.snapshot, config);
    logValidationResult({
      providerId,
      op: 'listModels',
      registryProviderResolved: true,
      ok: result.ok,
      errorCode: result.error?.code ?? null,
      modelCount: result.models?.length ?? 0,
    });
    return result;
  },
  validateProviderModel: async (
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<ProviderModelValidationResult> => {
    const resolved = await resolveValidationAdapter(
      providerId,
      'validateModel',
      providerRegistry
    );
    if (!resolved.ok) {
      return { ok: false, error: resolved.error };
    }
    if (!resolved.adapter.validateModel) {
      logValidationResult({
        providerId,
        op: 'validateModel',
        registryProviderResolved: true,
        ok: false,
        errorCode: 'provider_not_configured',
      });
      return createProviderNotConfiguredResult();
    }
    const result = await resolved.adapter.validateModel(
      resolved.snapshot,
      config
    );
    logValidationResult({
      providerId,
      op: 'validateModel',
      registryProviderResolved: true,
      ok: result.ok,
      errorCode: result.error?.code ?? null,
    });
    return result;
  },
});
