/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：限制订阅验收 API 仅在本机开发模式开放。 */

/** 中文：验证订阅验收接口使用 loopback API 地址。 */
export const isLoopbackApiBaseUrl = (
  /** 中文：应用当前配置的后端 API 基址。 */
  value: string
): boolean => {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === '/' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    );
  } catch {
    return false;
  }
};

/** 中文：订阅沙箱 API 仅在开发构建、显式验收模式和本地后端同时满足时开放。 */
export const isAlipaySubscriptionTestEnabled = (input: {
  /** 中文：是否为 Electron 开发构建。 */
  isDevelopment: boolean;
  /** 中文：是否由 DEV_ONLY_TEST 显式启用人工验收页。 */
  devOnlyTestEnabled: boolean;
  /** 中文：当前认证 API 地址，必须是回环主机。 */
  apiBaseUrl: string;
}): boolean =>
  input.isDevelopment &&
  input.devOnlyTestEnabled &&
  isLoopbackApiBaseUrl(input.apiBaseUrl);
