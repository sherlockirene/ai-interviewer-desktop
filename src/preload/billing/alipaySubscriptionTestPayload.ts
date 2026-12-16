/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
/** 中文：保留开发验收页兼容路径，实际响应校验共用正式订阅解析器。 */
export {
  AlipaySubscriptionAPIError as AlipaySubscriptionTestAPIError,
  getAlipaySubscriptionErrorCode,
  parseAlipaySubscriptionCancellation,
  parseAlipaySubscriptionCheckout,
  parseAlipaySubscriptionResponse,
  parseAlipaySubscriptionSnapshot,
  unwrapAlipaySubscriptionData,
} from './alipaySubscriptionPayload';
