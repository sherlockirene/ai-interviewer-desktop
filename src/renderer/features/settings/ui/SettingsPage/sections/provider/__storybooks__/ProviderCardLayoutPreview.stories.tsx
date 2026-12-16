// Preview layouts for a cleaner Provider Settings card structure.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

type ProviderDomain = {
  name: string;
  activeProvider: string;
  source: 'server' | 'byok';
  health: 'healthy' | 'warning' | 'error';
};

const DOMAINS: ProviderDomain[] = [
  {
    name: 'AI',
    activeProvider: 'OpenAI',
    source: 'server',
    health: 'healthy',
  },
  {
    name: 'Embedding',
    activeProvider: 'Voyage',
    source: 'byok',
    health: 'healthy',
  },
  {
    name: 'STT',
    activeProvider: 'Whisper',
    source: 'server',
    health: 'warning',
  },
];

const HEALTH_TONE: Record<ProviderDomain['health'], string> = {
  healthy: 'bg-emerald-300/80',
  warning: 'bg-amber-300/85',
  error: 'bg-rose-300/85',
};

const Header = () => {
  return (
    <header className="space-y-1">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-300">
        Provider Settings
      </h2>
      <p className="text-xs text-zinc-500">
        Select active providers and manage BYOK keys.
      </p>
    </header>
  );
};

const ProfileRow = () => {
  return (
    <section className="border-t border-white/8 pt-3">
      <p className="mb-2 text-[11px] uppercase tracking-wide text-zinc-500">
        Active Profile
      </p>
      <div className="flex items-center gap-2">
        <select className="h-8 min-w-0 flex-1 rounded-md border border-white/10 bg-zinc-900/65 px-2 text-xs text-zinc-200">
          <option>default</option>
          <option>work</option>
          <option>sandbox</option>
        </select>
        <button
          type="button"
          className="h-8 rounded-md border border-white/10 bg-zinc-900/55 px-3 text-xs text-zinc-300"
        >
          Manage
        </button>
      </div>
    </section>
  );
};

const DomainRow = ({ domain }: { domain: ProviderDomain }) => {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-zinc-200">{domain.name}</p>
        <p className="mt-0.5 text-[11px] text-zinc-500">
          {domain.activeProvider} · {domain.source}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span
          className={`h-1.5 w-1.5 rounded-full ${HEALTH_TONE[domain.health]}`}
        />
        <button
          type="button"
          className="h-7 rounded-md border border-white/10 bg-zinc-900/45 px-2.5 text-[11px] text-zinc-300"
        >
          Change
        </button>
      </div>
    </div>
  );
};

const DomainSection = () => {
  return (
    <section className="border-t border-white/8 pt-3">
      <p className="mb-1 text-[11px] uppercase tracking-wide text-zinc-500">
        Provider Domains
      </p>
      <div className="divide-y divide-white/8">
        {DOMAINS.map(domain => (
          <DomainRow key={domain.name} domain={domain} />
        ))}
      </div>
    </section>
  );
};

const AdvancedSection = () => {
  const [open, setOpen] = useState(false);

  return (
    <section className="border-t border-white/8 pt-2">
      <button
        type="button"
        onClick={() => {
          setOpen(prev => !prev);
        }}
        className="h-6 text-[10px] text-zinc-500 transition hover:text-zinc-300"
      >
        Advanced BYOK Settings
      </button>
      {open ? (
        <div className="mt-2 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Add Key</span>
            <button
              type="button"
              className="h-7 rounded-md border border-white/10 px-2 text-[10px] text-zinc-300"
            >
              Open Form
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Delete Key</span>
            <button
              type="button"
              className="h-7 rounded-md border border-rose-400/25 px-2 text-[10px] text-rose-200"
            >
              Remove
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
};

const ProviderCardLayoutPreview = () => {
  return (
    <main className="min-h-screen bg-zinc-950 p-6">
      <article className="w-[640px] max-w-full rounded-xl border border-white/10 bg-zinc-900/78 p-4 shadow-[0_18px_30px_-26px_rgba(0,0,0,0.9)]">
        <Header />
        <ProfileRow />
        <DomainSection />
        <AdvancedSection />
      </article>
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/ProviderCardLayoutPreview',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const ProposedLayout: Story = {
  render: () => <ProviderCardLayoutPreview />,
};
