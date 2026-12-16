// 中文：在正式设置工作区内预览账户订阅页面；只使用虚构数据，不连接账户或支付服务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CreditCard,
  Crown,
  Gem,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';
import { AuthenticatedPro } from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import { AuthSessionSettingsSection } from 'renderer/features/auth/ui/AuthSessionSettingsSection';
import { WorkspaceStory } from 'renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspace.stories';
import workspace from 'renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspace.stories';
import './desktopSubscriptionPreview.css';

type PreviewScene = 'plans' | 'checkout' | 'renewal' | 'cancelled';
type PlanId = 'free' | 'pro' | 'max';

/** 中文：套餐展示数据仅用于界面原型，数值对照当前套餐目录。 */
interface SubscriptionPlanPreview {
  /** 中文：套餐目录中的稳定标识。 */
  id: PlanId;
  /** 中文：用户可见的套餐名称。 */
  name: string;
  /** 中文：每月订阅价格，单位为人民币。 */
  monthlyPrice: number;
  /** 中文：每个订阅周期发放的点数。 */
  monthlyPoints: number;
  /** 中文：套餐面向用户的简短定位。 */
  summary: string;
  /** 中文：套餐差异化权益，不包含内部计费说明。 */
  features: string[];
}

const PLANS: SubscriptionPlanPreview[] = [
  {
    id: 'free',
    name: '基础',
    monthlyPrice: 99,
    monthlyPoints: 9900,
    summary: '适合轻量练习与日常准备',
    features: ['2 路并发，快速响应', '短期记忆，跟上追问节奏', '轻量面试练习'],
  },
  {
    id: 'pro',
    name: '进阶 Pro',
    monthlyPrice: 268,
    monthlyPoints: 26800,
    summary: '适合连续多轮面试准备',
    features: [
      '4 路并发，高频面试不断档',
      '长期记忆，跨场次调用历史回答',
      '更高的周期额度',
    ],
  },
  {
    id: 'max',
    name: '高级 Max',
    monthlyPrice: 998,
    monthlyPoints: 99800,
    summary: '为重度训练与多任务并行设计',
    features: [
      '6 路并发，复杂问题从容应对',
      '峰值时段优先调度',
      '长期记忆与最高周期额度',
    ],
  },
];

/** 中文：Story 只切换展示场景，不建立订单或改变真实订阅状态。 */
interface DesktopSubscriptionPreviewProps {
  /** 中文：设置页首次展示套餐列表、签约页、续费详情或取消确认。 */
  initialScene?: PreviewScene | 'cancel';
  /** 中文：签约预览时初始选中的套餐。 */
  initialPlanId?: PlanId;
}

const formatPoints = (value: number) => value.toLocaleString('zh-CN');

