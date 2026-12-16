/** 中文：支付宝订阅开发/沙箱验收页文案；资质取得前暂不投入正式业务。 */
export const ALIPAY_SUBSCRIPTION_SMOKE_TEXT = {
  title: '支付宝订阅沙箱验收',
  description:
    '仅连接本机开发后端。创建签约会打开支付宝沙箱；真实支付与官网购买页不受影响。',
  localOnly:
    '验收 API 未开放：请使用 pnpm dev:ui，并将 API_BASE_URL 指向本机。',
  checking: '正在检查登录状态…',
  email: '邮箱',
  password: '密码',
  login: '登录本地账号',
  loggedIn: '已登录本地测试账号',
  logout: '退出当前测试账号',
  refresh: '刷新订阅状态',
  noSubscription: '当前账号没有有效订阅',
  currentSubscription: '当前订阅',
  plan: '沙箱套餐',
  createCheckout: '创建签约单',
  checkoutCreated: '签约单已创建',
  openCheckout: '打开支付宝沙箱签约页',
  pendingCheckout: '待完成的签约',
  waitingProvider: '正在等待支付宝确认',
  pendingExpiryUnknown: '有效期未知',
  cancel: '预约周期末取消',
  cancelExplanation: '当前周期内仍可使用；周期结束后停止续费。',
  confirmCancel: '确认预约取消',
  keepSubscription: '返回',
  cancelScheduled: '本周期结束后取消',
  working: '正在处理…',
  error: '请求失败',
} as const;

/** 中文：可由开发验收页创建的服务端套餐 ID，不在客户端传价格。 */
export const ALIPAY_SUBSCRIPTION_PLAN_OPTIONS = [
  { id: 'free', label: '基础档' },
  { id: 'pro', label: '专业档' },
  { id: 'max', label: '旗舰档' },
] as const;

/** 中文：把分转换为面向验收者展示的月费。 */
export const formatAlipaySubscriptionAmount = (
  /** 中文：服务器返回的月费分值；未知时为 null。 */
  amountCents: number | null
): string =>
  amountCents === null ? '金额未知' : `¥${(amountCents / 100).toFixed(2)} / 月`;

/** 中文：把服务器时间转换为本地化日期，非法时间保留原值便于排查。 */
export const formatAlipaySubscriptionDate = (
  /** 中文：服务器返回的日期字符串。 */
  value: string
): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('zh-CN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
};

/** 中文：将 API 异常转成不泄露响应体的界面提示。 */
export const getAlipaySubscriptionSmokeErrorMessage = (
  /** 中文：preload 返回的异常对象。 */
  error: unknown
): string => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return ALIPAY_SUBSCRIPTION_SMOKE_TEXT.error;
};
