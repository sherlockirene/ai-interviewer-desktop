/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：为正式账户设置页提供服务端订阅目录、签约、查询与取消接口。 */
import type { ControlPlaneRequestExecutor } from '../controlPlane/client/controlPlaneTypes';
import {
  AlipaySubscriptionAPIError,
  getAlipaySubscriptionErrorCode,
  parseAlipaySubscriptionCancellation,
  parseAlipaySubscriptionCheckout,
  parseAlipaySubscriptionPlans,
  parseAlipaySubscriptionResponse,
  parseAlipaySubscriptionSnapshot,
  parseAlipaySubscriptionUpgrade,
  unwrapAlipaySubscriptionData,
} from './alipaySubscriptionPayload';

const REQUEST_TIMEOUT_MS = 15_000;

/** 中文：正式订阅 API 所需的服务地址、认证控制面和可替换网络端口。 */
export interface CreateAlipaySubscriptionAPIOptions {
  /** 中文：当前认证 API 地址，允许开发、测试和生产服务端地址。 */
  baseUrl: string;
  /** 中文：复用 preload 的认证头、设备 ID 与一次安全 token 刷新。 */
  controlPlane: ControlPlaneRequestExecutor;
  /** 中文：可替换 fetch，测试时注入稳定响应。 */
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

/** 中文：创建使用同一认证控制面的正式订阅 API。 */
export const createAlipaySubscriptionAPI = (
  /** 中文：服务端地址、共享认证控制面和可选网络端口。 */
  options: CreateAlipaySubscriptionAPIOptions
) => {
  const fetcher = options.fetcher ?? fetch;

  const executeFetch = async (
    /** 中文：相对 API 基址的路由。 */
    path: string,
    /** 中文：订阅接口使用的 HTTP 方法。 */
    method: 'GET' | 'POST',
    /** 中文：创建签约时唯一允许发送的业务参数。 */
    body?: unknown,
    /** 中文：认证控制面重试时附加的授权头。 */
    headers?: HeadersInit
  ): Promise<ApiResponse> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetcher(
        new URL(path, options.baseUrl).toString(),
        {
          method,
          headers: {
            ...(headers ?? {}),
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
  };

  const request = async (
    /** 中文：相对 API 基址的订阅路由。 */
    path: string,
    /** 中文：订阅接口使用的 HTTP 方法。 */
    method: 'GET' | 'POST',
    /** 中文：创建签约时唯一允许发送的业务参数。 */
    body?: unknown
  ): Promise<unknown> => {
    const result = await options.controlPlane.request<ApiResponse>({
      operationName: `alipay.subscription.${method.toLowerCase()}`,
      execute: attempt => executeFetch(path, method, body, attempt.headers),
      shouldRefreshResult: response =>
        response.status === 401 || response.status === 419,
    });
    if (!result.ok) {
      throw new AlipaySubscriptionAPIError(
        result.status,
        getAlipaySubscriptionErrorCode(result.payload)
      );
    }
    return result.payload;
  };

  return {
    /** 中文：读取服务端公开套餐信息，不依赖登录态，也不读取内部成本字段。 */
    listPlans: async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetcher(
          new URL('/plans', options.baseUrl).toString(),
          { method: 'GET', signal: controller.signal }
        );
        const payload = await parseAlipaySubscriptionResponse(response);
        if (!response.ok) {
          throw new AlipaySubscriptionAPIError(
            response.status,
            getAlipaySubscriptionErrorCode(payload)
          );
        }
        return parseAlipaySubscriptionPlans(payload);
      } finally {
        clearTimeout(timer);
      }
    },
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
    /** 中文：只发送套餐 ID，由服务器确定实际价格和周期点数。 */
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
    /** 中文：为当前订阅创建服务端定价的升档请求，不由客户端传入金额或积分。 */
    createUpgrade: async (input: {
      /** 中文：当前账号拥有的本地订阅记录 ID。 */
      subscriptionId: string;
      /** 中文：要升级到的平台套餐 ID。 */
      planId: string;
    }) =>
      parseAlipaySubscriptionUpgrade(
        unwrapAlipaySubscriptionData(
          await request(
            `/alipay/subscriptions/${encodeURIComponent(input.subscriptionId)}/upgrade`,
            'POST',
            { planId: input.planId }
          )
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
