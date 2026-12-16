/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import { createI18nTextProxy } from 'i18n/proxyText';

/** 中文：订阅设置页的中文与英文文案集中管理。 */
const ALIPAY_SUBSCRIPTION_SETTINGS_TEXT_FALLBACK = {
  heading: 'Plans & subscription',
  description: 'Manage your current plan or choose a monthly subscription.',
  monthlyCycle: 'Monthly renewal',
  activeSubscription: 'Current subscription',
  noSubscription: 'No active subscription',
  renewalEnabled: 'Auto-renewal is on',
  renewalDisabled: 'Auto-renewal is off',
  nextRenewal: 'Next renewal',
  currentPeriodUntil: 'Access remains available through',
  manageRenewal: 'Manage renewal',
  renewalDetails: 'Renewal details',
  renewalDetailsDescription: 'Review your plan and renewal schedule.',
  currentPlan: 'Current plan',
  monthlyFee: 'Monthly price',
  nextBillingDate: 'Next billing date',
  paymentMethod: 'Payment method',
  alipayRecurring: 'Alipay automatic renewal',
  hideRenewalDetails: 'Hide details',
  closeRenewal: 'Turn off auto-renewal',
  cancellationScheduled: 'Cancellation is scheduled',
  cancellationHelp: 'Your plan and remaining allowance stay available until',
  cancelTitle: 'Turn off auto-renewal?',
  cancelDescription:
    'You will not be charged again. Your current plan and remaining allowance remain available through the end of this billing period.',
  subscriptionFootnote:
    'You can turn off auto-renewal at any time. Current-period benefits remain available.',
  keepSubscription: 'Keep subscription',
  confirmCancellation: 'Turn off renewal',
  planPoints: 'Monthly allowance',
  pointsUnit: 'points',
  recommended: 'Recommended',
  currentPlanBadge: 'Current plan',
  choosePlan: 'Choose plan',
  upgradePlan: 'Upgrade plan',
  downgradeNotAvailable: 'Downgrade unavailable',
  downgradeHelp:
    'You can choose a lower plan after the current billing period ends.',
  upgradeUnavailableAfterCancellation: 'Renewal turned off',
  upgradeConfirmTitle: 'Confirm plan upgrade',
  upgradeConfirmDescription:
    'This will immediately upgrade your current plan to',
  upgradePayment: 'Due now',
  upgradePoints: 'Added this cycle',
  upgradeKeepsRenewalDate: 'Your next renewal date stays the same.',
  confirmUpgrade: 'Continue to Alipay',
  upgradeLater: 'Later',
  upgradeQuotePreparing: 'Preparing the payment details…',
  upgradeAwaitingConfirmation: 'Upgrade awaiting Alipay confirmation',
  upgradeLinkExpired: 'Payment link expired; Alipay confirmation is pending',
  upgradeExpiredHelp:
    'The expired link does not confirm cancellation. Refresh to check; new orders stay blocked to prevent duplicate payment. Contact support if the status does not change.',
  reviewUpgrade: 'Review upgrade',
  openUpgradeAgain: 'Open Alipay payment again',
  upgradeCheckoutOpened: 'Alipay upgrade payment page opened.',
  upgradeSandboxCheckoutRequiresWorkbench:
    'Sandbox upgrade created. Copy the upgrade data and import it in the Alipay subscription sandbox workbench.',
  copySandboxUpgradeImport: 'Copy upgrade data',
  upgradeEntitlementWait:
    'Your plan and allowance update after the server verifies Alipay’s confirmation.',
  currentPlanAction: 'Current plan',
  signInToSubscribe: 'Sign in to subscribe',
  waitingCheckout:
    'Complete the Alipay agreement in the opened page. The account status updates after confirmation.',
  pendingCheckout: 'A subscription agreement is awaiting confirmation',
  pendingCheckoutConfirming:
    'Checking this agreement with Alipay. Payment is temporarily unavailable.',
  pendingCheckoutExpires: 'This agreement expires',
  openCheckoutAgain: 'Open agreement again',
  copySandboxWorkbenchImport: 'Copy sandbox agreement data',
  openSandboxWorkbench: 'Open Alipay sandbox workbench',
  sandboxCheckoutRequiresWorkbench:
    'Sandbox agreement created. Copy the full signing link and import it in the Alipay sandbox workbench; the browser short link is not opened.',
  sandboxWorkbenchImportCopied:
    'Copied. Paste it into “Paste API response” in the Alipay subscription sandbox workbench, then choose “Recognize and open cashier”.',
  checkoutOpened: 'Alipay subscription page opened.',
  cancellationComplete: 'Auto-renewal has been turned off for this period.',
  loadFailed: 'Subscription information could not be loaded.',
  actionFailed: 'The request could not be completed. Please try again.',
  retry: 'Retry',
  refresh: 'Refresh status',
  loading: 'Loading subscription plans…',
  noPlans: 'No subscription plans are currently available.',
  billingPeriod: '/ month',
  cancelClose: 'Close',
} as const;

export const ALIPAY_SUBSCRIPTION_SETTINGS_TEXT = createI18nTextProxy(
  'auth',
  'session.subscription',
  ALIPAY_SUBSCRIPTION_SETTINGS_TEXT_FALLBACK
);
