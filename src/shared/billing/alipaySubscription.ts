/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：桌面端订阅沙箱验收页与预加载 API 共用的安全数据结构。 */

/** 中文：当前账号在服务器认定的有效订阅与待支付签约摘要。 */
export interface AlipaySubscriptionSnapshot {
  /** 中文：当前生效订阅；账号没有订阅时为 null。 */
  subscription: AlipayActiveSubscription | null;
  /** 中文：服务端尚未确认终态的签约请求；没有未决订单时为 null。 */
  pendingCheckout: AlipayPendingCheckout | null;
  /** 中文：支付宝确认中的套餐升级；旧版服务端未返回时按 null 兼容。 */
  pendingUpgrade: AlipayPendingUpgrade | null;
}

/** 中文：服务端查询到的支付宝订阅升级待确认状态。 */
export interface AlipayPendingUpgrade {
  /** 中文：服务端升级记录 ID。 */
  id: string;
  /** 中文：升级所属的本地订阅记录 ID。 */
  subscriptionId: string;
  /** 中文：升级请求是否已拿到支付宝确认链接。 */
  /** 中文：CONFIRMING 表示入口已到期但支付宝付款终态未确认。 */
  status: 'CREATING' | 'PENDING' | 'CONFIRMING';
  /** 中文：目标平台套餐 ID。 */
  targetPlanId: string;
  /** 中文：支付宝计算的本周期差额，创建过程未完成时为空，单位为分。 */
  amountCents: number | null;
  /** 中文：本周期支付成功后将补发的积分预览，尚未计算时为空。 */
  pointsToGrant: number | null;
  /** 中文：升级后的下周期月费，单位为分。 */
  monthlyAmountCents: number;
  /** 中文：支付宝托管的确认付款链接；尚未创建完成时为空。 */
  checkoutUrl?: string | null;
  /** 中文：仅沙箱可用的完整支付宝工作台导入数据。 */
  sandboxImportSchema?: string | null;
  /** 中文：待升级请求失效时间。 */
  expiresAt: string;
}

/** 中文：当前有效订阅的最小展示信息。 */
export interface AlipayActiveSubscription {
  /** 中文：本地订阅记录 ID，取消时传给服务器。 */
  id: string;
  /** 中文：服务器套餐 ID。 */
  planId: string;
  /** 中文：服务器确认的订阅状态。 */
  status: 'ACTIVE';
  /** 中文：当前权益周期起始时间。 */
  currentPeriodStart: string;
  /** 中文：当前权益周期结束时间。 */
  currentPeriodEnd: string;
  /** 中文：是否已预约周期末取消。 */
  cancelAtPeriodEnd: boolean;
  /** 中文：服务器确认的月费分，缺失时为 null。 */
  monthlyAmountCents: number | null;
}

/** 中文：当前有效的待签约请求摘要。 */
export interface AlipayPendingCheckout {
  /** 中文：本地签约请求记录 ID。 */
  id: string;
  /** 中文：服务器套餐 ID。 */
  planId: string;
  /** 中文：服务器确认的月费分。 */
  amountCents: number;
  /** 中文：服务器确认的首期积分数。 */
  points: number;
  /** 中文：服务端保存的有效签约地址；创建结果尚未确定时为空。 */
  checkoutUrl?: string | null;
  /** 中文：服务端根据支付宝查单生成的安全展示状态。 */
  status: 'PENDING' | 'CONFIRMING';
  /** 中文：仅沙箱账户可见的工作台导入长链；正式环境不返回。 */
  sandboxImportSchema?: string | null;
  /** 中文：签约请求失效时间。 */
  expiresAt: string | null;
}

/** 中文：服务端返回的订阅签约链接与价格快照。 */
export interface AlipaySubscriptionCheckout {
  /** 中文：本地签约请求记录 ID。 */
  checkoutId: string;
  /** 中文：本地订阅记录 ID。 */
  subscriptionId: string;
  /** 中文：支付宝托管的签约页面地址，不写入日志。 */
  checkoutUrl: string;
  /** 中文：仅沙箱返回的工作台导入长链；正式环境为空。 */
  sandboxImportSchema?: string | null;
  /** 中文：服务器套餐 ID。 */
  planId: string;
  /** 中文：服务器确认的月费分。 */
  amountCents: number;
  /** 中文：服务器确认的首期积分数。 */
  points: number;
  /** 中文：签约请求失效时间。 */
  expiresAt: string;
}

/** 中文：服务端创建的订阅升级付款入口和本周期差额预览。 */
export interface AlipaySubscriptionUpgradeCheckout {
  /** 中文：本地升级记录 ID。 */
  upgradeId: string;
  /** 中文：本地订阅记录 ID。 */
  subscriptionId: string;
  /** 中文：目标平台套餐 ID。 */
  targetPlanId: string;
  /** 中文：支付宝计算的本周期差额，单位为分。 */
  amountCents: number;
  /** 中文：本周期付款成功后增加的积分预览。 */
  pointsToGrant: number;
  /** 中文：升级后下周期开始的月费，单位为分。 */
  monthlyAmountCents: number;
  /** 中文：支付宝返回的确认付款地址；不写入日志。 */
  checkoutUrl: string;
  /** 中文：仅沙箱返回的工作台导入长链。 */
  sandboxImportSchema?: string | null;
  /** 中文：升级付款链接和请求过期时间。 */
  expiresAt: string;
}

/** 中文：周期末取消成功后的服务器回执。 */
export interface AlipaySubscriptionCancellation {
  /** 中文：已预约取消的本地订阅记录 ID。 */
  subscriptionId: string;
  /** 中文：服务器确认已预约周期末取消。 */
  cancelAtPeriodEnd: true;
}

/** 中文：从服务端公开套餐目录读取的订阅卡片展示信息。 */
export interface AlipaySubscriptionPlanSummary {
  /** 中文：平台套餐稳定标识，签约时只提交此字段。 */
  planId: string;
  /** 中文：服务端公开的套餐名称。 */
  name: string;
  /** 中文：公开套餐目录给出的价格文案；最终金额以签约 API 为准。 */
  priceLabel: string;
  /** 中文：面向用户的套餐简短说明。 */
  summary: string;
  /** 中文：公开套餐目录给出的权益要点。 */
  features: string[];
  /** 中文：套餐每周期点数；缺失时为空。 */
  points: number | null;
}
