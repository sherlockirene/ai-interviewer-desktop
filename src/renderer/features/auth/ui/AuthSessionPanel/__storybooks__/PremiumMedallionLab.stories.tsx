// Multi-variant premium identity medallion lab for visual comparison.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import freeStarPng from '../assets/premium-icons/free_star.png';
import proSunPng from '../assets/premium-icons/pro_sun.png';
import maxCrownPng from '../assets/premium-icons/max_crown.png';

type PlanTier = 'free' | 'pro' | 'max';
type Variant = 'etched-seal' | 'holo-chip' | 'obsidian-tab' | 'crown-ribbon';

type TierStyle = {
  text: string;
  sub: string;
  ring: string;
  plate: string;
  glow: string;
};

const TIER_LABEL: Record<PlanTier, string> = {
  free: 'Free',
  pro: 'Pro',
  max: 'Max',
};

const TIER_STYLE: Record<PlanTier, TierStyle> = {
  free: {
    text: 'text-zinc-200',
    sub: 'text-zinc-400/80',
    ring: 'ring-zinc-500/50',
    plate: 'from-zinc-700/85 via-zinc-800/62 to-zinc-900/85',
    glow: 'from-transparent via-zinc-200/20 to-transparent',
  },
  pro: {
    text: 'text-cyan-50',
    sub: 'text-cyan-100/80',
    ring: 'ring-cyan-300/55',
    plate: 'from-cyan-400/45 via-teal-300/22 to-zinc-900/88',
    glow: 'from-transparent via-cyan-100/34 to-transparent',
  },
  max: {
    text: 'text-amber-50',
    sub: 'text-amber-100/78',
    ring: 'ring-[#e3c27a]/58',
    plate: 'from-[#8c6b2e]/75 via-[#c8a25a]/36 to-[#2a2419]/92',
    glow: 'from-transparent via-[#f0d9a0]/34 to-transparent',
  },
};

const VARIANT_TITLE: Record<Variant, string> = {
  'etched-seal': 'A. Etched Seal',
  'holo-chip': 'B. Holo Chip',
  'obsidian-tab': 'C. Obsidian Tab',
  'crown-ribbon': 'D. Crown Ribbon',
};

const TIER_ICONS = {
  a: {
    free: freeStarPng,
    pro: proSunPng,
    max: maxCrownPng,
  },
  b: {
    free: freeStarPng,
    pro: proSunPng,
    max: maxCrownPng,
  },
} as const;

const buildVariantClass = (variant: Variant): string => {
  if (variant === 'etched-seal') {
    return 'rounded-full border bg-black/25 px-3 py-1.5';
  }
  if (variant === 'holo-chip') {
    return 'rounded-md border bg-black/30 px-2.5 py-1.5';
  }
  if (variant === 'obsidian-tab') {
    return 'rounded-sm border bg-black/36 px-2.5 py-1.5';
  }
  return 'rounded-sm border bg-black/18 px-2.5 py-1.5';
};

const Medallion = ({
  tier,
  variant,
  textSizePx = 13,
  fontWeight = 800,
  iconSizePx = 16,
  gapPx = 6,
}: {
  tier: PlanTier;
  variant: Variant;
  textSizePx?: number;
  fontWeight?: number;
  iconSizePx?: number;
  gapPx?: number;
}) => {
  const token = TIER_STYLE[tier];
  const iconSet = variant === 'etched-seal' || variant === 'holo-chip' ? 'a' : 'b';
  const iconSrc = TIER_ICONS[iconSet][tier];
  return (
      <span
        className={[
          'relative inline-flex items-center overflow-hidden ring-1',
        buildVariantClass(variant),
        token.ring,
        `bg-gradient-to-r ${token.plate}`,
        ].join(' ')}
        style={{ columnGap: `${gapPx}px` }}
      >
      <span
        className={[
          'brand-sweep pointer-events-none absolute -left-8 -top-2 h-8 w-8',
          `bg-gradient-to-r ${token.glow}`,
        ].join(' ')}
      />
      <span className="relative overflow-hidden rounded-[4px]">
        <img
          src={iconSrc}
          alt=""
          aria-hidden
          className="object-cover"
          style={{
            width: `${iconSizePx}px`,
            height: `${iconSizePx}px`,
          }}
        />
      </span>
      <span
        className={`relative tracking-[0.04em] ${token.text}`}
        style={{
          fontSize: `${textSizePx}px`,
          fontWeight,
        }}
      >
        {TIER_LABEL[tier]}
      </span>
    </span>
  );
};

