/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：仅本机开发验收页使用的支付宝订阅安全 API。 */
import type { ControlPlaneRequestExecutor } from '../controlPlane/client/controlPlaneTypes';
import { isLoopbackApiBaseUrl } from './alipaySubscriptionTestAvailability';
import {
  AlipaySubscriptionTestAPIError,
  getAlipaySubscriptionErrorCode,
  parseAlipaySubscriptionCancellation,
  parseAlipaySubscriptionCheckout,
  parseAlipaySubscriptionResponse,
  parseAlipaySubscriptionSnapshot,
  unwrapAlipaySubscriptionData,
} from './alipaySubscriptionTestPayload';

export {
  isLoopbackApiBaseUrl,
  isAlipaySubscriptionTestEnabled,
} from './alipaySubscriptionTestAvailability';
export { AlipaySubscriptionTestAPIError } from './alipaySubscriptionTestPayload';

const REQUEST_TIMEOUT_MS = 15_000;

/** 中文：创建沙箱订阅 API 所需的本机地址、认证控制面与网络端口。 */
export interface CreateAlipaySubscriptionTestAPIOptions {
  /** 中文：当前认证 API 地址；该测试 API 只允许回环地址。 */
  baseUrl: string;
  /** 中文：复用 preload 的认证头、设备 ID 和一次安全 token 刷新。 */
  controlPlane: ControlPlaneRequestExecutor;
  /** 中文：可替换网络端口，测试时注入稳定响应。 */
  fetcher?: typeof fetch;
}

type ApiResponse = {
  /** 中文：HTTP 状态码，用于认证刷新及错误提示。 */
  status: number;
  /** 中文：请求是否成功。 */
  ok: boolean;
  /** 中文：经过 JSON 解析的服务端载荷。 */
  payload: unknown;
};

/** 中文：创建仅用于开发验收页的签约、查询与周期末取消请求。 */
export const createAlipaySubscriptionTestAPI = (
  /** 中文：回环后端地址、共享认证控制面及可选网络端口。 */
  options: CreateAlipaySubscriptionTestAPIOptions
) => {
  if (!isLoopbackApiBaseUrl(options.baseUrl)) {
    throw new AlipaySubscriptionTestAPIError(null, 'local_api_required');
  }
  const fetcher = options.fetcher ?? fetch;

  const request = async (
    /** 中文：相对 API 基址的订阅路由。 */
    path: string,
    /** 中文：订阅 API 使用的 HTTP 方法。 */
    method: 'GET' | 'POST',
    /** 中文：创建签约时唯一允许发送的业务参数。 */
    body?: unknown
  ): Promise<unknown> => {
    const result = await options.controlPlane.request<ApiResponse>({
      operationName: `alipay.subscription.${method.toLowerCase()}`,
      execute: async attempt => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        try {
          const response = await fetcher(
            new URL(path, options.baseUrl).toString(),
            {
              method,
              headers: {
                ...attempt.headers,
                ...(body === undefined
                  ? {}
                  : { 'Content-Type': 'application/json' }),
              },
              ...(body === undefined ? {} : { body: JSON.stringify(body) }),
              signal: controller.signal,
            }
          );
          return {
            status: response.status,
            ok: response.ok,
            payload: await parseAlipaySubscriptionResponse(response),
          };
        } finally {
          clearTimeout(timer);
        }
      },
      shouldRefreshResult: response =>
        response.status === 401 || response.status === 419,
    });
    if (!result.ok) {
      throw new AlipaySubscriptionTestAPIError(
        result.status,
        getAlipaySubscriptionErrorCode(result.payload)
      );
    }
    return result.payload;
  };

  return {
    /** 中文：读取当前账号有效订阅与服务端核实的未决签约状态。 */
    getMine: async (
      /** 中文：true 时跳过服务端查单节流，立即向支付宝查询一次。 */
      forceProviderRefresh = false
    ) =>
      parseAlipaySubscriptionSnapshot(
        unwrapAlipaySubscriptionData(
          await request(
            forceProviderRefresh
              ? '/alipay/subscriptions/me?forceProviderRefresh=true'
              : '/alipay/subscriptions/me',
            'GET'
          )
        )
      ),
    /** 中文：只发送套餐 ID，由服务器确定价格、积分和支付宝资源。 */
    createCheckout: async (input: {
      /** 中文：服务器已配置的套餐 ID。 */
      planId: string;
    }) =>
      parseAlipaySubscriptionCheckout(
        unwrapAlipaySubscriptionData(
          await request('/alipay/subscriptions', 'POST', {
            planId: input.planId,
          })
        )
      ),
    /** 中文：预约指定订阅在本周期结束时停止自动续费。 */
    cancelAtPeriodEnd: async (
      /** 中文：当前账号拥有的本地订阅记录 ID。 */
      subscriptionId: string
    ) =>
      parseAlipaySubscriptionCancellation(
        unwrapAlipaySubscriptionData(
          await request(
            `/alipay/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
            'POST'
          )
        )
      ),
  };
};
