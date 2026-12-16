/** 中文：桌面账户页单次付款购买入口的中英文文案。 */
import { createI18nTextProxy } from 'i18n/proxyText';

const PLAN_PURCHASE_SETTINGS_TEXT_FALLBACK = {
  heading: 'Plans & credits',
  description: 'Choose the plan that fits your current needs.',
  oneTimePayment: 'One-time Alipay payment',
  oneTimeNotice: 'One-time payment. It does not renew automatically.',
  pointsUnit: 'points',
  pointsValidity: 'Valid for 30 days',
  serverPricing:
    'Plan details come from the server; the order shows the amount due, including any upgrade difference.',
  planCatalog: {
    free: {
      name: 'Basic',
      summary:
        'A good first step to try the full listening-to-answering workflow.',
      features: [
        '2 concurrent AI requests for quick responses',
        'Short-term memory for follow-up questions',
        'Suitable for light practice',
      ],
    },
    pro: {
      name: 'Pro',
      summary:
        'More allowance and steadier concurrency for ongoing interview preparation.',
      features: [
        '4 concurrent AI requests for frequent interviews',
        'Long-term memory across interview sessions',
        'Daily allowance for continuous applications',
      ],
    },
    max: {
      name: 'Max',
      summary:
        'Built for intensive practice and parallel tasks, with higher allowance and priority scheduling.',
      features: [
        '6 concurrent AI requests for complex questions',
        'Priority scheduling during peak hours',
        'Long-term memory with the highest daily allowance',
      ],
    },
  },
  currentPlan: 'Current tier',
  choosePlan: 'Choose this plan',
  buyCurrentPlan: 'Buy credits for this tier',
  downgradeNotAvailable: 'Downgrade unavailable',
  downgradeHelp:
    'Your current tier is higher. Downgrades are not available yet.',
  creatingOrder: 'Creating order…',
  signInToBuy: 'Sign in to purchase',
  loading: 'Loading plans…',
  noPlans: 'No plans are available right now.',
  loadFailed: 'Could not load plan or order information.',
  actionFailed:
    'The order could not be completed. Refresh its status and try again.',
  retry: 'Retry',
  paymentPending: 'Waiting for Alipay confirmation',
  paymentConfirmed: 'Payment confirmed by the server',
  entitlementSyncing: 'Updating your plan and credits…',
  entitlementSynced: 'Your plan and credits have been updated.',
  entitlementSyncFailed:
    'Payment is confirmed, but account details could not be refreshed. Try refreshing again.',
  paymentRejected: 'Alipay did not confirm this payment.',
  paymentCanceled: 'This order was canceled.',
  paymentExpired: 'This order expired.',
  amountDue: 'Due now',
  orderExpires: 'Order expires',
  reopenPayment: 'Reopen Alipay payment',
  refreshStatus: 'Refresh payment status',
  refreshing: 'Refreshing…',
} as const;

export const PLAN_PURCHASE_SETTINGS_TEXT = createI18nTextProxy(
  'auth',
  'session.subscription.purchase',
  PLAN_PURCHASE_SETTINGS_TEXT_FALLBACK
);