function DesktopSubscriptionPreview({
  initialScene = 'plans',
  initialPlanId = 'pro',
}: DesktopSubscriptionPreviewProps) {
  const [scene, setScene] = useState<PreviewScene>(
    initialScene === 'cancel' ? 'renewal' : initialScene
  );
  const [isCancelConfirmationOpen, setIsCancelConfirmationOpen] = useState(
    initialScene === 'cancel'
  );
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>(initialPlanId);
  const [authState] = useState<AuthSessionViewState>(
    AuthenticatedPro.args.state
  );
  const selectedPlan =
    PLANS.find(plan => plan.id === selectedPlanId) ?? PLANS[1];

  const accountActions = {
    state: authState,
    onLoginPassword: async () => undefined,
    onRefresh: async () => undefined,
    onLogout: async () => undefined,
  };

  const accountPanel = (
    <div className="desktop-subscription-page">
      <div className="settings-account-details desktop-subscription-existing-account">
        <AuthSessionSettingsSection {...accountActions} />
      </div>

      <section className="desktop-subscription-section" aria-label="套餐与订阅">
        <header className="desktop-subscription-section__heading">
          <div>
            <div className="desktop-subscription-section__title">
              <CreditCard size={17} />
              <h2>套餐与订阅</h2>
            </div>
            <p>管理当前方案，或选择适合你的订阅。</p>
          </div>
          <span className="desktop-subscription-cycle">
            <RefreshCw size={13} /> 每月续费
          </span>
        </header>

        <section className="desktop-subscription-current" aria-label="当前订阅">
          <div className="desktop-subscription-current__icon">
            <Crown size={18} />
          </div>
          <div className="desktop-subscription-current__body">
            <div className="desktop-subscription-current__title">
              <strong>进阶 Pro</strong>
              <span className={scene === 'cancelled' ? 'is-muted' : ''}>
                <i />
                {scene === 'cancelled' ? '已关闭自动续费' : '自动续费已开启'}
              </span>
            </div>
            <p>
              {scene === 'cancelled'
                ? '当前方案和剩余额度可继续使用至 2026 年 12 月 12 日'
                : '下次续费：2026 年 12 月 12 日 · ¥268 / 月'}
            </p>
          </div>
          {scene === 'cancelled' ? (
            <button
              type="button"
              className="desktop-subscription-secondary"
              onClick={() => setScene('plans')}
            >
              查看方案
            </button>
          ) : (
            <button
              type="button"
              className="desktop-subscription-text-action"
              onClick={() => setScene('renewal')}
            >
              管理续费
            </button>
          )}
        </section>

        {scene === 'checkout' ? (
          <CheckoutPreview
            plan={selectedPlan}
            onBack={() => setScene('plans')}
          />
        ) : scene === 'renewal' ? (
          <RenewalDetails
            onBack={() => setScene('plans')}
            onCancel={() => setIsCancelConfirmationOpen(true)}
          />
        ) : (
          <>
            <section
              className="desktop-subscription-plans"
              aria-label="订阅方案"
            >
              {PLANS.map((plan, index) => {
                const current = plan.id === 'pro';
                const featured = plan.id === 'pro';
                return (
                  <article
                    className={`desktop-subscription-plan${featured ? ' is-featured' : ''}`}
                    key={plan.id}
                  >
                    {featured ? (
                      <div className="desktop-subscription-recommend">
                        推荐方案
                      </div>
                    ) : null}
                    <div className="desktop-subscription-plan__top">
                      <div
                        className={`desktop-subscription-plan__glyph glyph-${plan.id}`}
                      >
                        {index === 0 ? (
                          <Sparkles size={17} />
                        ) : index === 1 ? (
                          <BadgeCheck size={17} />
                        ) : (
                          <Gem size={17} />
                        )}
                      </div>
                      {current ? (
                        <span className="desktop-subscription-plan__current">
                          <Check size={12} /> 当前方案
                        </span>
                      ) : null}
                    </div>
                    <h3>{plan.name}</h3>
                    <p className="desktop-subscription-plan__summary">
                      {plan.summary}
                    </p>
                    <div className="desktop-subscription-price">
                      <strong>
                        ¥{plan.monthlyPrice.toLocaleString('zh-CN')}
                      </strong>
                      <span>/ 月</span>
                    </div>
                    <div className="desktop-subscription-points">
                      <span>每月额度</span>
                      <strong>{formatPoints(plan.monthlyPoints)} 点</strong>
                    </div>
                    <ul>
                      {plan.features.map(feature => (
                        <li key={feature}>
                          <Check size={14} /> {feature}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className={
                        current
                          ? 'desktop-subscription-plan__button is-current'
                          : 'desktop-subscription-plan__button'
                      }
                      disabled={current}
                      onClick={() => {
                        setSelectedPlanId(plan.id);
                        setScene('checkout');
                      }}
                    >
                      {current ? '当前使用中' : '选择此方案'}
                      {!current ? <ArrowRight size={15} /> : null}
                    </button>
                  </article>
                );
              })}
            </section>
            <footer className="desktop-subscription-footer">
              <ShieldCheck size={15} />
              <span>续费前可随时取消；取消后，当前周期内的权益仍可使用。</span>
              <button type="button">订阅说明</button>
            </footer>
          </>
        )}

        {isCancelConfirmationOpen ? (
          <div className="desktop-subscription-dialog-backdrop">
            <dialog
              open
              className="desktop-subscription-cancel"
              aria-modal="true"
              aria-labelledby="cancel-title"
            >
              <div className="desktop-subscription-cancel__icon">
                <RefreshCw size={19} />
              </div>
              <h2 id="cancel-title">关闭自动续费？</h2>
              <p>
                关闭后不会再扣款。进阶 Pro 权益和剩余额度仍可使用至{' '}
                <strong>2026 年 12 月 12 日</strong>。
              </p>
              <div className="desktop-subscription-cancel__actions">
                <button
                  type="button"
                  className="desktop-subscription-secondary"
                  onClick={() => setIsCancelConfirmationOpen(false)}
                >
                  继续订阅
                </button>
                <button
                  type="button"
                  className="desktop-subscription-danger"
                  onClick={() => {
                    setScene('cancelled');
                    setIsCancelConfirmationOpen(false);
                  }}
                >
                  确认关闭续费
                </button>
              </div>
            </dialog>
          </div>
        ) : null}
      </section>
    </div>
  );

  return (
    <div className="desktop-subscription-preview">
      <WorkspaceStory
        {...workspace.args}
        initialSectionId="account"
        authPanel={accountPanel}
      />
    </div>
  );
}

function CheckoutPreview({
  plan,
  onBack,
}: {
  /** 中文：当前选中的套餐，不包含真实签约链接。 */
  plan: SubscriptionPlanPreview;
  /** 中文：回到当前设置页中的套餐列表。 */
  onBack: () => void;
}) {
  return (
    <section className="desktop-subscription-checkout">
      <button
        type="button"
        className="desktop-subscription-back"
        onClick={onBack}
      >
        <ArrowLeft size={15} /> 返回套餐
      </button>
      <div className="desktop-subscription-checkout__grid">
        <div className="desktop-subscription-checkout__summary">
          <span className="desktop-subscription-checkout__kicker">
            支付宝周期订阅
          </span>
          <h3>确认订阅 {plan.name}</h3>
          <p>完成支付宝签约后，将按月自动续费。</p>
          <div className="desktop-subscription-order-line">
            <span>订阅方案</span>
            <strong>{plan.name}</strong>
          </div>
          <div className="desktop-subscription-order-line">
            <span>每月额度</span>
            <strong>{formatPoints(plan.monthlyPoints)} 点</strong>
          </div>
          <div className="desktop-subscription-order-total">
            <span>每月应付</span>
            <strong>
              ¥{plan.monthlyPrice.toLocaleString('zh-CN')}
              <small> / 月</small>
            </strong>
          </div>
          <div className="desktop-subscription-secure-note">
            <ShieldCheck size={15} /> 支付与自动续费由支付宝处理
          </div>
        </div>
        <div className="desktop-subscription-checkout__payment">
          <div className="desktop-subscription-qr-frame">
            <QrMark />
            <div className="desktop-subscription-alipay-mark">支</div>
          </div>
          <strong>使用支付宝扫码签约</strong>
          <span>签约完成后会自动更新订阅状态</span>
          <div className="desktop-subscription-waiting">
            <i /> 等待签约确认
          </div>
          <small>二维码为界面示意，不会创建真实订单</small>
        </div>
      </div>
      <div className="desktop-subscription-checkout__terms">
        <span>订阅周期：每月</span>
        <span>·</span>
        <span>可随时关闭自动续费</span>
        <span>·</span>
        <span>关闭后当期权益保留</span>
      </div>
    </section>
  );
}

function RenewalDetails({
  onBack,
  onCancel,
}: {
  /** 中文：在账户页内返回订阅方案，不离开账户设置。 */
  onBack: () => void;
  /** 中文：仅打开关闭自动续费的二次确认。 */
  onCancel: () => void;
}) {
  return (
    <section className="desktop-subscription-renewal" aria-label="续费详情">
      <header className="desktop-subscription-renewal__heading">
        <div>
          <h3>续费详情</h3>
          <p>查看当前周期与自动续费安排。</p>
        </div>
        <button
          type="button"
          className="desktop-subscription-back"
          onClick={onBack}
        >
          <ArrowLeft size={14} /> 返回方案
        </button>
      </header>
      <dl className="desktop-subscription-renewal__rows">
        <div>
          <dt>当前方案</dt>
          <dd>进阶 Pro</dd>
        </div>
        <div>
          <dt>续费金额</dt>
          <dd>¥268 / 月</dd>
        </div>
        <div>
          <dt>下次续费</dt>
          <dd>2026 年 12 月 12 日</dd>
        </div>
        <div>
          <dt>支付方式</dt>
          <dd>支付宝自动续费</dd>
        </div>
      </dl>
      <footer className="desktop-subscription-renewal__footer">
        <span>
          <ShieldCheck size={14} />{' '}
          关闭后，本周期权益和剩余额度仍可使用至到期日。
        </span>
        <button type="button" onClick={onCancel}>
          关闭自动续费
        </button>
      </footer>
    </section>
  );
}

function QrMark() {
  const blocks = [
    '111111100101101111111',
    '100000101011001000001',
    '101110101110101011101',
    '101110100010101011101',
    '101110101101001011101',
    '100000101001101000001',
    '111111101010101111111',
    '000000001111100000000',
    '111010111001011011101',
    '010111001110100100011',
    '101001111001110110101',
    '110100011110001011010',
    '001111100010111100101',
    '000000001101001011100',
    '111111101011101010011',
    '100000100110001101110',
    '101110101101111000101',
    '101110100011001110010',
    '101110101110111001101',
    '100000101001000110011',
    '111111101101110101111',
  ];
  const path = blocks
    .flatMap((row, y) =>
      [...row].flatMap((cell, x) =>
        cell === '1' ? [`M${x} ${y}h1v1h-1z`] : []
      )
    )
    .join('');
  return (
    <svg viewBox="0 0 21 21" role="img" aria-label="支付宝签约二维码示意">
      <path d={path} />
    </svg>
  );
}

const meta = {
  title: 'Experimental/账户与计费/设置页订阅管理',
  component: DesktopSubscriptionPreview,
  decorators: [
    Story => (
      <MemoryRouter initialEntries={['/main/settings']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { layout: 'fullscreen', controls: { disable: true } },
  args: { initialScene: 'plans', initialPlanId: 'pro' },
} satisfies Meta<typeof DesktopSubscriptionPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：在正式设置页工作区中预览账户概览与订阅方案。 */
export const 套餐管理: Story = { name: '设置页 · 套餐管理' };

/** 中文：在账户设置页中预览支付宝签约状态，不发起真实交易。 */
export const 支付宝签约预览: Story = {
  name: '设置页 · 签约预览',
  args: { initialScene: 'checkout', initialPlanId: 'pro' },
};

/** 中文：预览关闭自动续费的二次确认流程。 */
export const 续费详情: Story = {
  name: '设置页 · 管理续费',
  args: { initialScene: 'renewal', initialPlanId: 'pro' },
};

/** 中文：展示从续费详情进入的自动续费关闭二次确认。 */
export const 取消续费确认: Story = {
  name: '设置页 · 取消订阅确认',
  args: { initialScene: 'cancel', initialPlanId: 'pro' },
};
