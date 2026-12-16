import type { AiProviderRuntimeConfigMap } from 'shared/ai/types';

/** 中文：设置边界传给 STT Adapter 的不透明 Provider 运行配置。 */
export type SttProviderRuntimeConfigByProvider = Partial<
  Record<string, Readonly<Record<string, unknown>>>
>;

/**
 * 中文：把已恢复的 Provider 运行配置交给 Route Factory。
 *
 * Provider-specific credential assembly 留在验证/恢复边界；本函数只整理
 * 不含敏感凭据的通用运行参数，路由解析不判断具体厂商或拼接厂商凭据。
 *
 * @param input 中文：设置中保存的非敏感 Provider 运行配置。
 */
export const buildSttProviderRuntimeConfigByProvider = (input: {
  /** 中文：设置中保存的非敏感 Provider 运行配置。 */
  providerConfigs: AiProviderRuntimeConfigMap;
}): SttProviderRuntimeConfigByProvider => {
  const configByProvider: Record<
    string,
    Readonly<Record<string, unknown>>
  > = {};
  for (const [providerId, config] of Object.entries(input.providerConfigs)) {
    if (!config) {
      continue;
    }
    const {
      model: _model,
      modelCapabilities: _modelCapabilities,
      ...opaqueConfig
    } = config;
    if (Object.keys(opaqueConfig).length > 0) {
      configByProvider[providerId] = Object.freeze({ ...opaqueConfig });
    }
  }

  return configByProvider;
};
