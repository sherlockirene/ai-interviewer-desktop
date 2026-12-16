// Facade for settings-related provider validation.
import type { AppError } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';

type PreloadAiApi = {
  validateProvider?: (
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ) => Promise<{
    ok: boolean;
    models?: string[];
    /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
    modelCatalogsByDomain?: ModelCatalogsByDomain;
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }>;
  listProviderModels?: (
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ) => Promise<{
    ok: boolean;
    models?: string[];
    /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
    modelCatalogsByDomain?: ModelCatalogsByDomain;
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }>;
  validateProviderModel?: (
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ) => Promise<{
    ok: boolean;
    /** 中文：单模型验证阶段发现的能力，供设置页刷新当前模型。 */
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }>;
};

const getApp = () => (typeof window === 'undefined' ? undefined : window.App);

const getAppAiApi = (): PreloadAiApi | undefined => getApp()?.ai;

export type AiProviderValidationResult = {
  ok: boolean;
  models?: string[];
  /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
  modelCatalogsByDomain?: ModelCatalogsByDomain;
  modelCapabilities?: AuthModelCapabilities;
  error?: AppError;
};

export interface SettingsValidationFacade {
  validateProvider(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<AiProviderValidationResult>;
  listProviderModels(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<{
    ok: boolean;
    models?: string[];
    /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
    modelCatalogsByDomain?: ModelCatalogsByDomain;
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }>;
  validateProviderModel(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<{
    ok: boolean;
    /** 中文：单模型验证阶段发现的能力，供设置页刷新当前模型。 */
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }>;
}

/**
 * Validation facade backed by preload AI API.
 */
export class PreloadSettingsValidationFacade
  implements SettingsValidationFacade
{
  public async validateProvider(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<AiProviderValidationResult> {
    const aiApi = getAppAiApi();
    if (!aiApi?.validateProvider) {
      return { ok: false, error: { code: 'provider_not_configured' } };
    }
    return aiApi.validateProvider(providerId, config);
  }

  public async listProviderModels(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<{
    ok: boolean;
    models?: string[];
    /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
    modelCatalogsByDomain?: ModelCatalogsByDomain;
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }> {
    const aiApi = getAppAiApi();
    if (!aiApi?.listProviderModels) {
      return { ok: false, error: { code: 'provider_not_configured' } };
    }
    return aiApi.listProviderModels(providerId, config);
  }

  public async validateProviderModel(
    providerId: AiProviderId,
    config?: AiProviderValidationConfig
  ): Promise<{
    ok: boolean;
    /** 中文：单模型验证阶段发现的能力，供设置页刷新当前模型。 */
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }> {
    const aiApi = getAppAiApi();
    if (!aiApi?.validateProviderModel) {
      return { ok: false, error: { code: 'provider_not_configured' } };
    }
    return aiApi.validateProviderModel(providerId, config);
  }
}
