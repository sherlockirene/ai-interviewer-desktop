// Realistic Scheme A preview page for account session in settings context.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import freeStarPng from '../assets/premium-icons/free_star.png';
import maxCrownPng from '../assets/premium-icons/max_crown.png';
import proSunPng from '../assets/premium-icons/pro_sun.png';

type PlanTier = 'free' | 'pro' | 'max';
type CardState = 'anonymous' | 'authenticated' | 'refreshing' | 'error';

const TEXT = {
  pageTitle: 'Settings · Account Session',
  pageDescription:
    'Realistic preview for Scheme A in settings context.',
  cardTitle: 'Account Session',
  signedInPrefix: 'Signed in as',
  anonymousSubtitle: 'Sign in to enable desktop session sync.',
  walletLabel: 'Wallet Balance',
  statusLabel: 'Status',
  lastSyncLabel: 'Last Sync',
  sessionLabel: 'Session',
  deviceLabel: 'Device',
  signedIn: 'Authenticated',
  refreshing: 'Refreshing',
  sessionActive: 'Active',
  sessionExpired: 'Expired',
  lastSyncValue: '2 min ago',
  deviceValue: 'device_7f2k',
  sessionValue: 'session_9x31',
  refresh: 'Refresh',
  signOut: 'Sign out',
  signIn: 'Sign in',
  switchAccount: 'Switch account',
  errorPrefix: 'Error',
  errorCode: 'token_invalid',
} as const;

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

const PLAN_TEXT: Record<PlanTier, string> = {
  free: 'text-zinc-100',
  pro: 'text-cyan-100',
  max: 'text-amber-100',
};

const PLAN_GLOW: Record<PlanTier, string> = {
  free: 'drop-shadow-[0_0_10px_rgba(244,244,245,0.45)]',
  pro: 'drop-shadow-[0_0_10px_rgba(103,232,249,0.62)]',
  max: 'drop-shadow-[0_0_10px_rgba(251,191,36,0.72)]',
};

const Badge = ({ tier }: { tier: PlanTier }) => {
  return (
    <span
      className={[
        'inline-flex items-center rounded-full border border-white/12',
        'bg-zinc-900/78 px-2 py-1 backdrop-blur-[2px]',
      ].join(' ')}
    >
      <img
        alt=""
        aria-hidden
        className={`h-[30px] w-[30px] object-contain ${PLAN_GLOW[tier]}`}
        src={PLAN_ICON[tier]}
      />
      <span
        className={[
          'ml-[1px] text-[20px] font-semibold leading-none',
          PLAN_TEXT[tier],
          PLAN_GLOW[tier],
        ].join(' ')}
      >
        {PLAN_LABEL[tier]}
      </span>
    </span>
  );
};

const SegmentButton = ({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'rounded-md border px-2 py-1 text-xs transition-colors',
        active
          ? 'border-zinc-300/50 bg-zinc-700/60 text-zinc-100'
          : 'border-white/10 bg-zinc-900/45 text-zinc-400',
      ].join(' ')}
    >
      {label}
    </button>
  );
};

