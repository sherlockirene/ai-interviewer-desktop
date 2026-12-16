// Storybook stories for InterviewEmptyGuide — multiple design variants.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Mic, Sparkles, Brain, SquarePen } from 'lucide-react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

// ─── Shared ───────────────────────────────────────────────────────────────────

const FEATURES = [
  { icon: Mic, label: 'Live Transcription' },
  { icon: Sparkles, label: 'Answer Assistance' },
  { icon: Brain, label: 'Memory System' },
] as const;

function SoulOrbLayers() {
  return (
    <>
      <div className="empty-guide-soul-field" />
      <div className="empty-guide-soul-field-scatter" />
      <div className="empty-guide-soul-orbit-ring-a" />
      <div className="empty-guide-soul-orbit-ring-b" />
      <div className="empty-guide-soul-particles" />
      <div className="empty-guide-soul-turbulence" />
      <div className="empty-guide-soul-membrane" />
      <div className="empty-guide-soul-core" />
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <section
      data-style-mode="soul-orb"
      className={[
        'app-drag relative flex w-full flex-1 items-center justify-center',
        'overflow-hidden rounded-xl px-8 py-10',
        UI_SURFACE.surface1,
        UI_SURFACE.ring,
      ].join(' ')}
    >
      {children}
    </section>
  );
}

// ─── Variant A: Minimal Emerald ───────────────────────────────────────────────

function VariantA() {
  return (
    <Shell>
      <div className="app-no-drag relative z-10 flex max-w-3xl translate-y-4 flex-col items-center text-center">
        <div className="empty-guide-title-anchor">
          <SoulOrbLayers />
          <h1 className={`relative z-10 select-text text-[32px] font-semibold tracking-tight ${UI_SURFACE.textPrimary}`}>
            Start a high-quality interview.
          </h1>
        </div>
        <div className="mt-4 flex items-center gap-2">
          {FEATURES.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium bg-zinc-800/60 text-zinc-400 ring-1 ring-white/8"
            >
              <Icon size={12} className="text-emerald-400/80" aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
        <div className="mt-6">
          <button
            className={[
              'flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold',
              'bg-emerald-500 text-white transition-all duration-150',
              'hover:bg-emerald-400 hover:shadow-[0_8px_24px_-12px_rgba(16,185,129,0.45)]',
              'active:bg-emerald-600 active:scale-[0.97]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900',
            ].join(' ')}
          >
            <SquarePen size={16} aria-hidden="true" />
            New Interview Session
          </button>
        </div>
        <p className="mt-3 text-[11px] text-zinc-500">or press ⌘+N to start quickly</p>
      </div>
    </Shell>
  );
}

// ─── Variant B: Ghost Button + Accent Underline ──────────────────────────────

function VariantB() {
  return (
    <Shell>
      <div className="app-no-drag relative z-10 flex max-w-3xl translate-y-4 flex-col items-center text-center">
        <div className="empty-guide-title-anchor">
          <SoulOrbLayers />
          <h1 className={`relative z-10 select-text text-[32px] font-semibold tracking-tight ${UI_SURFACE.textPrimary}`}>
            Start a high-quality interview.
          </h1>
          <p className="mt-3 select-text text-[13px] text-zinc-400/90">
            Live transcription · Answer assistance · Memory system
          </p>
        </div>
        <div className="mt-6">
          <button
            className={[
              'group flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium',
              'border border-white/10 bg-zinc-800/50 text-zinc-200 transition-all duration-150',
              'hover:border-emerald-400/30 hover:bg-zinc-800/80 hover:text-zinc-100',
              'active:bg-zinc-700/70 active:scale-[0.97]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900',
            ].join(' ')}
          >
            <SquarePen size={15} className="text-zinc-400 transition-colors group-hover:text-emerald-400" aria-hidden="true" />
            New Interview Session
          </button>
        </div>
        <p className="mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
          or press
          <kbd className="inline-flex items-center gap-0.5 rounded border border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ⌘N
          </kbd>
        </p>
      </div>
    </Shell>
  );
}

// ─── Variant C: Card Style with Feature List ─────────────────────────────────

function VariantC() {
  return (
    <Shell>
      <div className="app-no-drag relative z-10 flex max-w-md translate-y-4 flex-col items-center text-center">
        <div className="empty-guide-title-anchor">
          <SoulOrbLayers />
          <h1 className={`relative z-10 select-text text-[28px] font-semibold tracking-tight ${UI_SURFACE.textPrimary}`}>
            Start a high-quality interview.
          </h1>
        </div>
        <div className="mt-5 w-full max-w-xs space-y-2">
          {FEATURES.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-lg bg-zinc-800/40 px-3 py-2 ring-1 ring-white/5"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10">
                <Icon size={14} className="text-emerald-400" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-zinc-300">{label}</span>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <button
            className={[
              'flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold',
              'bg-emerald-500 text-white transition-all duration-150',
              'hover:bg-emerald-400 hover:shadow-[0_8px_24px_-12px_rgba(16,185,129,0.45)]',
              'active:bg-emerald-600 active:scale-[0.97]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900',
            ].join(' ')}
          >
            <SquarePen size={16} aria-hidden="true" />
            New Interview Session
          </button>
        </div>
        <p className="mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
          or press
          <kbd className="inline-flex items-center gap-0.5 rounded border border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ⌘N
          </kbd>
        </p>
      </div>
    </Shell>
  );
}

// ─── Variant D: Gradient Accent + Pill CTA ───────────────────────────────────

function VariantD() {
  return (
    <Shell>
      <div className="app-no-drag relative z-10 flex max-w-3xl translate-y-4 flex-col items-center text-center">
        <div className="empty-guide-title-anchor">
          <SoulOrbLayers />
          <h1 className={`relative z-10 select-text text-[32px] font-semibold tracking-tight ${UI_SURFACE.textPrimary}`}>
            Start a high-quality interview.
          </h1>
          <p className="mt-3 select-text text-[13px] text-zinc-400/90">
            Live transcription · Answer assistance · Memory system
          </p>
        </div>
        <div className="mt-6 flex items-center gap-3">
          <button
            className={[
              'flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold',
              'bg-gradient-to-r from-emerald-500 to-teal-400 text-white transition-all duration-150',
              'hover:from-emerald-400 hover:to-teal-300 hover:shadow-[0_8px_28px_-12px_rgba(16,185,129,0.5)]',
              'active:from-emerald-600 active:to-teal-500 active:scale-[0.97]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900',
            ].join(' ')}
          >
            <SquarePen size={15} aria-hidden="true" />
            New Interview Session
          </button>
          <span className="text-[11px] text-zinc-500">or ⌘+N</span>
        </div>
      </div>
    </Shell>
  );
}

// ─── Storybook Config ────────────────────────────────────────────────────────

const meta = {
  title: 'Renderer/Components/InterviewEmptyGuide/DesignVariants',
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-8">
        <div className="h-[480px] w-full max-w-[860px]">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const A_MinimalEmerald: Story = {
  name: 'A — Minimal Emerald',
  render: () => <VariantA />,
};

export const B_GhostButton: Story = {
  name: 'B — Ghost Button + Kbd',
  render: () => <VariantB />,
};

export const C_CardFeatures: Story = {
  name: 'C — Card Feature List',
  render: () => <VariantC />,
};

export const D_GradientPill: Story = {
  name: 'D — Gradient Pill CTA',
  render: () => <VariantD />,
};
