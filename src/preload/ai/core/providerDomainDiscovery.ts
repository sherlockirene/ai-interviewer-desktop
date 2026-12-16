/** 中文：按业务能力域逐次发现目录；分页和协议分类继续复用现有 Provider 列表实现。 */
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import type {
  ProviderModelListStrategy,
  ProviderValidationResult,
} from '../aiValidation';

/** 中文：枚举凭据的各能力域；显式请求只发布目标域，不把其他目录发布为空。 */
export const discoverProviderModelDomains = async (input: {
  /** 中文：本次业务要求的能力域，未指定时逐域发现所有声明域。 */
  domain?: keyof ModelCatalogsByDomain;
  /** 中文：Provider 声明的协议、能力目录及分域查询条件。 */
  strategy: ProviderModelListStrategy;
  /** 中文：复用既有分页、取消、错误映射与分类的列表请求。 */
  list: (
    strategy: ProviderModelListStrategy
  ) => Promise<ProviderValidationResult>;
}): Promise<ProviderValidationResult> => {
  const domains = input.domain
    ? [input.domain]
    : (input.strategy.modelDomains ?? []);
  if (!domains.length) return input.list(input.strategy);
  const catalogs: ModelCatalogsByDomain = {};
  const capabilities: AuthModelCapabilities = {};
  const models = new Set<string>();
  let unfilteredResult: ProviderValidationResult | undefined;
  let hasCapabilities = false;
  let firstFailure: ProviderValidationResult | undefined;
  if (!input.domain && input.strategy.modelCatalogResolver === 'dashscope') {
    const result = await input.list({ ...input.strategy, queryParams: input.strategy.queryParams });
    if (result.ok) unfilteredResult = result;
    else if (result.error?.code !== 'permission_denied') return result;
  }
  for (const domain of domains) {
    if (!input.strategy.modelDomains?.includes(domain))
      return {
        ok: false,
        error: {
          code: 'provider_not_configured',
          reason: 'provider_model_domain_unsupported',
        },
      };
    const result =
      unfilteredResult ??
      (await input.list({
        ...input.strategy,
        queryParams:
          input.strategy.queryParamsByDomain?.[domain] ??
          input.strategy.queryParams,
      }));
    if (!result.ok) {
      // 无分域过滤时各能力访问同一接口，失败后继续枚举只会重复同一请求。
      if (
        input.domain ||
        !input.strategy.queryParamsByDomain ||
        result.error?.reason === 'cancelled'
      )
        return result;
      firstFailure ??= result;
      continue;
    }
    if (!input.strategy.queryParamsByDomain) unfilteredResult = result;
    if (!input.domain)
      for (const model of result.models ?? []) models.add(model);
    hasCapabilities ||= result.modelCapabilities !== undefined;
    const domainModels =
      result.modelCatalogsByDomain?.[domain] ??
      (input.strategy.modelDomains.length === 1 ? (result.models ?? []) : []);
    catalogs[domain] = domainModels;
    for (const model of domainModels) {
      models.add(model);
      if (result.modelCapabilities?.[model])
        capabilities[model] = result.modelCapabilities[model];
    }
  }
  if (!Object.keys(catalogs).length && firstFailure) return firstFailure;
  return {
    ok: true,
    models: [...models],
    modelCatalogsByDomain: catalogs,
    ...(hasCapabilities ? { modelCapabilities: capabilities } : {}),
  };
};
