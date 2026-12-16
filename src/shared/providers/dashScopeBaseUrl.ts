/**
 * 中文：把历史 DashScope OpenAI 兼容 Base URL 转为 Native API Base URL，保留用户配置的域名。
 * @param baseUrl 中文：Manifest、设置页或旧版设置中保存的 DashScope 基础地址。
 */
export const normalizeDashScopeNativeBaseUrl = (baseUrl: string): string =>
  baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/compatible-mode\/v1$/i, '/api/v1');
