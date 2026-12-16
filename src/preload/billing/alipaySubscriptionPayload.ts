/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：校验订阅服务响应并隐藏服务端原始错误体。 */
import type {
  AlipayActiveSubscription,
  AlipayPendingCheckout,
  AlipayPendingUpgrade,
  AlipaySubscriptionCancellation,
  AlipaySubscriptionCheckout,
  AlipaySubscriptionPlanSummary,
  AlipaySubscriptionSnapshot,
  AlipaySubscriptionUpgradeCheckout,
} from 'shared/billing/alipaySubscription';

/** 中文：订阅接口错误，不携带服务端原始响应体。 */
export class AlipaySubscriptionAPIError extends Error {
  /** 中文：HTTP 状态码，网络错误时为空。 */
  public readonly status: number | null;
  /** 中文：服务端稳定错误码，缺省时使用通用错误标识。 */
  public readonly code: string;

  constructor(
    /** 中文：失败响应的 HTTP 状态码；本地解析失败时为空。 */
    status: number | null,
    /** 中文：稳定错误码，不保存或展示完整服务端响应。 */
    code: string
  ) {
    super(status === null ? code : `HTTP ${status} · ${code}`);
    this.name = 'AlipaySubscriptionAPIError';
    this.status = status;
    this.code = code;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const requiredString = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AlipaySubscriptionAPIError(null, `invalid_${field}`);
  }
  return value;
};

/** 中文：验证并整理服务端公开套餐目录，只取前端展示所需字段。 */
export const parseAlipaySubscriptionPlans = (
  /** 中文：GET /plans 返回的原始数据结构。 */
  value: unknown
): AlipaySubscriptionPlanSummary[] => {
  if (!isRecord(value) || !Array.isArray(value.plans)) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_plan_catalog');
  }
  return value.plans.flatMap(plan => {
    if (!isRecord(plan) || !isRecord(plan.features)) return [];
    const features = plan.features;
    const rawFeatures = features.features;
    const purchaseOptions = Array.isArray(features.purchaseOptions)
      ? features.purchaseOptions
      : [];
    const pointsValue = purchaseOptions.find(isRecord)?.points;
    return [
      {
        planId: requiredString(plan.planId, 'plan_id'),
        name:
          typeof features.displayName === 'string'
            ? features.displayName
            : requiredString(plan.planId, 'plan_id'),
        priceLabel: typeof features.price === 'string' ? features.price : '',
        summary: typeof features.summary === 'string' ? features.summary : '',
        features: Array.isArray(rawFeatures)
          ? rawFeatures.filter(
              (feature): feature is string => typeof feature === 'string'
            )
          : [],
        points:
          typeof pointsValue === 'number' && Number.isSafeInteger(pointsValue)
            ? pointsValue
            : null,
      },
    ];
  });
};

const requiredInteger = (value: unknown, field: string): number => {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new AlipaySubscriptionAPIError(null, `invalid_${field}`);
  }
  return value;
};

const requiredNonNegativeInteger = (value: unknown, field: string): number => {
  const parsed = requiredInteger(value, field);
  if (parsed < 0)
    throw new AlipaySubscriptionAPIError(null, `invalid_${field}`);
  return parsed;
};

const requiredBoolean = (value: unknown, field: string): boolean => {
  if (typeof value !== 'boolean') {
    throw new AlipaySubscriptionAPIError(null, `invalid_${field}`);
  }
  return value;
};

/** 中文：只接受支付宝网页或 App 拉起协议，阻止工作台复制字段混入脚本地址。 */
const parseSandboxImportSchema = (value: unknown): string | null => {
  if (value == null) return null;
  const schema = requiredString(value, 'sandbox_import_schema');
  try {
    const protocol = new URL(schema).protocol;
    if (protocol !== 'https:' && protocol !== 'alipays:') {
      throw new Error('invalid_sandbox_import_schema');
    }
  } catch {
    throw new AlipaySubscriptionAPIError(null, 'invalid_sandbox_import_schema');
  }
  return schema;
};

