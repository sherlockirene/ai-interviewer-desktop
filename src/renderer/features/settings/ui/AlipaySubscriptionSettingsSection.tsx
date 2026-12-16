/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  Gem,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type { AlipaySubscriptionPlanSummary } from 'shared/billing/alipaySubscription';
import { useAlipaySubscriptionSettings } from '../hooks/useAlipaySubscriptionSettings';
import { ALIPAY_SUBSCRIPTION_SETTINGS_TEXT as TEXT } from './SettingsPage/text/alipaySubscriptionSettingsText';
import './AlipaySubscriptionSettingsSection.css';

/** 中文：在原账户与余额信息下方呈现服务端套餐及续费操作。 */
export interface AlipaySubscriptionSettingsSectionProps {
  /** 中文：匿名账户可查看套餐，但不能创建签约或读取个人订阅。 */
  isAuthenticated: boolean;
  /** 中文：订阅生效时同步已有的账户与额度状态。 */
  onSubscriptionActivated?: () => void | Promise<void>;
}

const formatPoints = (value: number | null): string | null =>
  value === null ? null : value.toLocaleString();

const formatMoney = (amountCents: number | null): string | null =>
  amountCents === null
    ? null
    : `¥${(amountCents / 100).toLocaleString(undefined, {
        minimumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      })}`;

const formatDate = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
};

const PlanIcon = ({ planId }: { planId: string }) => {
  if (planId === 'free') return <Sparkles size={17} aria-hidden="true" />;
  if (planId === 'pro') return <BadgeCheck size={17} aria-hidden="true" />;
  return <Gem size={17} aria-hidden="true" />;
};

const planPrice = (plan: AlipaySubscriptionPlanSummary): string =>
  plan.priceLabel.trim() || '—';

/** 中文：与订阅目录一致的套餐等级，用于区分升档、当前档和暂不支持的降档。 */
const PLAN_TIER_ORDER: Record<string, number> = { free: 0, pro: 1, max: 2 };

