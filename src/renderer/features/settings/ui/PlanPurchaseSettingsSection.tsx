import i18n from 'i18n';
/** 中文：正式账户页使用单次支付宝付款购买套餐或升档。 */
import {
  ArrowRight,
  Check,
  Clock3,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  freePlanTierIcon as freeStarPng,
  maxPlanTierIcon as maxCrownPng,
  proPlanTierIcon as proSunPng,
} from 'renderer/features/auth';
import type {
  PurchaseIntentStatus,
  PurchasePlanSummary,
} from 'shared/billing/purchase';
import { usePlanPurchaseSettings } from '../hooks/usePlanPurchaseSettings';
import { PlanPurchaseCardParticleField } from './PlanPurchaseCardParticleField';
import { PLAN_PURCHASE_SETTINGS_TEXT as TEXT } from './SettingsPage/text/planPurchaseSettingsText';
import './PlanPurchaseSettingsSection.css';

/** 中文：账户页单次购买区只展示公开账户身份与刷新动作。 */
export interface PlanPurchaseSettingsSectionProps {
  /** 中文：未登录用户可浏览套餐，但不可创建个人订单。 */
  isAuthenticated: boolean;
  /** 中文：登录资料中的当前权益套餐，用于轻量标记当前档位。 */
  currentPlanId: string | null;
  /** 中文：付款经服务端确认后刷新账户额度与套餐信息。 */
  onAccountRefresh?: () => void | Promise<void>;
}

const getUiLocale = (): string =>
  i18n.resolvedLanguage ?? i18n.language ?? 'zh-CN';

const formatPoints = (points: number | null): string | null =>
  points === null ? null : points.toLocaleString(getUiLocale());

/** 中文：固定套餐复用账户等级图标；服务端新增套餐时回退到通用图标。 */
const PLAN_TIER_ICONS: Record<string, string> = {
  free: freeStarPng,
  pro: proSunPng,
  max: maxCrownPng,
};

const getPlanIcon = (planId: string): string | null =>
  PLAN_TIER_ICONS[planId.toLowerCase()] ?? null;

/** 中文：已知固定套餐在英文界面使用本地译文，其他套餐继续显示服务端目录原文。 */
const getPlanDisplay = (plan: PurchasePlanSummary) => {
  if (!getUiLocale().toLowerCase().startsWith('en')) {
    return {
      name: plan.name,
      summary: plan.summary,
      features: plan.features,
    };
  }

  const planId = plan.planId as keyof typeof TEXT.planCatalog;
  const localized = Object.prototype.hasOwnProperty.call(
    TEXT.planCatalog,
    planId
  )
    ? TEXT.planCatalog[planId]
    : null;
  if (!localized) {
    return {
      name: plan.name,
      summary: plan.summary,
      features: plan.features,
    };
  }

  return {
    name: localized.name || plan.name,
    summary: localized.summary || plan.summary,
    features: plan.features.map(
      (feature, index) => localized.features[index] || feature
    ),
  };
};

const formatMoney = (amountCents: number | null): string | null =>
  amountCents === null
    ? null
    : `¥${(amountCents / 100).toLocaleString(getUiLocale(), {
        minimumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      })}`;