const RawBadge = ({
  tier,
  variant,
  textClass = 'text-[20px] font-black tracking-[0.02em]',
  textSizePx = 20,
  fontWeight = 900,
  iconSizePx = 24,
  gapPx = 8,
}: {
  tier: PlanTier;
  variant: Variant;
  textClass?: string;
  textSizePx?: number;
  fontWeight?: number;
  iconSizePx?: number;
  gapPx?: number;
}) => {
  const token = TIER_STYLE[tier];
  const iconSet = variant === 'etched-seal' || variant === 'holo-chip' ? 'a' : 'b';
  const iconSrc = TIER_ICONS[iconSet][tier];
  return (
    <span
      className="relative inline-flex items-center px-1 py-1"
      style={{ columnGap: `${gapPx}px` }}
    >
      <span className="relative overflow-hidden rounded-md">
        <img
          src={iconSrc}
          alt=""
          aria-hidden
          className="object-cover"
          style={{
            width: `${iconSizePx}px`,
            height: `${iconSizePx}px`,
          }}
        />
      </span>
      <span
        className={[
          `relative leading-none ${textClass}`,
          token.text,
          'drop-shadow-[0_0_10px_rgba(255,255,255,0.24)]',
        ].join(' ')}
        style={{
          fontSize: `${textSizePx}px`,
          fontWeight,
        }}
      >
        {TIER_LABEL[tier]}
      </span>
    </span>
  );
};

const PureMedallion = ({
  tier,
  variant,
}: {
  tier: PlanTier;
  variant: Variant;
}) => {
  const token = TIER_STYLE[tier];
  const iconSet = variant === 'etched-seal' || variant === 'holo-chip' ? 'a' : 'b';
  const iconSrc = TIER_ICONS[iconSet][tier];
  return (
    <span
      className={[
        'relative inline-flex items-center gap-2 overflow-hidden ring-1',
        buildVariantClass(variant),
        token.ring,
        `bg-gradient-to-r ${token.plate}`,
        'px-4 py-2',
      ].join(' ')}
    >
      <span
        className={[
          'brand-sweep pointer-events-none absolute -left-10 -top-3 h-10 w-10',
          `bg-gradient-to-r ${token.glow}`,
        ].join(' ')}
      />
      <span className="relative overflow-hidden rounded-md">
        <img
          src={iconSrc}
          alt=""
          aria-hidden
          className="h-7 w-7 object-cover"
        />
      </span>
      <span
        className={[
          'relative text-[22px] font-black leading-none tracking-[0.02em]',
          token.text,
          'drop-shadow-[0_0_10px_rgba(255,255,255,0.22)]',
        ].join(' ')}
      >
        {TIER_LABEL[tier]}
      </span>
    </span>
  );
};

const Card = ({
  tier,
  variant,
  email,
}: {
  tier: PlanTier;
  variant: Variant;
  email: string;
}) => {
  const token = TIER_STYLE[tier];
  return (
    <article className="relative w-[360px] overflow-hidden rounded-xl border border-white/12 bg-zinc-900/82 p-5 shadow-[0_20px_34px_-28px_rgba(0,0,0,0.9)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_-10%,rgba(255,255,255,0.08),transparent_45%)]" />
      <header className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-zinc-100">
            Account Session
          </h3>
          <p className="mt-1 truncate text-xs text-zinc-400">{email}</p>
        </div>
        <Medallion tier={tier} variant={variant} />
      </header>
      <div className="relative z-10 mt-4 rounded-lg border border-white/10 bg-zinc-950/26 px-4 py-3">
        <p className="text-[11px] uppercase tracking-wide text-zinc-400">
          User Tier
        </p>
        <p className={`mt-1 text-sm font-medium ${token.sub}`}>{TIER_LABEL[tier]}</p>
      </div>
    </article>
  );
};

const VariantSection = ({ variant }: { variant: Variant }) => {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-zinc-200">{VARIANT_TITLE[variant]}</h2>
      <div className="flex flex-wrap gap-4">
        <Card variant={variant} tier="free" email="free@example.com" />
        <Card variant={variant} tier="pro" email="pro@example.com" />
        <Card variant={variant} tier="max" email="max@example.com" />
      </div>
    </section>
  );
};

const Lab = () => {
  return (
    <main className="min-h-screen space-y-8 bg-zinc-950 p-8">
      <style>
        {`
          @keyframes brand-sweep-once {
            0% { transform: translateX(-30px) skewX(-15deg); opacity: 0; }
            25% { opacity: 1; }
            100% { transform: translateX(160px) skewX(-15deg); opacity: 0; }
          }
          .brand-sweep {
            animation: brand-sweep-once 560ms ease-out 1;
          }
          @media (prefers-reduced-motion: reduce) {
            .brand-sweep { animation: none; opacity: 0; }
          }
        `}
      </style>
      <div>
        <h1 className="text-base font-semibold text-zinc-100">
          Premium Identity Lab
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          Compare multiple premium badge systems without changing app structure.
        </p>
      </div>
      <VariantSection variant="etched-seal" />
      <VariantSection variant="holo-chip" />
      <VariantSection variant="obsidian-tab" />
      <VariantSection variant="crown-ribbon" />
    </main>
  );
};

