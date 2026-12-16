/** 中文：通过认证控制面访问单次支付宝套餐购买接口。 */
import type {
  PurchaseIntentCreated,
  PurchaseIntentSnapshot,
  PurchaseIntentStatus,
  PurchasePlanSummary,
} from 'shared/billing/purchase';

import type { ControlPlaneRequestExecutor } from '../controlPlane/client/controlPlaneTypes';

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_PAYMENT_FORM_LENGTH = 512 * 1024;

/** 中文：购买接口的可读错误，不携带原始响应或支付表单内容。 */
export class AlipayPurchaseAPIError extends Error {
  /** 中文：HTTP 状态码；网络错误时为空。 */
  readonly status: number | null;
  /** 中文：服务端稳定错误码或本地解析错误码。 */
  readonly code: string;

  constructor(status: number | null, code: string) {
    super(code);
    this.name = 'AlipayPurchaseAPIError';
    this.status = status;
    this.code = code;
  }
}

type ApiResponse = {
  /** 中文：HTTP 响应状态码。 */
  status: number;
  /** 中文：HTTP 是否处于成功状态。 */
  ok: boolean;
  /** 中文：解析后的服务端响应体。 */
  payload: unknown;
};

/** 中文：单次付款 API 的网络、认证和主进程支付窗口依赖。 */
export interface CreateAlipayPurchaseAPIOptions {
  /** 中文：认证 API 基址，复用现有 API_BASE_URL。 */
  baseUrl: string;
  /** 中文：复用认证头、设备标识及一次 access token 刷新。 */
  controlPlane: ControlPlaneRequestExecutor;
  /** 中文：可替换 fetch，测试时注入确定性响应。 */
  fetcher?: typeof fetch;
  /** 中文：把服务端签名表单交给主进程的隔离窗口显示。 */
  openPaymentForm: (formHtml: string) => Promise<void>;
  /** 中文：服务端确认付款后，关闭仍打开的隔离收银台窗口。 */
  closePaymentWindow: () => Promise<void>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const unwrapData = (value: unknown): unknown =>
  isRecord(value) && 'data' in value ? value.data : value;

const readErrorCode = (value: unknown): string => {
  const unwrapped = unwrapData(value);
  if (!isRecord(unwrapped)) return 'request_failed';
  const error = unwrapped.error;
  if (!isRecord(error)) return 'request_failed';
  return typeof error.code === 'string' ? error.code : 'request_failed';
};

const parseJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    if (!response.ok) return null;
    throw new AlipayPurchaseAPIError(response.status, 'invalid_response');
  }
};

const requiredString = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || value.length === 0) {
    throw new AlipayPurchaseAPIError(null, `invalid_${field}`);
  }
  return value;
};

const nullableString = (value: unknown, field: string): string | null => {
  if (value === null || value === undefined) return null;
  return requiredString(value, field);
};

const nullableNonNegativeInteger = (
  value: unknown,
  field: string
): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new AlipayPurchaseAPIError(null, `invalid_${field}`);
  }
  return value;
};

const requiredNonNegativeInteger = (value: unknown, field: string): number => {
  const parsed = nullableNonNegativeInteger(value, field);
  if (parsed === null) {
    throw new AlipayPurchaseAPIError(null, `invalid_${field}`);
  }
  return parsed;
};

const parseStatus = (value: unknown): PurchaseIntentStatus => {
  if (
    value === 'PENDING' ||
    value === 'APPROVED' ||
    value === 'REJECTED' ||
    value === 'CANCELED' ||
    value === 'EXPIRED'
  ) {
    return value;
  }
  throw new AlipayPurchaseAPIError(null, 'invalid_purchase_status');
};

const parsePlanList = (value: unknown): PurchasePlanSummary[] => {
  if (!isRecord(value) || !Array.isArray(value.plans)) {
    throw new AlipayPurchaseAPIError(null, 'invalid_plan_catalog');
  }
  return value.plans.flatMap(plan => {
    if (!isRecord(plan) || !isRecord(plan.features)) return [];
    const features = plan.features;
    const purchaseOptions = Array.isArray(features.purchaseOptions)
      ? features.purchaseOptions
      : [];
    const pointsValue = purchaseOptions.find(isRecord)?.points;
    const planId = requiredString(plan.planId, 'plan_id');
    return [
      {
        planId,
        name:
          typeof features.displayName === 'string'
            ? features.displayName
            : planId,
        priceLabel: typeof features.price === 'string' ? features.price : '',
        summary: typeof features.summary === 'string' ? features.summary : '',
        features: Array.isArray(features.features)
          ? features.features.filter(
              (feature): feature is string => typeof feature === 'string'
            )
          : [],
        points:
          typeof pointsValue === 'number' &&
          Number.isSafeInteger(pointsValue) &&
          pointsValue > 0
            ? pointsValue
            : null,
      },
    ];
  });
};