const parseActiveSubscription = (
  value: unknown
): AlipayActiveSubscription | null => {
  if (value === null) return null;
  if (!isRecord(value) || value.status !== 'ACTIVE') {
    throw new AlipaySubscriptionAPIError(null, 'invalid_subscription');
  }
  const monthlyAmountCents = value.monthlyAmountCents;
  return {
    id: requiredString(value.id, 'subscription_id'),
    planId: requiredString(value.planId, 'subscription_plan'),
    status: 'ACTIVE',
    currentPeriodStart: requiredString(
      value.currentPeriodStart,
      'period_start'
    ),
    currentPeriodEnd: requiredString(value.currentPeriodEnd, 'period_end'),
    cancelAtPeriodEnd: requiredBoolean(value.cancelAtPeriodEnd, 'cancel_state'),
    monthlyAmountCents:
      monthlyAmountCents === null
        ? null
        : requiredInteger(monthlyAmountCents, 'monthly_amount'),
  };
};

const parsePendingCheckout = (value: unknown): AlipayPendingCheckout | null => {
  if (value === null) return null;
  if (!isRecord(value)) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_pending_checkout');
  }
  const checkoutUrl =
    value.checkoutUrl == null
      ? null
      : requiredString(value.checkoutUrl, 'checkout_url');
  /** 中文：旧服务端未返回状态时按其旧语义兼容；未知值按确认中安全降级。 */
  const status =
    value.status === 'PENDING'
      ? 'PENDING'
      : value.status == null
        ? 'PENDING'
        : 'CONFIRMING';
  if (checkoutUrl) {
    try {
      if (new URL(checkoutUrl).protocol !== 'https:')
        throw new Error('insecure_checkout_url');
    } catch {
      throw new AlipaySubscriptionAPIError(null, 'invalid_checkout_url');
    }
  }
  return {
    id: requiredString(value.id, 'checkout_id'),
    planId: requiredString(value.planId, 'checkout_plan'),
    amountCents: requiredInteger(value.amountCents, 'checkout_amount'),
    points: requiredInteger(value.points, 'checkout_points'),
    checkoutUrl: status === 'PENDING' ? checkoutUrl : null,
    status,
    sandboxImportSchema:
      status === 'PENDING'
        ? parseSandboxImportSchema(value.sandboxImportSchema)
        : null,
    expiresAt:
      value.expiresAt == null
        ? null
        : requiredString(value.expiresAt, 'checkout_expiry'),
  };
};

const parseCheckout = (value: unknown): AlipaySubscriptionCheckout => {
  if (!isRecord(value)) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_checkout');
  }
  const checkoutUrl = requiredString(value.checkoutUrl, 'checkout_url');
  try {
    if (new URL(checkoutUrl).protocol !== 'https:') {
      throw new Error('insecure_checkout_url');
    }
  } catch {
    throw new AlipaySubscriptionAPIError(null, 'invalid_checkout_url');
  }
  return {
    checkoutId: requiredString(value.checkoutId, 'checkout_id'),
    subscriptionId: requiredString(value.subscriptionId, 'subscription_id'),
    checkoutUrl,
    sandboxImportSchema: parseSandboxImportSchema(value.sandboxImportSchema),
    planId: requiredString(value.planId, 'checkout_plan'),
    amountCents: requiredInteger(value.amountCents, 'checkout_amount'),
    points: requiredInteger(value.points, 'checkout_points'),
    expiresAt: requiredString(value.expiresAt, 'checkout_expiry'),
  };
};

/** 中文：只接受 HTTPS 支付链接，并校验服务端计算的升级金额和补点预览。 */
const parseUpgradeCheckout = (
  value: unknown
): AlipaySubscriptionUpgradeCheckout => {
  if (!isRecord(value)) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_upgrade');
  }
  const checkoutUrl = requiredString(value.checkoutUrl, 'checkout_url');
  try {
    if (new URL(checkoutUrl).protocol !== 'https:') {
      throw new Error('insecure_checkout_url');
    }
  } catch {
    throw new AlipaySubscriptionAPIError(null, 'invalid_checkout_url');
  }
  return {
    upgradeId: requiredString(value.upgradeId, 'upgrade_id'),
    subscriptionId: requiredString(value.subscriptionId, 'subscription_id'),
    targetPlanId: requiredString(value.targetPlanId, 'target_plan'),
    amountCents: requiredNonNegativeInteger(
      value.amountCents,
      'upgrade_amount'
    ),
    pointsToGrant: requiredNonNegativeInteger(
      value.pointsToGrant,
      'upgrade_points'
    ),
    monthlyAmountCents: requiredNonNegativeInteger(
      value.monthlyAmountCents,
      'monthly_amount'
    ),
    checkoutUrl,
    sandboxImportSchema: parseSandboxImportSchema(value.sandboxImportSchema),
    expiresAt: requiredString(value.expiresAt, 'upgrade_expiry'),
  };
};

