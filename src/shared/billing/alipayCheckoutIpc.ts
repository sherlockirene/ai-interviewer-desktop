/** 中文：桌面端单次支付宝付款表单只通过主进程隔离窗口展示。 */
export const ALIPAY_CHECKOUT_IPC_CHANNELS = {
  /** 中文：请求主进程创建并打开支付宝签名付款表单。 */
  openPaymentForm: 'billing:alipay-open-payment-form',
  /** 中文：服务端确认付款后，请求主进程关闭当前支付宝收银台。 */
  closePaymentWindow: 'billing:alipay-close-payment-window',
} as const;