const ACard = ({
  tier,
  state,
}: {
  tier: PlanTier;
  state: CardState;
}) => {
  const isAnonymous = state === 'anonymous';
  const isError = state === 'error';
  const statusValue =
    state === 'refreshing'
      ? TEXT.refreshing
      : isError
        ? TEXT.sessionExpired
        : TEXT.signedIn;

  return (
    <article
      className={[
        'relative w-[420px] overflow-hidden rounded-xl border border-white/10',
        'bg-zinc-900/84 p-4 shadow-[0_18px_30px_-26px_rgba(0,0,0,0.9)]',
      ].join(' ')}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_-8%,rgba(255,255,255,0.08),transparent_46%)]" />

      <header className="relative z-10 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-zinc-100">
            {TEXT.cardTitle}
          </h3>
          <p className="mt-1 truncate text-xs text-zinc-400">
            {isAnonymous
              ? TEXT.anonymousSubtitle
              : `${TEXT.signedInPrefix} pro@example.com`}
          </p>
        </div>
        {!isAnonymous ? <Badge tier={tier} /> : null}
      </header>

      {isError ? (
        <p className="mt-3 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-xs text-rose-100">
          {`${TEXT.errorPrefix}: ${TEXT.errorCode}`}
        </p>
      ) : null}

      {isAnonymous ? (
        <div className="mt-4 space-y-2">
          <input
            readOnly
            value="demo@example.com"
            className="h-9 w-full rounded-lg border border-white/10 bg-zinc-950/45 px-3 text-sm text-zinc-200"
          />
          <input
            readOnly
            value="••••••••"
            className="h-9 w-full rounded-lg border border-white/10 bg-zinc-950/45 px-3 text-sm text-zinc-200"
          />
          <button
            type="button"
            className="mt-1 h-9 w-full rounded-lg border border-cyan-300/25 bg-cyan-400/10 text-sm font-medium text-cyan-100"
          >
            {TEXT.signIn}
          </button>
        </div>
      ) : (
        <>
          <section className="mt-4">
            <p className="text-[11px] uppercase tracking-wide text-zinc-500">
              {TEXT.walletLabel}
            </p>
            <p className="mt-1 text-[34px] font-semibold leading-none text-zinc-100">
              248.30
            </p>
          </section>

          <dl className="mt-4 divide-y divide-white/8 border-y border-white/8 text-xs">
            <div className="flex h-9 items-center justify-between">
              <dt className="text-zinc-500">{TEXT.statusLabel}</dt>
              <dd className="text-zinc-200">{statusValue}</dd>
            </div>
            <div className="flex h-9 items-center justify-between">
              <dt className="text-zinc-500">{TEXT.lastSyncLabel}</dt>
              <dd className="text-zinc-200">{TEXT.lastSyncValue}</dd>
            </div>
            <div className="flex h-9 items-center justify-between">
              <dt className="text-zinc-500">{TEXT.sessionLabel}</dt>
              <dd className="text-zinc-200">{TEXT.sessionActive}</dd>
            </div>
            <div className="flex h-9 items-center justify-between">
              <dt className="text-zinc-500">{TEXT.deviceLabel}</dt>
              <dd className="text-zinc-200">{TEXT.deviceValue}</dd>
            </div>
          </dl>

          <footer className="mt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              className="h-8 rounded-md border border-white/12 bg-zinc-800/45 px-3 text-xs text-zinc-200"
            >
              {TEXT.refresh}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="h-8 rounded-md border border-white/12 bg-zinc-800/45 px-3 text-xs text-zinc-300"
              >
                {TEXT.switchAccount}
              </button>
              <button
                type="button"
                className="h-8 rounded-md border border-rose-400/25 bg-rose-500/8 px-3 text-xs text-rose-100"
              >
                {TEXT.signOut}
              </button>
            </div>
          </footer>
        </>
      )}
    </article>
  );
};

const RealisticPage = () => {
  const [tier, setTier] = useState<PlanTier>('pro');
  const [state, setState] = useState<CardState>('authenticated');

  return (
    <main className="min-h-screen bg-zinc-950 p-6">
      <h2 className="text-sm font-semibold text-zinc-200">{TEXT.pageTitle}</h2>
      <p className="mt-1 text-xs text-zinc-500">{TEXT.pageDescription}</p>

      <section className="mt-4 flex flex-wrap items-center gap-2">
        <SegmentButton
          active={state === 'anonymous'}
          onClick={() => setState('anonymous')}
          label="Anonymous"
        />
        <SegmentButton
          active={state === 'authenticated'}
          onClick={() => setState('authenticated')}
          label="Authenticated"
        />
        <SegmentButton
          active={state === 'refreshing'}
          onClick={() => setState('refreshing')}
          label="Refreshing"
        />
        <SegmentButton
          active={state === 'error'}
          onClick={() => setState('error')}
          label="Error"
        />
        <span className="mx-1 h-4 w-px bg-white/15" />
        <SegmentButton
          active={tier === 'free'}
          onClick={() => setTier('free')}
          label="Free"
        />
        <SegmentButton
          active={tier === 'pro'}
          onClick={() => setTier('pro')}
          label="Pro"
        />
        <SegmentButton
          active={tier === 'max'}
          onClick={() => setTier('max')}
          label="Max"
        />
      </section>

      <section className="mt-5">
        <ACard tier={tier} state={state} />
      </section>
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/AccountSessionSchemeARealistic',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Interactive: Story = {
  render: () => <RealisticPage />,
};