const parsePendingUpgrade = (value: unknown): AlipayPendingUpgrade | null => {
  if (value == null) return null;
  if (
    !isRecord(value) ||
    (value.status !== 'CREATING' &&
      value.status !== 'PENDING' &&
      value.status !== 'CONFIRMING')
  ) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_pending_upgrade');
  }
  const amountCents = value.amountCents;
  const pointsToGrant = value.pointsToGrant;
  const checkoutUrl =
    value.checkoutUrl == null
      ? null
      : requiredString(value.checkoutUrl, 'upgrade_checkout_url');
  if (checkoutUrl) {
    try {
      if (new URL(checkoutUrl).protocol !== 'https:') {
        throw new Error('insecure_checkout_url');
      }
    } catch {
      throw new AlipaySubscriptionAPIError(null, 'invalid_checkout_url');
    }
  }
  return {
    id: requiredString(value.id, 'upgrade_id'),
    subscriptionId: requiredString(value.subscriptionId, 'subscription_id'),
    status: value.status,
    targetPlanId: requiredString(value.targetPlanId, 'target_plan'),
    amountCents:
      amountCents == null
        ? null
        : requiredNonNegativeInteger(amountCents, 'upgrade_amount'),
    pointsToGrant:
      pointsToGrant == null
        ? null
        : requiredNonNegativeInteger(pointsToGrant, 'upgrade_points'),
    monthlyAmountCents: requiredNonNegativeInteger(
      value.monthlyAmountCents,
      'monthly_amount'
    ),
    checkoutUrl,
    sandboxImportSchema: parseSandboxImportSchema(value.sandboxImportSchema),
    expiresAt: requiredString(value.expiresAt, 'upgrade_expiry'),
  };
};

const parseCancellation = (value: unknown): AlipaySubscriptionCancellation => {
  if (!isRecord(value) || value.cancelAtPeriodEnd !== true) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_cancel_receipt');
  }
  return {
    subscriptionId: requiredString(value.subscriptionId, 'subscription_id'),
    cancelAtPeriodEnd: true,
  };
};

/** 中文：读取 JSON 响应；错误响应的原始内容不会被抛到 UI 或日志。 */
export const parseAlipaySubscriptionResponse = async (
  /** 中文：订阅 API 返回的 HTTP 响应。 */
  response: Response
): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

/** 中文：提取 API 成功响应中的 data 字段。 */
export const unwrapAlipaySubscriptionData = (payload: unknown): unknown => {
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_response');
  }
  return payload.data;
};

/** 中文：解析当前账号订阅与待签约摘要。 */
export const parseAlipaySubscriptionSnapshot = (
  /** 中文：服务器返回的 data 对象。 */
  value: unknown
): AlipaySubscriptionSnapshot => {
  if (!isRecord(value)) {
    throw new AlipaySubscriptionAPIError(null, 'invalid_response');
  }
  return {
    subscription: parseActiveSubscription(value.subscription),
    pendingCheckout: parsePendingCheckout(value.pendingCheckout),
    pendingUpgrade: parsePendingUpgrade(value.pendingUpgrade),
  };
};

/** 中文：解析服务器确认的订阅签约信息。 */
export const parseAlipaySubscriptionCheckout = (
  /** 中文：服务器返回的 data 对象。 */
  value: unknown
): AlipaySubscriptionCheckout => parseCheckout(value);

/** 中文：解析服务端计算的订阅升级金额、补点预览和付款入口。 */
export const parseAlipaySubscriptionUpgrade = (
  /** 中文：服务器返回的订阅升级创建结果。 */
  value: unknown
): AlipaySubscriptionUpgradeCheckout => parseUpgradeCheckout(value);

/** 中文：解析服务器确认的周期末取消回执。 */
export const parseAlipaySubscriptionCancellation = (
  /** 中文：服务器返回的 data 对象。 */
  value: unknown
): AlipaySubscriptionCancellation => parseCancellation(value);

/** 中文：从错误响应提取稳定错误码，不读取原始错误详情。 */
export const getAlipaySubscriptionErrorCode = (
  /** 中文：可能含服务端 error 对象的响应载荷。 */
  payload: unknown
): string => {
  if (!isRecord(payload) || !isRecord(payload.error)) return 'request_failed';
  const code = payload.error.code;
  return typeof code === 'string' ? code : 'request_failed';
};
