// Account card layout comparison story for density and readability selection.
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import freeStarPng from '../assets/premium-icons/free_star.png';
import maxCrownPng from '../assets/premium-icons/max_crown.png';
import proSunPng from '../assets/premium-icons/pro_sun.png';

type PlanTier = 'free' | 'pro' | 'max';

type DemoState = {
  email: string;
  balance: string;
  lastSync: string;
  status: string;
  deviceId: string;
  sessionId: string;
};

const DEMO_STATE: DemoState = {
  email: 'pro@example.com',
  balance: '248.30',
  lastSync: '2 min ago',
  status: 'Authenticated',
  deviceId: 'dev_7f2k',
  sessionId: 'sess_9x31',
};

const PLAN_LABEL: Record<PlanTier, string> = {
  free: 'Free',
  pro: 'Pro',
  max: 'Max',
};

const PLAN_ICON: Record<PlanTier, string> = {
  free: freeStarPng,
  pro: proSunPng,
  max: maxCrownPng,
};

const PLAN_TONE: Record<PlanTier, string> = {
  free: 'text-zinc-100',
  pro: 'text-cyan-100',
  max: 'text-amber-100',
};

const PLAN_GLOW: Record<PlanTier, string> = {
  free: 'drop-shadow-[0_0_10px_rgba(244,244,245,0.45)]',
  pro: 'drop-shadow-[0_0_10px_rgba(103,232,249,0.6)]',
  max: 'drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]',
};

const RootCard = ({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) => {
  return (
    <article
      className={[
        'relative w-[360px] overflow-hidden rounded-xl border border-white/10',
        'bg-zinc-900/82 p-4 shadow-[0_18px_30px_-26px_rgba(0,0,0,0.9)]',
      ].join(' ')}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_10%_-5%,rgba(255,255,255,0.08),transparent_40%)]" />
      <header className="relative z-10 mb-3 border-b border-white/10 pb-3">
        <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
        <p className="mt-1 text-xs text-zinc-400">{subtitle}</p>
      </header>
      <div className="relative z-10">{children}</div>
    </article>
  );
};

const TierBadge = ({ tier }: { tier: PlanTier }) => {
  return (
    <span
      className={[
        'inline-flex items-center rounded-full border border-white/12',
        'bg-zinc-900/75 px-2 py-1 backdrop-blur-[2px]',
      ].join(' ')}
    >
      <img
        alt=""
        aria-hidden
        className={`h-[22px] w-[22px] object-contain ${PLAN_GLOW[tier]}`}
        src={PLAN_ICON[tier]}
      />
      <span
        className={[
          'ml-1 text-[14px] font-semibold leading-none',
          PLAN_TONE[tier],
          PLAN_GLOW[tier],
        ].join(' ')}
      >
        {PLAN_LABEL[tier]}
      </span>
    </span>
  );
};

const SchemeRowCard = ({ tier }: { tier: PlanTier }) => {
  return (
    <RootCard
      title="Scheme A · Apple Row"
      subtitle="一个主指标 + 行式元信息"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-zinc-500">
            Wallet Balance
          </p>
          <p className="mt-1 text-3xl font-semibold leading-none text-zinc-100">
            {DEMO_STATE.balance}
          </p>
        </div>
        <TierBadge tier={tier} />
      </div>
      <dl className="mt-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <dt className="text-zinc-500">Email</dt>
          <dd className="text-zinc-200">{DEMO_STATE.email}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-zinc-500">Status</dt>
          <dd className="text-zinc-200">{DEMO_STATE.status}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-zinc-500">Last Sync</dt>
          <dd className="text-zinc-200">{DEMO_STATE.lastSync}</dd>
        </div>
      </dl>
    </RootCard>
  );
};

const SchemeGridCard = ({ tier }: { tier: PlanTier }) => {
  return (
    <RootCard
      title="Scheme B · Summary + Meta Grid"
      subtitle="摘要在左，元信息 2x2 网格"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-zinc-100">
            {DEMO_STATE.email}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Signed in
          </p>
          <p className="mt-2 text-2xl font-semibold leading-none text-zinc-100">
            {DEMO_STATE.balance}
          </p>
        </div>
        <TierBadge tier={tier} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-zinc-950/35 p-2 ring-1 ring-white/10">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">
            Status
          </p>
          <p className="mt-1 text-zinc-200">{DEMO_STATE.status}</p>
        </div>
        <div className="rounded-lg bg-zinc-950/35 p-2 ring-1 ring-white/10">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">
            Last Sync
          </p>
          <p className="mt-1 text-zinc-200">{DEMO_STATE.lastSync}</p>
        </div>
        <div className="rounded-lg bg-zinc-950/35 p-2 ring-1 ring-white/10">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">
            Device
          </p>
          <p className="mt-1 text-zinc-200">{DEMO_STATE.deviceId}</p>
        </div>
        <div className="rounded-lg bg-zinc-950/35 p-2 ring-1 ring-white/10">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">
            Session
          </p>
          <p className="mt-1 text-zinc-200">{DEMO_STATE.sessionId}</p>
        </div>
      </div>
    </RootCard>
  );
};

const SchemeTimelineCard = ({ tier }: { tier: PlanTier }) => {
  return (
    <RootCard
      title="Scheme C · Status Timeline"
      subtitle="状态流优先，文字块更少"
    >
      <div className="flex items-center justify-between">
        <p className="truncate text-sm font-medium text-zinc-100">
          {DEMO_STATE.email}
        </p>
        <TierBadge tier={tier} />
      </div>
      <ol className="mt-4 space-y-3 text-xs">
        <li className="flex items-start gap-2">
          <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-300" />
          <div>
            <p className="text-zinc-200">Signed in</p>
            <p className="text-zinc-500">Session active</p>
          </div>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1 h-1.5 w-1.5 rounded-full bg-zinc-500" />
          <div>
            <p className="text-zinc-200">Last sync</p>
            <p className="text-zinc-500">{DEMO_STATE.lastSync}</p>
          </div>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1 h-1.5 w-1.5 rounded-full bg-zinc-500" />
          <div>
            <p className="text-zinc-200">Balance</p>
            <p className="text-zinc-500">{DEMO_STATE.balance}</p>
          </div>
        </li>
      </ol>
    </RootCard>
  );
};

const LayoutComparePage = ({ tier }: { tier: PlanTier }) => {
  return (
    <main className="min-h-screen bg-zinc-950 p-6">
      <h2 className="text-sm font-semibold text-zinc-200">
        Account Session Layout Compare
      </h2>
      <p className="mt-1 text-xs text-zinc-500">
        Same data, three layout strategies.
      </p>
      <section className="mt-5 flex flex-wrap gap-4">
        <SchemeRowCard tier={tier} />
        <SchemeGridCard tier={tier} />
        <SchemeTimelineCard tier={tier} />
      </section>
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/AccountSessionCardLayoutCompare',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const CompareFree: Story = {
  render: () => <LayoutComparePage tier="free" />,
};

export const ComparePro: Story = {
  render: () => <LayoutComparePage tier="pro" />,
};

export const CompareMax: Story = {
  render: () => <LayoutComparePage tier="max" />,
};
