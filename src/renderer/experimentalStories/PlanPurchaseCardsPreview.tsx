import { ArrowRight, Check, Clock3, RefreshCw } from 'lucide-react';
// 中文：套餐卡片视觉原型，仅用于隔离的实验 Storybook，不连接购买服务。
import freeStarPng from 'renderer/features/auth/ui/AuthSessionPanel/assets/premium-icons/free_star.png';
import maxCrownPng from 'renderer/features/auth/ui/AuthSessionPanel/assets/premium-icons/max_crown.png';
import proSunPng from 'renderer/features/auth/ui/AuthSessionPanel/assets/premium-icons/pro_sun.png';
import { PlanPurchaseCardParticleField } from 'renderer/features/settings/ui/PlanPurchaseCardParticleField';
import './planPurchaseCardsPreview.css';

/** 中文：实验套餐 ID 对应公开目录中的基础、进阶和高级档。 */
export type PlanPurchasePreviewId = 'free' | 'pro' | 'max';

/** 中文：模拟套餐目录读取状态，不代表正式购买服务的运行状态。 */
export type PlanPurchasePreviewCatalogState = 'ready' | 'loading' | 'error';

/** 中文：购买按钮的原型状态，仅展示默认态或实色悬停态。 */
export type PlanPurchasePreviewActionState = 'idle' | 'hovered';

/** 中文：视觉稿只读取当前档位并通知预览选择，不包含订单副作用。 */
export interface PlanPurchaseCardsPreviewProps {
  /** 中文：用于展示当前权益档位与可选择的升档方向。 */
  currentPlanId: PlanPurchasePreviewId;
  /** 中文：控制套餐卡片、加载骨架或目录读取失败状态。 */
  catalogState?: PlanPurchasePreviewCatalogState;
  /** 中文：用户点击可选套餐时的本地预览回调，不会创建订单。 */
  onChoosePlan?: (planId: PlanPurchasePreviewId) => void;
  /** 中文：目录失败状态的本地重试回调，不会请求服务端。 */
  onRetry?: () => void;
  /** 中文：实验态下固定展示按钮悬停反馈，便于比较，不影响正式业务。 */
  purchaseActionState?: PlanPurchasePreviewActionState;
}

/** 中文：原型内容沿用当前套餐目录中的名称、标价、点数和用户权益。 */
interface PlanPurchasePreviewPlan {
  /** 中文：套餐目录稳定 ID，用于档位排序及权限展示。 */
  id: PlanPurchasePreviewId;
  /** 中文：账户页展示的套餐名称。 */
  name: string;
  /** 中文：一句话说明适用场景，作为名称下的次级信息。 */
  tagline: string;
  /** 中文：单次购买目录标价，单位为人民币元。 */
  price: number;
  /** 中文：服务端确认购买后发放的目录点数。 */
  points: number;
  /** 中文：复用账户信息中对应档位的既有图标。 */
  icon: string;
  /** 中文：用短权益条目说明套餐差异，不在卡片中堆叠长段落。 */
  benefits: readonly [string, string];
}

const TEXT = {
  heading: '套餐与额度',
  description: '选择适合当前需要的点数额度。',
  currentPlan: '当前方案',
  currentButton: '当前使用中',
  downgradeButton: '暂不支持降档',
  downgradeReason: '当前权益高于该套餐，暂不支持降档。',
  choosePlan: '选择此方案',
  pointsValidity: '30 天有效',
  loading: '正在加载套餐',
  loadError: '暂时无法读取套餐信息',
  retry: '重新加载',
  prototypeSelection: '原型预览：不会创建真实订单。',
} as const;

const PLAN_ORDER: Record<PlanPurchasePreviewId, number> = {
  free: 0,
  pro: 1,
  max: 2,
};

const PLANS: readonly PlanPurchasePreviewPlan[] = [
  {
    id: 'free',
    name: '基础',
    tagline: '适合日常面试练习',
    price: 99,
    points: 9900,
    icon: freeStarPng,
    benefits: ['2 路并发', '短期记忆'],
  },
  {
    id: 'pro',
    name: '进阶 Pro',
    tagline: '适合持续面试准备',
    price: 268,
    points: 26800,
    icon: proSunPng,
    benefits: ['4 路并发', '长期记忆'],
  },
  {
    id: 'max',
    name: '高级 Max',
    tagline: '适合高频面试训练',
    price: 998,
    points: 99800,
    icon: maxCrownPng,
    benefits: ['6 路并发', '高峰优先'],
  },
];

/** 中文：按当前权益计算按钮视觉状态；真实权限仍由服务端校验。 */
const getPlanAction = (
  plan: PlanPurchasePreviewPlan,
  currentPlanId: PlanPurchasePreviewId
) => {
  if (plan.id === currentPlanId) {
    return {
      label: TEXT.currentButton,
      accessibleLabel: `${TEXT.currentPlan}：${plan.name}`,
      disabled: true,
      title: undefined,
      isCurrent: true,
      isDowngrade: false,
    };
  }
  if (PLAN_ORDER[plan.id] < PLAN_ORDER[currentPlanId]) {
    return {
      label: TEXT.downgradeButton,
      accessibleLabel: `${TEXT.downgradeButton}：${plan.name}`,
      disabled: true,
      title: TEXT.downgradeReason,
      isCurrent: false,
      isDowngrade: true,
    };
  }
  return {
    label: TEXT.choosePlan,
    accessibleLabel: `${TEXT.choosePlan}：${plan.name}`,
    disabled: false,
    title: undefined,
    isCurrent: false,
    isDowngrade: false,
  };
};