/** 中文：正式账户订阅设置视图；所有金额和权益均来自服务端目录或回执。 */
export function AlipaySubscriptionSettingsSection({
  isAuthenticated,
  onSubscriptionActivated,
}: AlipaySubscriptionSettingsSectionProps) {
  const subscription = useAlipaySubscriptionSettings(
    isAuthenticated,
    onSubscriptionActivated
  );
  const [showRenewalDetails, setShowRenewalDetails] = useState(false);
  const [showCancelConfirmation, setShowCancelConfirmation] = useState(false);
  const [showUpgradeConfirmation, setShowUpgradeConfirmation] = useState(false);
  const active = subscription.snapshot?.subscription ?? null;
  const pending = subscription.snapshot?.pendingCheckout ?? null;
  const pendingUpgrade = subscription.snapshot?.pendingUpgrade ?? null;
  const isPendingUpgradeExpired = pendingUpgrade?.status === 'CONFIRMING';
  const activePlan = subscription.plans.find(
    plan => plan.planId === active?.planId
  );
  const cancelDate = active ? formatDate(active.currentPeriodEnd) : '';

  return (
    <section
      className="account-subscription"
      data-testid="account-subscription-section"
      aria-labelledby="account-subscription-heading"
    >
      <header className="account-subscription__heading">
        <div>
          <div className="account-subscription__title">
            <CreditCard size={17} aria-hidden="true" />
            <h2 id="account-subscription-heading">{TEXT.heading}</h2>
          </div>
          <p>{TEXT.description}</p>
        </div>
        <span className="account-subscription__cycle">
          <RefreshCw size={13} aria-hidden="true" /> {TEXT.monthlyCycle}
        </span>
      </header>

      {active ? (
        <section
          className="account-subscription__current"
          aria-label={TEXT.activeSubscription}
        >
          <div className="account-subscription__current-icon">
            <Crown size={18} aria-hidden="true" />
          </div>
          <div className="account-subscription__current-body">
            <div className="account-subscription__current-title">
              <strong>{activePlan?.name ?? active.planId}</strong>
              <span className={active.cancelAtPeriodEnd ? 'is-muted' : ''}>
                <i />
                {active.cancelAtPeriodEnd
                  ? TEXT.renewalDisabled
                  : TEXT.renewalEnabled}
              </span>
            </div>
            <p>
              {active.cancelAtPeriodEnd
                ? `${TEXT.currentPeriodUntil} ${cancelDate}`
                : `${TEXT.nextRenewal}: ${cancelDate} · ${
                    formatMoney(active.monthlyAmountCents) ??
                    activePlan?.priceLabel ??
                    '—'
                  } ${TEXT.billingPeriod}`}
            </p>
          </div>
          <button
            type="button"
            className="account-subscription__text-action"
            onClick={() => {
              subscription.clearActionFeedback();
              setShowRenewalDetails(value => !value);
            }}
          >
            {showRenewalDetails ? TEXT.hideRenewalDetails : TEXT.manageRenewal}
          </button>
        </section>
      ) : (
        <p className="account-subscription__empty">{TEXT.noSubscription}</p>
      )}

      {subscription.loadError ? (
        <div className="account-subscription__feedback" role="alert">
          <span>{TEXT.loadFailed}</span>
          <button type="button" onClick={() => void subscription.refresh()}>
            {TEXT.retry}
          </button>
        </div>
      ) : null}
      {subscription.actionError ? (
        <div className="account-subscription__feedback" role="alert">
          <span>{TEXT.actionFailed}</span>
        </div>
      ) : null}
      {subscription.actionComplete === 'checkout' ? (
        <output className="account-subscription__notice">
          <ShieldCheck size={14} aria-hidden="true" /> {TEXT.checkoutOpened}{' '}
          {TEXT.waitingCheckout}
        </output>
      ) : null}
      {subscription.actionComplete === 'upgrade-checkout' ? (
        <output className="account-subscription__notice">
          <ShieldCheck size={14} aria-hidden="true" />{' '}
          {TEXT.upgradeCheckoutOpened} {TEXT.upgradeAwaitingConfirmation}
        </output>
      ) : null}
      {subscription.actionComplete === 'sandbox-workbench-ready' ? (
        <output className="account-subscription__notice">
          <ShieldCheck size={14} aria-hidden="true" />{' '}
          {TEXT.sandboxCheckoutRequiresWorkbench}
        </output>
      ) : null}
      {subscription.actionComplete === 'sandbox-import-copied' ? (
        <output className="account-subscription__notice">
          <ShieldCheck size={14} aria-hidden="true" />{' '}
          {TEXT.sandboxWorkbenchImportCopied}
        </output>
      ) : null}
      {subscription.actionComplete === 'upgrade-sandbox-workbench-ready' ? (
        <output className="account-subscription__notice">
          <ShieldCheck size={14} aria-hidden="true" />{' '}
          {TEXT.upgradeSandboxCheckoutRequiresWorkbench}
        </output>
      ) : null}
      {subscription.actionComplete === 'cancelled' ? (
        <output className="account-subscription__notice">
          <ShieldCheck size={14} aria-hidden="true" />
          {TEXT.cancellationComplete}
        </output>
      ) : null}

      {pending ? (
        <output className="account-subscription__pending">
          <div>
            <strong>
              {pending.status === 'CONFIRMING'
                ? TEXT.pendingCheckoutConfirming
                : TEXT.pendingCheckout}
            </strong>
            <span>
              {formatMoney(pending.amountCents)} {TEXT.billingPeriod} ·{' '}
              {TEXT.planPoints}: {pending.points.toLocaleString()}{' '}
              {TEXT.pointsUnit}
            </span>
            {pending.expiresAt ? (
              <small>
                {TEXT.pendingCheckoutExpires}: {formatDate(pending.expiresAt)}
              </small>
            ) : null}
          </div>
          <div className="account-subscription__pending-actions">
            {pending.status === 'PENDING' && pending.sandboxImportSchema ? (
              <>
                <button
                  type="button"
                  onClick={() => void subscription.copySandboxImportSchema()}
                >
                  {TEXT.copySandboxWorkbenchImport}
                </button>
                <button
                  type="button"
                  onClick={() => void subscription.openSandboxWorkbench()}
                >
                  <ExternalLink size={14} aria-hidden="true" />{' '}
                  {TEXT.openSandboxWorkbench}
                </button>
              </>
            ) : pending.status === 'PENDING' &&
              subscription.pendingCheckoutUrl ? (
              <button
                type="button"
                disabled={
                  !isAuthenticated || subscription.creatingPlanId !== null
                }
                onClick={() => void subscription.openPendingCheckout()}
              >
                {TEXT.openCheckoutAgain}
              </button>
            ) : null}
            <button
              type="button"
              disabled={subscription.isLoading}
              onClick={() => void subscription.refreshProviderStatus()}
            >
              {TEXT.refresh}
            </button>
          </div>
        </output>
      ) : null}

      {pendingUpgrade ? (
        <output
          className="account-subscription__pending"
          data-testid="pending-upgrade"
        >
          <div>
            <strong>
              {isPendingUpgradeExpired
                ? TEXT.upgradeLinkExpired
                : TEXT.upgradeAwaitingConfirmation}
            </strong>
            <span>
              {pendingUpgrade.amountCents === null
                ? TEXT.upgradeQuotePreparing
                : `${TEXT.upgradePayment}: ${formatMoney(pendingUpgrade.amountCents)}`}
              {pendingUpgrade.pointsToGrant === null
                ? ''
                : ` · ${TEXT.upgradePoints}: ${pendingUpgrade.pointsToGrant.toLocaleString()} ${TEXT.pointsUnit}`}
            </span>
            <small>
              {TEXT.pendingCheckoutExpires}:{' '}
              {formatDate(pendingUpgrade.expiresAt)}
            </small>
            <small>
              {isPendingUpgradeExpired
                ? TEXT.upgradeExpiredHelp
                : TEXT.upgradeEntitlementWait}
            </small>
          </div>
          <div className="account-subscription__pending-actions">
            {isPendingUpgradeExpired ? (
              <button
                type="button"
                disabled={subscription.isLoading}
                onClick={() => void subscription.refresh()}
              >
                {TEXT.refresh}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowUpgradeConfirmation(true)}
                >
                  {TEXT.reviewUpgrade}
                </button>
                {pendingUpgrade.sandboxImportSchema ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void subscription.copySandboxImportSchema()
                      }
                    >
                      {TEXT.copySandboxUpgradeImport}
                    </button>
                    <button
                      type="button"
                      onClick={() => void subscription.openSandboxWorkbench()}
                    >
                      <ExternalLink size={14} aria-hidden="true" />{' '}
                      {TEXT.openSandboxWorkbench}
                    </button>
                  </>
                ) : pendingUpgrade.checkoutUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowUpgradeConfirmation(true);
                      subscription.clearActionFeedback();
                    }}
                  >
                    {TEXT.openUpgradeAgain}
                  </button>
                ) : null}
              </>
            )}
          </div>
        </output>
      ) : null}

      {showRenewalDetails && active ? (
        <section
          className="account-subscription__renewal"
          aria-label={TEXT.renewalDetails}
        >
          <header>
            <div>
              <h3>{TEXT.renewalDetails}</h3>
              <p>{TEXT.renewalDetailsDescription}</p>
            </div>
          </header>
          <dl>
            <div>
              <dt>{TEXT.currentPlan}</dt>
              <dd>{activePlan?.name ?? active.planId}</dd>
            </div>
            <div>
              <dt>{TEXT.monthlyFee}</dt>
              <dd>
                {formatMoney(active.monthlyAmountCents) ??
                  activePlan?.priceLabel ??
                  '—'}{' '}
                {TEXT.billingPeriod}
              </dd>
            </div>
            <div>
              <dt>{TEXT.nextBillingDate}</dt>
              <dd>{cancelDate}</dd>
            </div>
            <div>
              <dt>{TEXT.paymentMethod}</dt>
              <dd>{TEXT.alipayRecurring}</dd>
            </div>
          </dl>
          <footer>
            <span>
              <ShieldCheck size={14} aria-hidden="true" />
              {active.cancelAtPeriodEnd
                ? `${TEXT.cancellationScheduled} · ${TEXT.currentPeriodUntil} ${cancelDate}`
                : `${TEXT.cancellationHelp} ${cancelDate}.`}
            </span>
            {active.cancelAtPeriodEnd ? null : (
              <button
                type="button"
                disabled={subscription.isCancelling}
                onClick={() => setShowCancelConfirmation(true)}
              >
                {TEXT.closeRenewal}
              </button>
            )}
          </footer>
        </section>
      ) : subscription.isLoading ? (
        <output className="account-subscription__loading">
          {TEXT.loading}
        </output>
      ) : showRenewalDetails ? null : subscription.plans.length > 0 ? (
        <div className="account-subscription__plans" aria-label={TEXT.heading}>
          {subscription.plans.map(plan => {
            const isCurrent = active?.planId === plan.planId;
            const currentTier = PLAN_TIER_ORDER[active?.planId ?? ''] ?? -1;
            const planTier = PLAN_TIER_ORDER[plan.planId] ?? -1;
            const isUpgrade = Boolean(active && planTier > currentTier);
            const isDowngrade = Boolean(active && planTier < currentTier);
            const isCreating = subscription.creatingPlanId === plan.planId;
            const shouldDisable =
              !isAuthenticated ||
              isCurrent ||
              Boolean(pending) ||
              Boolean(subscription.snapshot?.pendingUpgrade) ||
              (Boolean(active) && !isUpgrade) ||
              (Boolean(active?.cancelAtPeriodEnd) && isUpgrade) ||
              subscription.creatingPlanId !== null;
            const planPoints = formatPoints(plan.points);
            return (
              <article
                className={`account-subscription__plan${plan.planId === 'pro' ? ' is-featured' : ''}`}
                key={plan.planId}
                aria-label={plan.name}
              >
                {plan.planId === 'pro' ? (
                  <span className="account-subscription__recommended">
                    {TEXT.recommended}
                  </span>
                ) : null}
                <div className="account-subscription__plan-top">
                  <span
                    className={`account-subscription__plan-icon plan-${plan.planId}`}
                  >
                    <PlanIcon planId={plan.planId} />
                  </span>
                  {isCurrent ? (
                    <span className="account-subscription__current-badge">
                      <Check size={12} aria-hidden="true" />
                      {TEXT.currentPlanBadge}
                    </span>
                  ) : null}
                </div>
                <h3>{plan.name}</h3>
                <p className="account-subscription__plan-summary">
                  {plan.summary}
                </p>
                <div className="account-subscription__price">
                  <strong>{planPrice(plan)}</strong>
                  <span>{TEXT.billingPeriod}</span>
                </div>
                {planPoints ? (
                  <div className="account-subscription__points">
                    <span>{TEXT.planPoints}</span>
                    <strong>
                      {planPoints} {TEXT.pointsUnit}
                    </strong>
                  </div>
                ) : null}
                <ul>
                  {plan.features.map(feature => (
                    <li key={feature}>
                      <Check size={14} aria-hidden="true" /> {feature}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={
                    isCurrent
                      ? 'account-subscription__plan-button is-current'
                      : 'account-subscription__plan-button'
                  }
                  disabled={shouldDisable}
                  onClick={() => {
                    if (isUpgrade) {
                      void subscription
                        .createUpgrade(plan.planId)
                        .then(created => {
                          if (created) setShowUpgradeConfirmation(true);
                        });
                    } else {
                      void subscription.createCheckout(plan.planId);
                    }
                  }}
                >
                  {isCreating
                    ? TEXT.loading
                    : isCurrent
                      ? TEXT.currentPlanAction
                      : isUpgrade
                        ? active?.cancelAtPeriodEnd
                          ? TEXT.upgradeUnavailableAfterCancellation
                          : TEXT.upgradePlan
                        : isDowngrade
                          ? TEXT.downgradeNotAvailable
                          : isAuthenticated
                            ? TEXT.choosePlan
                            : TEXT.signInToSubscribe}
                  {!isCurrent &&
                  !isUpgrade &&
                  isAuthenticated &&
                  !isCreating ? (
                    <ArrowRight size={15} aria-hidden="true" />
                  ) : null}
                </button>
                {isDowngrade ? (
                  <small className="account-subscription__plan-note">
                    {TEXT.downgradeHelp}
                  </small>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="account-subscription__loading">{TEXT.noPlans}</p>
      )}

      <footer className="account-subscription__footnote">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>{TEXT.subscriptionFootnote}</span>
        <button
          type="button"
          aria-label={TEXT.refresh}
          disabled={subscription.isLoading}
          onClick={() => void subscription.refresh()}
        >
          <RefreshCw size={14} aria-hidden="true" /> {TEXT.refresh}
        </button>
      </footer>

      <Modal
        isOpen={showCancelConfirmation}
        title={TEXT.cancelTitle}
        ariaLabel={TEXT.cancelTitle}
        closeLabel={TEXT.cancelClose}
        size="compact"
        appearance="native-utility"
        onClose={() => setShowCancelConfirmation(false)}
      >
        <div className="account-subscription__cancel-copy">
          <p>{TEXT.cancelDescription}</p>
          <p>
            {TEXT.currentPeriodUntil} <strong>{cancelDate}</strong>.
          </p>
        </div>
        <div className="account-subscription__cancel-actions">
          <button
            type="button"
            className="account-subscription__secondary"
            onClick={() => setShowCancelConfirmation(false)}
          >
            {TEXT.keepSubscription}
          </button>
          <button
            type="button"
            className="account-subscription__danger"
            disabled={subscription.isCancelling}
            onClick={() => {
              setShowCancelConfirmation(false);
              void subscription.cancelAtPeriodEnd();
            }}
          >
            {subscription.isCancelling
              ? TEXT.loading
              : TEXT.confirmCancellation}
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={
          showUpgradeConfirmation &&
          Boolean(subscription.snapshot?.pendingUpgrade)
        }
        title={TEXT.upgradeConfirmTitle}
        ariaLabel={TEXT.upgradeConfirmTitle}
        closeLabel={TEXT.cancelClose}
        size="compact"
        appearance="native-utility"
        onClose={() => setShowUpgradeConfirmation(false)}
      >
        {subscription.snapshot?.pendingUpgrade ? (
          <div className="account-subscription__upgrade-confirmation">
            <p>
              {TEXT.upgradeConfirmDescription}{' '}
              <strong>
                {subscription.plans.find(
                  plan =>
                    plan.planId ===
                    subscription.snapshot?.pendingUpgrade?.targetPlanId
                )?.name ?? subscription.snapshot.pendingUpgrade.targetPlanId}
              </strong>
            </p>
            <dl>
              <div>
                <dt>{TEXT.upgradePayment}</dt>
                <dd>
                  {subscription.snapshot.pendingUpgrade.amountCents === null
                    ? TEXT.upgradeQuotePreparing
                    : formatMoney(
                        subscription.snapshot.pendingUpgrade.amountCents
                      )}
                </dd>
              </div>
              <div>
                <dt>{TEXT.upgradePoints}</dt>
                <dd>
                  {subscription.snapshot.pendingUpgrade.pointsToGrant === null
                    ? '—'
                    : `${subscription.snapshot.pendingUpgrade.pointsToGrant.toLocaleString()} ${TEXT.pointsUnit}`}
                </dd>
              </div>
              <div>
                <dt>{TEXT.nextRenewal}</dt>
                <dd>
                  {formatMoney(
                    subscription.snapshot.pendingUpgrade.monthlyAmountCents
                  )}{' '}
                  {TEXT.billingPeriod}
                </dd>
              </div>
              <div>
                <dt>{TEXT.nextBillingDate}</dt>
                <dd>{cancelDate}</dd>
              </div>
            </dl>
            <p className="account-subscription__upgrade-cycle-note">
              {TEXT.upgradeKeepsRenewalDate}
            </p>
            <div className="account-subscription__cancel-actions">
              <button
                type="button"
                className="account-subscription__secondary"
                onClick={() => setShowUpgradeConfirmation(false)}
              >
                {TEXT.upgradeLater}
              </button>
              <button
                type="button"
                className="account-subscription__plan-button"
                disabled={
                  subscription.snapshot.pendingUpgrade.status !== 'PENDING' ||
                  !subscription.snapshot.pendingUpgrade.checkoutUrl
                }
                onClick={() => {
                  setShowUpgradeConfirmation(false);
                  void subscription.openPendingUpgrade();
                }}
              >
                {subscription.snapshot.pendingUpgrade.sandboxImportSchema
                  ? TEXT.confirmUpgrade
                  : TEXT.confirmUpgrade}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