const PureCompareLab = () => {
  return (
    <main className="min-h-screen space-y-8 bg-zinc-950 p-8">
      <style>
        {`
          @keyframes brand-sweep-once {
            0% { transform: translateX(-30px) skewX(-15deg); opacity: 0; }
            25% { opacity: 1; }
            100% { transform: translateX(160px) skewX(-15deg); opacity: 0; }
          }
          .brand-sweep {
            animation: brand-sweep-once 560ms ease-out 1;
          }
          @media (prefers-reduced-motion: reduce) {
            .brand-sweep { animation: none; opacity: 0; }
          }
        `}
      </style>
      <div>
        <h1 className="text-base font-semibold text-zinc-100">
          Icon + Text Only Comparison
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          No outer cards, only premium mark units for direct visual comparison.
        </p>
      </div>
      {(
        ['etched-seal', 'holo-chip', 'obsidian-tab', 'crown-ribbon'] as Variant[]
      ).map(variant => (
        <section key={variant} className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200">
            {VARIANT_TITLE[variant]}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <PureMedallion tier="free" variant={variant} />
            <PureMedallion tier="pro" variant={variant} />
            <PureMedallion tier="max" variant={variant} />
          </div>
        </section>
      ))}
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/PremiumMedallionLab',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const MultiVariants: Story = {
  render: () => <Lab />,
};

export const IconTextOnlyCompare: Story = {
  render: () => <PureCompareLab />,
};

const InCardCompare = () => {
  const variant: Variant = 'etched-seal';
  const renderCard = (tier: PlanTier, mode: 'capsule' | 'raw') => {
    const token = TIER_STYLE[tier];
    return (
      <article className="relative w-[360px] overflow-hidden rounded-xl border border-white/12 bg-zinc-900/82 p-5 shadow-[0_20px_34px_-28px_rgba(0,0,0,0.9)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_-10%,rgba(255,255,255,0.08),transparent_45%)]" />
        <header className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-100">
              Account Session
            </h3>
            <p className="mt-1 truncate text-xs text-zinc-400">
              {tier}@example.com
            </p>
          </div>
          {mode === 'capsule' ? (
            <Medallion tier={tier} variant={variant} />
          ) : (
            <RawBadge tier={tier} variant={variant} />
          )}
        </header>
        <div className="relative z-10 mt-4 rounded-lg border border-white/10 bg-zinc-950/26 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-zinc-400">
            User Tier
          </p>
          <p className={`mt-1 text-sm font-medium ${token.sub}`}>
            {TIER_LABEL[tier]}
          </p>
        </div>
      </article>
    );
  };

  return (
    <main className="min-h-screen space-y-6 bg-zinc-950 p-8">
      <style>
        {`
          @keyframes brand-sweep-once {
            0% { transform: translateX(-30px) skewX(-15deg); opacity: 0; }
            25% { opacity: 1; }
            100% { transform: translateX(160px) skewX(-15deg); opacity: 0; }
          }
          .brand-sweep {
            animation: brand-sweep-once 560ms ease-out 1;
          }
          @media (prefers-reduced-motion: reduce) {
            .brand-sweep { animation: none; opacity: 0; }
          }
        `}
      </style>
      <div>
        <h1 className="text-base font-semibold text-zinc-100">
          In-Card Compare: Capsule vs Icon+Text
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          Same Account Session card, badge at top-right, side-by-side comparison.
        </p>
      </div>
      {(['free', 'pro', 'max'] as PlanTier[]).map(tier => (
        <section key={tier} className="space-y-2">
          <h2 className="text-sm font-semibold text-zinc-200">
            {TIER_LABEL[tier]}
          </h2>
          <div className="flex flex-wrap gap-4">
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">Capsule</p>
              {renderCard(tier, 'capsule')}
            </div>
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">Icon + Text (No Capsule)</p>
              {renderCard(tier, 'raw')}
            </div>
          </div>
        </section>
      ))}
    </main>
  );
};

export const InCardCapsuleVsRawCompare: Story = {
  render: () => <InCardCompare />,
};

const InCardRawTypographyCompareView = () => {
  const variant: Variant = 'etched-seal';
  const [textSizePx, setTextSizePx] = useState(20);
  const [fontWeight, setFontWeight] = useState(900);
  const [iconSizePx, setIconSizePx] = useState(24);
  const [gapPx, setGapPx] = useState(8);

  const renderRawCard = (
    tier: PlanTier,
  ) => {
    const token = TIER_STYLE[tier];
    return (
      <article className="relative w-[360px] overflow-hidden rounded-xl border border-white/12 bg-zinc-900/82 p-5 shadow-[0_20px_34px_-28px_rgba(0,0,0,0.9)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_-10%,rgba(255,255,255,0.08),transparent_45%)]" />
        <header className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-100">
              Account Session
            </h3>
            <p className="mt-1 truncate text-xs text-zinc-400">
              {tier}@example.com
            </p>
          </div>
          <RawBadge
            tier={tier}
            variant={variant}
            textClass="tracking-[0.02em]"
            textSizePx={textSizePx}
            fontWeight={fontWeight}
            iconSizePx={iconSizePx}
            gapPx={gapPx}
          />
        </header>
        <div className="relative z-10 mt-4 rounded-lg border border-white/10 bg-zinc-950/26 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-zinc-400">
            Live controls
          </p>
          <p className={`mt-1 text-sm font-medium ${token.sub}`}>
            {`size ${textSizePx}px · weight ${fontWeight} · icon ${iconSizePx}px · gap ${gapPx}px`}
          </p>
        </div>
      </article>
    );
  };

  const renderCapsuleCard = (
    tier: PlanTier,
  ) => {
    const token = TIER_STYLE[tier];
    return (
      <article className="relative w-[360px] overflow-hidden rounded-xl border border-white/12 bg-zinc-900/82 p-5 shadow-[0_20px_34px_-28px_rgba(0,0,0,0.9)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_-10%,rgba(255,255,255,0.08),transparent_45%)]" />
        <header className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-100">
              Account Session
            </h3>
            <p className="mt-1 truncate text-xs text-zinc-400">
              {tier}@example.com
            </p>
          </div>
          <Medallion
            tier={tier}
            variant={variant}
            textSizePx={textSizePx}
            fontWeight={fontWeight}
            iconSizePx={iconSizePx}
            gapPx={gapPx}
          />
        </header>
        <div className="relative z-10 mt-4 rounded-lg border border-white/10 bg-zinc-950/26 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-zinc-400">
            Live controls
          </p>
          <p className={`mt-1 text-sm font-medium ${token.sub}`}>
            {`size ${textSizePx}px · weight ${fontWeight} · icon ${iconSizePx}px · gap ${gapPx}px`}
          </p>
        </div>
      </article>
    );
  };

  return (
    <main className="min-h-screen space-y-6 bg-zinc-950 p-8">
      <div>
        <h1 className="text-base font-semibold text-zinc-100">
          In-Card Raw Badge Typography Compare
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          No-capsule badge only. Use sliders to tune size/weight/icon globally.
        </p>
      </div>
      <section className="rounded-lg border border-white/10 bg-zinc-900/55 p-4">
        <div className="grid gap-4 md:grid-cols-4">
          <label className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Text size</span>
              <span>{textSizePx}px</span>
            </div>
            <input
              type="range"
              min={14}
              max={34}
              step={1}
              value={textSizePx}
              onChange={event => setTextSizePx(Number(event.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Font weight</span>
              <span>{fontWeight}</span>
            </div>
            <input
              type="range"
              min={500}
              max={900}
              step={100}
              value={fontWeight}
              onChange={event => setFontWeight(Number(event.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Icon size</span>
              <span>{iconSizePx}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={40}
              step={1}
              value={iconSizePx}
              onChange={event => setIconSizePx(Number(event.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Icon/Text gap</span>
              <span>{gapPx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={gapPx}
              onChange={event => setGapPx(Number(event.target.value))}
              className="w-full"
            />
          </label>
        </div>
      </section>
      {(['free', 'pro', 'max'] as PlanTier[]).map(tier => (
        <section key={tier} className="space-y-2">
          <h2 className="text-sm font-semibold text-zinc-200">
            {TIER_LABEL[tier]}
          </h2>
          <div className="flex flex-wrap gap-4">
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">Icon + Text (No Capsule)</p>
              {renderRawCard(tier)}
            </div>
            <div className="space-y-2">
              <p className="text-xs text-zinc-400">Capsule</p>
              {renderCapsuleCard(tier)}
            </div>
          </div>
        </section>
      ))}
    </main>
  );
};

export const InCardRawTypographyCompare: Story = {
  render: () => <InCardRawTypographyCompareView />,
};
