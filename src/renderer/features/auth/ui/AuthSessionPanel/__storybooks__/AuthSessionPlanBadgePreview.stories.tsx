// High-fidelity visual preview page for paid-user feedback variants.
import type { Meta, StoryObj } from '@storybook/react-vite';

type PlanTier = 'free' | 'pro' | 'max';
type FeedbackMode = 'glass-badge' | 'corner-sash' | 'plan-crest';

type PreviewCardProps = {
  plan: PlanTier;
  mode: FeedbackMode;
  email: string;
};

const PLAN_LABELS: Record<PlanTier, string> = {
  free: 'Free',
  pro: 'Pro',
  max: 'Max',
};

const PLAN_STYLES: Record<
  PlanTier,
  {
    badgeFrame: string;
    badgeText: string;
    sash: string;
    crestFrame: string;
    crestMark: string;
    dot: string;
    rail: string;
  }
> = {
  free: {
    badgeFrame: 'border-zinc-500/60 bg-zinc-800/65',
    badgeText: 'text-zinc-200',
    sash: 'from-zinc-500/60 to-zinc-600/60 text-zinc-100',
    crestFrame: 'border-zinc-500/65 bg-zinc-800/60',
    crestMark: 'bg-zinc-300/80',
    dot: 'bg-zinc-300/70',
    rail: 'from-zinc-300/35 to-transparent',
  },
  pro: {
    badgeFrame: 'border-emerald-300/60 bg-emerald-500/14',
    badgeText: 'text-emerald-100',
    sash: 'from-emerald-300/70 to-teal-300/65 text-emerald-950',
    crestFrame: 'border-emerald-300/65 bg-emerald-500/16',
    crestMark: 'bg-emerald-200/95',
    dot: 'bg-emerald-300/85',
    rail: 'from-emerald-200/45 to-transparent',
  },
  max: {
    badgeFrame: 'border-amber-200/60 bg-amber-300/14',
    badgeText: 'text-amber-100',
    sash: 'from-amber-200/85 to-yellow-200/65 text-amber-950',
    crestFrame: 'border-amber-200/70 bg-amber-300/16',
    crestMark: 'bg-amber-100/95',
    dot: 'bg-amber-200/90',
    rail: 'from-amber-100/50 to-transparent',
  },
};

const PreviewCard = ({ plan, mode, email }: PreviewCardProps) => {
  const style = PLAN_STYLES[plan];
  const planLabel = PLAN_LABELS[plan];

  return (
    <article
      className="relative w-[360px] overflow-hidden rounded-xl border border-white/12 bg-zinc-900/78 p-5 shadow-[0_16px_32px_-26px_rgba(0,0,0,0.85)]"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(255,255,255,0.06),transparent_45%)]" />

      {mode === 'corner-sash' ? (
        <div
          className={[
            'absolute right-2 top-2 z-10 rounded-sm border border-white/15',
            'bg-gradient-to-r px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em]',
            style.sash,
            'shadow-[0_6px_12px_-10px_rgba(0,0,0,0.9)]',
          ].join(' ')}
        >
          {planLabel}
        </div>
      ) : null}

      <header className="relative z-10 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-100">
          Account Session
        </h3>
        {mode === 'glass-badge' ? (
          <span
            className={[
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-1',
              'text-[10px] font-semibold uppercase tracking-wide backdrop-blur-sm',
              style.badgeFrame,
              style.badgeText,
            ].join(' ')}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {planLabel}
          </span>
        ) : null}
        {mode === 'plan-crest' ? (
          <span
            className={[
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-1',
              'text-[10px] font-bold uppercase tracking-[0.08em]',
              style.crestFrame,
              style.badgeText,
            ].join(' ')}
          >
            <span
              className={`h-2 w-2 rounded-full ${style.crestMark} shadow-[0_0_0_1px_rgba(255,255,255,0.45)_inset]`}
            />
            {planLabel}
          </span>
        ) : null}
      </header>

      <p className="relative z-10 mt-2 text-xs text-zinc-400">
        Signed in as {email}
      </p>

      <div className="relative z-10 mt-4 border-t border-white/10 pt-4">
        <div className="rounded-lg bg-zinc-950/25 px-4 py-3 ring-1 ring-white/10">
          <div className={`h-[2px] w-24 rounded-full bg-gradient-to-r ${style.rail}`} />
          <p className="text-[11px] uppercase tracking-wide text-zinc-400">
            Available credits
          </p>
          <p className="mt-1 text-2xl font-semibold text-zinc-100">
            248.30
          </p>
        </div>
      </div>
    </article>
  );
};

type PreviewGridProps = {
  mode: FeedbackMode;
};

const PreviewGrid = ({ mode }: PreviewGridProps) => {
  const modeLabel =
    mode === 'glass-badge'
      ? 'Glass Badge'
      : mode === 'corner-sash'
        ? 'Corner Sash'
        : 'Plan Crest';

  return (
    <main className="min-h-screen bg-zinc-950 p-6">
      <h2 className="mb-4 text-sm font-semibold text-zinc-200">
        Account Session Plan Feedback ({modeLabel})
      </h2>
      <div className="flex flex-wrap gap-4">
        <PreviewCard mode={mode} plan="free" email="free@example.com" />
        <PreviewCard mode={mode} plan="pro" email="pro@example.com" />
        <PreviewCard mode={mode} plan="max" email="max@example.com" />
      </div>
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/AccountSessionPlanFeedback',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const GlassBadgeMode: Story = {
  render: () => <PreviewGrid mode="glass-badge" />,
};

export const CornerSashMode: Story = {
  render: () => <PreviewGrid mode="corner-sash" />,
};

export const PlanCrestMode: Story = {
  render: () => <PreviewGrid mode="plan-crest" />,
};

export const SideBySide: Story = {
  render: () => (
    <main className="min-h-screen space-y-8 bg-zinc-950 p-6">
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-zinc-200">
          Glass Badge
        </h2>
        <div className="flex flex-wrap gap-4">
          <PreviewCard
            mode="glass-badge"
            plan="free"
            email="free@example.com"
          />
          <PreviewCard
            mode="glass-badge"
            plan="pro"
            email="pro@example.com"
          />
          <PreviewCard
            mode="glass-badge"
            plan="max"
            email="max@example.com"
          />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-zinc-200">
          Corner Sash
        </h2>
        <div className="flex flex-wrap gap-4">
          <PreviewCard
            mode="corner-sash"
            plan="free"
            email="free@example.com"
          />
          <PreviewCard
            mode="corner-sash"
            plan="pro"
            email="pro@example.com"
          />
          <PreviewCard
            mode="corner-sash"
            plan="max"
            email="max@example.com"
          />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-zinc-200">
          Plan Crest
        </h2>
        <div className="flex flex-wrap gap-4">
          <PreviewCard
            mode="plan-crest"
            plan="free"
            email="free@example.com"
          />
          <PreviewCard
            mode="plan-crest"
            plan="pro"
            email="pro@example.com"
          />
          <PreviewCard
            mode="plan-crest"
            plan="max"
            email="max@example.com"
          />
        </div>
      </section>
    </main>
  ),
};