const formatDate = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(getUiLocale(), {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

/** 中文：将服务端订单状态转为不包含支付猜测的账户提示。 */
const getIntentMessage = (status: PurchaseIntentStatus): string => {
  switch (status) {
    case 'APPROVED':
      return TEXT.paymentConfirmed;
    case 'REJECTED':
      return TEXT.paymentRejected;
    case 'CANCELED':
      return TEXT.paymentCanceled;
    case 'EXPIRED':
      return TEXT.paymentExpired;
    default:
      return TEXT.paymentPending;
  }
};

/** 中文：真实套餐信息来自服务端；订单金额和付款状态也只读服务端回执。 */
export function PlanPurchaseSettingsSection({
  isAuthenticated,
  currentPlanId,
  onAccountRefresh,
}: PlanPurchaseSettingsSectionProps) {
  const purchase = usePlanPurchaseSettings(isAuthenticated, onAccountRefresh);
  const hasPendingIntent = purchase.intent?.status === 'PENDING';
  const actualAmount = formatMoney(purchase.intent?.amountCents ?? null);
  const expiry = formatDate(purchase.intent?.expiresAt ?? null);
  const accountSyncMessage =
    purchase.accountSyncStatus === 'syncing'
      ? TEXT.entitlementSyncing
      : purchase.accountSyncStatus === 'synced'
        ? TEXT.entitlementSynced
        : purchase.accountSyncStatus === 'failed'
          ? TEXT.entitlementSyncFailed
          : null;
  // 中文：套餐目录由购买 Hook 按 Free、Pro、Max 排序；此处只阻止降档，最终购买校验仍由服务端负责。
  const currentPlanIndex = purchase.plans.findIndex(
    plan => plan.planId === currentPlanId
  );
  const isEnglishLocale = getUiLocale().toLowerCase().startsWith('en');

  return (
    <section
      className="account-plan-purchase"
      data-testid="plan-purchase-section"
      aria-labelledby="account-plan-purchase-heading"
    >
      <header className="account-plan-purchase__heading">
        <div>
          <div className="account-plan-purchase__title">
            <CreditCard size={17} aria-hidden="true" />
            <h2 id="account-plan-purchase-heading">{TEXT.heading}</h2>
          </div>
          <p>
            <span>{TEXT.description}</span> <span>{TEXT.oneTimeNotice}</span>
          </p>
        </div>
        <span className="account-plan-purchase__method">
          <ShieldCheck size={14} aria-hidden="true" /> {TEXT.oneTimePayment}
        </span>
      </header>

      {purchase.error ? (
        <div className="account-plan-purchase__feedback" role="alert">
          <span>
            {purchase.error === 'load' ? TEXT.loadFailed : TEXT.actionFailed}
          </span>
          <button
            type="button"
            disabled={purchase.isLoading || purchase.isRefreshing}
            onClick={() => void purchase.refresh()}
          >
            {TEXT.retry}
          </button>
        </div>
      ) : null}

      {purchase.intent ? (
        <output
          className={`account-plan-purchase__order account-plan-purchase__order--${purchase.intent.status.toLowerCase()}`}
          aria-live="polite"
        >
          <div className="account-plan-purchase__order-copy">
            <strong>{getIntentMessage(purchase.intent.status)}</strong>
            {actualAmount ? (
              <span>
                {TEXT.amountDue} {actualAmount}
              </span>
            ) : null}
            {expiry && hasPendingIntent ? (
              <small>
                {TEXT.orderExpires} {expiry}
              </small>
            ) : null}
            {purchase.intent.status === 'APPROVED' ? (
              accountSyncMessage ? (
                <small>{accountSyncMessage}</small>
              ) : null
            ) : null}
          </div>
          <div className="account-plan-purchase__order-actions">
            {hasPendingIntent ? (
              <button
                type="button"
                className="account-plan-purchase__secondary"
                disabled={!isAuthenticated || purchase.creatingPlanId !== null}
                onClick={() => void purchase.reopenPendingPayment()}
              >
                {TEXT.reopenPayment}
              </button>
            ) : null}
            <button
              type="button"
              className="account-plan-purchase__text-button"
              disabled={!isAuthenticated || purchase.isRefreshing}
              onClick={() => void purchase.refresh()}
            >
              <RefreshCw size={13} aria-hidden="true" />
              {purchase.isRefreshing ? TEXT.refreshing : TEXT.refreshStatus}
            </button>
          </div>
        </output>
      ) : null}

      {purchase.isLoading ? (
        <p className="account-plan-purchase__empty" aria-live="polite">
          {TEXT.loading}
        </p>
      ) : purchase.plans.length > 0 ? (
        <div className="account-plan-purchase__plans" aria-label={TEXT.heading}>
          {purchase.plans.map((plan, planIndex) => {
            const planDisplay = getPlanDisplay(plan);
            const isCurrent = currentPlanId === plan.planId;
            const isDowngrade =
              currentPlanIndex >= 0 && planIndex < currentPlanIndex;
            const isCreating = purchase.creatingPlanId === plan.planId;
            const iconSrc = getPlanIcon(plan.planId);
            const points = formatPoints(plan.points);
            const actionLabel = isDowngrade
              ? TEXT.downgradeNotAvailable
              : isCurrent
                ? TEXT.buyCurrentPlan
                : TEXT.choosePlan;
            return (
              <article
                className={`account-plan-purchase__plan${isCurrent ? ' is-current' : ''}`}
                key={plan.planId}
                aria-label={planDisplay.name}
                data-plan-purchase-card
                data-plan-tier={plan.planId}
              >
                <PlanPurchaseCardParticleField variation={planIndex} />
                <div className="account-plan-purchase__plan-heading">
                  <div className="account-plan-purchase__title-row">
                    <div className="account-plan-purchase__identity">
                      <span className="account-plan-purchase__icon">
                        {iconSrc ? (
                          <img
                            alt={`${planDisplay.name} tier icon`}
                            src={iconSrc}
                          />
                        ) : (
                          <Sparkles size={20} aria-hidden="true" />
                        )}
                      </span>
                      <h3>{planDisplay.name}</h3>
                    </div>
                    {isCurrent ? (
                      <span className="account-plan-purchase__current">
                        <Check size={12} aria-hidden="true" />{' '}
                        {TEXT.currentPlan}
                      </span>
                    ) : null}
                  </div>
                  {planDisplay.summary ? (
                    <p className="account-plan-purchase__summary">
                      {planDisplay.summary}
                    </p>
                  ) : null}
                </div>
                <div
                  aria-label={plan.priceLabel || '—'}
                  className="account-plan-purchase__price"
                >
                  <strong>{plan.priceLabel || '—'}</strong>
                </div>
                {points ? (
                  <fieldset className="account-plan-purchase__quota">
                    <legend className="account-plan-purchase__visually-hidden">
                      {`${points} ${TEXT.pointsUnit}`}
                    </legend>
                    <span className="account-plan-purchase__points">
                      <strong>{points}</strong>
                      <small>{TEXT.pointsUnit}</small>
                    </span>
                    <span className="account-plan-purchase__validity">
                      <Clock3 size={12} aria-hidden="true" />
                      {TEXT.pointsValidity}
                    </span>
                  </fieldset>
                ) : null}
                <button
                  type="button"
                  className={`account-plan-purchase__primary${isDowngrade ? ' is-downgrade' : ''}`}
                  aria-label={`${actionLabel}${isEnglishLocale ? ': ' : '：'}${planDisplay.name}`}
                  title={isDowngrade ? TEXT.downgradeHelp : undefined}
                  disabled={
                    !isAuthenticated ||
                    isDowngrade ||
                    hasPendingIntent ||
                    purchase.creatingPlanId !== null
                  }
                  onClick={() => void purchase.purchase(plan.planId)}
                >
                  {isCreating ? (
                    <span>{TEXT.creatingOrder}</span>
                  ) : (
                    <>
                      <span>{actionLabel}</span>
                      {!isDowngrade ? (
                        <ArrowRight size={14} aria-hidden="true" />
                      ) : null}
                    </>
                  )}
                </button>
                {planDisplay.features.length > 0 ? (
                  <ul className="account-plan-purchase__features">
                    {planDisplay.features.map((feature, index) => (
                      <li
                        className={index === 0 ? 'is-primary' : 'is-secondary'}
                        key={`${plan.planId}-${index}`}
                      >
                        {index === 0 ? (
                          <Check size={12} aria-hidden="true" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="account-plan-purchase__benefit-branch"
                          />
                        )}
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="account-plan-purchase__empty">{TEXT.noPlans}</p>
      )}

      <footer className="account-plan-purchase__footer">
        <span>{TEXT.serverPricing}</span>
        {!isAuthenticated ? <span>{TEXT.signInToBuy}</span> : null}
        {!purchase.intent ? (
          <button
            type="button"
            className="account-plan-purchase__text-button"
            disabled={
              !isAuthenticated || purchase.isLoading || purchase.isRefreshing
            }
            onClick={() => void purchase.refresh()}
          >
            <RefreshCw size={13} aria-hidden="true" />
            {purchase.isRefreshing ? TEXT.refreshing : TEXT.refreshStatus}
          </button>
        ) : null}
      </footer>
    </section>
  );
}