/** 中文：展示三档统一结构的套餐卡片，并区分当前、可选及暂不可选状态。 */
export function PlanPurchaseCardsPreview({
  currentPlanId,
  catalogState = 'ready',
  onChoosePlan,
  onRetry,
  purchaseActionState = 'idle',
}: PlanPurchaseCardsPreviewProps) {
  return (
    <section
      className="plan-purchase-preview"
      aria-labelledby="plan-purchase-preview-heading"
    >
      <header className="plan-purchase-preview__header">
        <div>
          <h2 id="plan-purchase-preview-heading">{TEXT.heading}</h2>
          <p>{TEXT.description}</p>
        </div>
      </header>

      {catalogState === 'loading' ? (
        <output
          className="plan-purchase-preview__grid"
          aria-label={TEXT.loading}
        >
          {PLANS.map(plan => (
            <div
              className="plan-purchase-preview__skeleton"
              data-testid="plan-card-skeleton"
              key={plan.id}
            >
              <span />
              <span />
              <span />
              <span />
            </div>
          ))}
        </output>
      ) : catalogState === 'error' ? (
        <div className="plan-purchase-preview__error" role="alert">
          <span>{TEXT.loadError}</span>
          <button type="button" onClick={onRetry}>
            <RefreshCw size={13} aria-hidden="true" />
            {TEXT.retry}
          </button>
        </div>
      ) : (
        <div className="plan-purchase-preview__grid">
          {PLANS.map(plan => {
            const action = getPlanAction(plan, currentPlanId);
            return (
              <article
                aria-label={plan.name}
                className={[
                  'plan-purchase-preview__card',
                  action.isCurrent ? 'is-current' : '',
                  action.isDowngrade ? 'is-unavailable' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-plan-tier={plan.id}
                data-plan-purchase-card
                key={plan.id}
              >
                <div
                  aria-hidden="true"
                  className="plan-purchase-preview__particles"
                >
                  <PlanPurchaseCardParticleField
                    variation={PLAN_ORDER[plan.id]}
                  />
                </div>
                <div className="plan-purchase-preview__card-heading">
                  <div className="plan-purchase-preview__identity">
                    <span className="plan-purchase-preview__icon">
                      <img alt={`${plan.name} 套餐图标`} src={plan.icon} />
                    </span>
                    <div>
                      <h3>{plan.name}</h3>
                      <p className="plan-purchase-preview__tagline">
                        {plan.tagline}
                      </p>
                    </div>
                  </div>
                  {action.isCurrent ? (
                    <span className="plan-purchase-preview__current">
                      <Check size={12} aria-hidden="true" />
                      {TEXT.currentPlan}
                    </span>
                  ) : null}
                </div>

                <div
                  aria-label="套餐价格与额度"
                  className="plan-purchase-preview__price-stack"
                >
                  <fieldset className="plan-purchase-preview__price-primary">
                    <legend className="plan-purchase-preview__visually-hidden">
                      价格
                    </legend>
                    <span className="plan-purchase-preview__price-value">
                      <span aria-hidden="true">¥</span>
                      <strong>{plan.price.toLocaleString('zh-CN')}</strong>
                    </span>
                  </fieldset>

                  <fieldset className="plan-purchase-preview__quota-secondary">
                    <legend className="plan-purchase-preview__visually-hidden">
                      点数额度
                    </legend>
                    <span className="plan-purchase-preview__points-value">
                      <strong>{plan.points.toLocaleString('zh-CN')}</strong>
                      <small>点</small>
                    </span>
                    <small className="plan-purchase-preview__validity">
                      <Clock3 size={11} aria-hidden="true" />
                      {TEXT.pointsValidity}
                    </small>
                  </fieldset>
                </div>

                <button
                  aria-label={action.accessibleLabel}
                  className={`plan-purchase-preview__action${
                    !action.disabled && purchaseActionState === 'hovered'
                      ? ' is-hover-preview'
                      : ''
                  }`}
                  disabled={action.disabled}
                  title={action.title}
                  type="button"
                  onClick={() => onChoosePlan?.(plan.id)}
                >
                  <span>{action.label}</span>
                  {action.disabled ? null : (
                    <ArrowRight size={14} aria-hidden="true" />
                  )}
                </button>

                <ul className="plan-purchase-preview__benefits">
                  {plan.benefits.map((benefit, index) => (
                    <li
                      className={index === 0 ? 'is-primary' : 'is-secondary'}
                      key={benefit}
                    >
                      {index === 0 ? (
                        <Check size={11} aria-hidden="true" />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="plan-purchase-preview__benefit-branch"
                        />
                      )}
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