const parseCreatedIntent = (value: unknown): PurchaseIntentCreated => {
  const data = unwrapData(value);
  if (!isRecord(data)) {
    throw new AlipayPurchaseAPIError(null, 'invalid_purchase_intent');
  }
  return {
    orderNo: requiredString(data.orderNo, 'order_no'),
    purchaseIntentId: requiredString(data.purchaseIntentId, 'intent_id'),
    status: parseStatus(data.status),
    createdAt: requiredString(data.createdAt, 'created_at'),
    amountCents: nullableNonNegativeInteger(data.amountCents, 'amount'),
  };
};

const parsePurchaseSnapshot = (
  value: unknown
): PurchaseIntentSnapshot | null => {
  const data = unwrapData(value);
  if (data === null) return null;
  if (!isRecord(data)) {
    throw new AlipayPurchaseAPIError(null, 'invalid_purchase_intent');
  }
  return {
    id: requiredString(data.id, 'intent_id'),
    orderNo: requiredString(data.orderNo, 'order_no'),
    status: parseStatus(data.status),
    points: requiredNonNegativeInteger(data.points, 'points'),
    createdAt: requiredString(data.createdAt, 'created_at'),
    expiresAt: nullableString(data.expiresAt, 'expires_at'),
    approvedAt: nullableString(data.approvedAt, 'approved_at'),
    expiredAt: nullableString(data.expiredAt, 'expired_at'),
    paymentMethod: nullableString(data.paymentMethod, 'payment_method'),
    amountCents: nullableNonNegativeInteger(data.amountCents, 'amount'),
    upgradeFromPlanId: nullableString(
      data.upgradeFromPlanId,
      'upgrade_from_plan'
    ),
  };
};

/** 中文：创建复用服务端一次性购买、升档、查单和价格快照的 API。 */
export const createAlipayPurchaseAPI = (
  /** 中文：服务端地址、认证客户端、网络实现和隔离支付窗口入口。 */
  options: CreateAlipayPurchaseAPIOptions
) => {
  const fetcher = options.fetcher ?? fetch;

  const executeFetch = async (
    /** 中文：相对 API 基址的路由路径。 */
    path: string,
    /** 中文：当前购买接口使用的 GET 或 POST 方法。 */
    method: 'GET' | 'POST',
    /** 中文：POST 请求体；购买创建只发送套餐 ID 和固定渠道类型。 */
    body?: unknown,
    /** 中文：认证控制面提供的授权头。 */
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
        payload: await parseJson(response),
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const request = async (
    /** 中文：受认证保护的相对服务端路由。 */
    path: string,
    /** 中文：受认证保护的 GET 或 POST 请求方法。 */
    method: 'GET' | 'POST',
    /** 中文：可选业务请求体。 */
    body?: unknown
  ): Promise<unknown> => {
    const result = await options.controlPlane.request<ApiResponse>({
      operationName: `billing.purchase.${method.toLowerCase()}`,
      execute: attempt => executeFetch(path, method, body, attempt.headers),
      shouldRefreshResult: response =>
        response.status === 401 || response.status === 419,
    });
    if (!result.ok) {
      throw new AlipayPurchaseAPIError(
        result.status,
        readErrorCode(result.payload)
      );
    }
    return result.payload;
  };

  return {
    /** 中文：读取服务端公开套餐信息，不读取内部成本或本地价格配置。 */
    listPlans: async (): Promise<PurchasePlanSummary[]> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetcher(
          new URL('/plans', options.baseUrl).toString(),
          { method: 'GET', signal: controller.signal }
        );
        const payload = await parseJson(response);
        if (!response.ok) {
          throw new AlipayPurchaseAPIError(
            response.status,
            readErrorCode(payload)
          );
        }
        return parsePlanList(payload);
      } finally {
        clearTimeout(timer);
      }
    },
    /** 中文：只把目标套餐 ID 交给服务端，由服务端识别新购或升档并计价。 */
    createIntent: async (input: {
      /** 中文：用户选择的目标套餐 ID，不包含金额或积分。 */
      planId: string;
    }): Promise<PurchaseIntentCreated> =>
      parseCreatedIntent(
        await request('/purchase/intents/me', 'POST', { planId: input.planId })
      ),
    /** 中文：读取服务端最近订单，触发服务端现有的过期与支付宝查单逻辑。 */
    getCurrentIntent: async (): Promise<PurchaseIntentSnapshot | null> =>
      parsePurchaseSnapshot(await request('/purchase/intents/me', 'GET')),
    /** 中文：请求订单付款表单并由主进程的隔离窗口提交给支付宝。 */
    openPaymentFormForOrder: async (
      /** 中文：服务端已创建且仍待支付的订单号。 */
      orderNo: string
    ): Promise<void> => {
      const payload = unwrapData(
        await request('/alipay/payment-url', 'POST', { orderNo })
      );
      if (
        !isRecord(payload) ||
        typeof payload.formHtml !== 'string' ||
        payload.formHtml.length > MAX_PAYMENT_FORM_LENGTH ||
        !/<form\b/i.test(payload.formHtml)
      ) {
        throw new AlipayPurchaseAPIError(null, 'invalid_payment_form');
      }
      await options.openPaymentForm(payload.formHtml);
    },
    /** 中文：仅允许应用页面通过 preload 通知主进程关闭收银台。 */
    closePaymentWindow: async (): Promise<void> => {
      await options.closePaymentWindow();
    },
  };
};
