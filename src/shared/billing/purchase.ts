/** 中文：Electron 单次套餐购买与升档使用的服务端权威数据结构。 */

/** 中文：公开套餐目录中可供桌面端展示的字段，不包含价格计算逻辑。 */
export interface PurchasePlanSummary {
  /** 中文：服务端稳定套餐标识，提交购买意图时只传此 ID。 */
  planId: string;
  /** 中文：服务端配置的套餐名称。 */
  name: string;
  /** 中文：服务端配置的公开价格文案，最终应付额仍以订单为准。 */
  priceLabel: string;
  /** 中文：服务端配置的简短套餐说明。 */
  summary: string;
  /** 中文：服务端配置的公开权益列表。 */
  features: string[];
  /** 中文：套餐意图包含的积分数；展示用途，不由客户端用于计价。 */
  points: number | null;
}

/** 中文：后端 PurchaseIntent 当前支持的终态与处理中状态。 */
export type PurchaseIntentStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELED'
  | 'EXPIRED';

/** 中文：服务端创建购买或升档意图后的最小回执。 */
export interface PurchaseIntentCreated {
  /** 中文：服务端生成的订单号，付款表单与状态查询均使用此值。 */
  orderNo: string;
  /** 中文：服务端生成的意图 ID，用于本地追踪但不参与付款。 */
  purchaseIntentId: string;
  /** 中文：服务端当前确认的订单状态。 */
  status: PurchaseIntentStatus;
  /** 中文：订单创建时间。 */
  createdAt: string;
  /** 中文：服务端计算的应付金额，单位为分；未知时为空。 */
  amountCents: number | null;
}

/** 中文：服务端返回的当前账号最近一笔购买意图。 */
export interface PurchaseIntentSnapshot {
  /** 中文：订单意图 ID。 */
  id: string;
  /** 中文：服务端生成的订单号。 */
  orderNo: string;
  /** 中文：支付宝通知或查单确认后的订单状态。 */
  status: PurchaseIntentStatus;
  /** 中文：订单成功后对应的积分数。 */
  points: number;
  /** 中文：购买意图创建时间。 */
  createdAt: string;
  /** 中文：服务端按订单有效期推导的截止时间；无待支付订单时为空。 */
  expiresAt: string | null;
  /** 中文：服务端确认付款时间。 */
  approvedAt: string | null;
  /** 中文：服务端将订单标记过期的时间。 */
  expiredAt: string | null;
  /** 中文：实际付款渠道；旧记录可能缺失。 */
  paymentMethod: string | null;
  /** 中文：服务端订单快照金额，单位为分。 */
  amountCents: number | null;
  /** 中文：升档来源套餐 ID；普通新购时为空。 */
  upgradeFromPlanId: string | null;
}
