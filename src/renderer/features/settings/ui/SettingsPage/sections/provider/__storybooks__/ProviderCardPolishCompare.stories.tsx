// Side-by-side preview for incremental provider-card polish on current layout.
import type { Meta, StoryObj } from '@storybook/react-vite';

type Health = 'healthy' | 'warning' | 'error';

type ProviderCardData = {
  title: string;
  source: 'server' | 'byok';
  model: string;
  health: Health;
  hint: string;
};

const CARDS: ProviderCardData[] = [
  {
    title: 'AI · OpenAI',
    source: 'server',
    model: 'gpt-5.4',
    health: 'healthy',
    hint: 'Validated 2m ago',
  },
  {
    title: 'Embedding · Voyage',
    source: 'byok',
    model: 'voyage-3-large',
    health: 'healthy',
    hint: 'Using BYOK profile default',
  },
  {
    title: 'STT · Whisper',
    source: 'server',
    model: 'whisper-1',
    health: 'warning',
    hint: 'Latency elevated',
  },
];

const HEALTH_DOT: Record<Health, string> = {
  healthy: 'bg-emerald-300/90',
  warning: 'bg-amber-300/90',
  error: 'bg-rose-300/90',
};

const HEALTH_TEXT: Record<Health, string> = {
  healthy: 'Healthy',
  warning: 'Warning',
  error: 'Error',
};

const CurrentCard = ({ data }: { data: ProviderCardData }) => {
  return (
    <article className="rounded-xl border border-white/14 bg-zinc-900/84 p-3 shadow-[0_14px_20px_-20px_rgba(0,0,0,0.9)]">
      <header className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-zinc-100">{data.title}</h4>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-zinc-800/60 px-2 py-0.5 text-[10px] text-zinc-300">
          <span className={`h-1.5 w-1.5 rounded-full ${HEALTH_DOT[data.health]}`} />
          {HEALTH_TEXT[data.health]}
        </span>
      </header>
      <div className="mt-3 space-y-2">
        <div className="rounded-lg border border-white/12 bg-zinc-950/45 p-2">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">Source</p>
          <p className="mt-1 text-xs text-zinc-200">{data.source}</p>
        </div>
        <div className="rounded-lg border border-white/12 bg-zinc-950/45 p-2">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">Model</p>
          <p className="mt-1 text-xs text-zinc-200">{data.model}</p>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-zinc-500">{data.hint}</p>
      <footer className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="h-8 rounded-md border border-emerald-400/35 bg-emerald-500/10 px-3 text-xs text-emerald-100"
        >
          Select
        </button>
        <button
          type="button"
          className="h-8 rounded-md border border-white/15 px-3 text-xs text-zinc-300"
        >
          Revalidate
        </button>
        <button
          type="button"
          className="ml-auto h-8 rounded-md border border-rose-400/25 px-3 text-xs text-rose-200"
        >
          Remove
        </button>
      </footer>
    </article>
  );
};

const PolishedCard = ({ data }: { data: ProviderCardData }) => {
  return (
    <article className="rounded-xl border border-white/8 bg-zinc-900/78 p-3">
      <header className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-zinc-100">{data.title}</h4>
        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
          <span className={`h-1.5 w-1.5 rounded-full ${HEALTH_DOT[data.health]}`} />
          {HEALTH_TEXT[data.health]}
        </span>
      </header>

      <div className="mt-2 divide-y divide-white/8 border-y border-white/8">
        <div className="flex h-8 items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-500">Source</span>
          <span className="text-[11px] text-zinc-300">{data.source}</span>
        </div>
        <div className="flex h-8 items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-500">Model</span>
          <span className="text-[11px] text-zinc-300">{data.model}</span>
        </div>
      </div>

      <p className="mt-2 truncate text-[10px] text-zinc-500">{data.hint}</p>

      <footer className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="h-8 rounded-md border border-emerald-400/28 bg-emerald-500/8 px-3 text-xs text-emerald-100"
        >
          Select
        </button>
        <button
          type="button"
          className="h-8 rounded-md border border-white/10 px-3 text-xs text-zinc-300"
        >
          Revalidate
        </button>
        <button
          type="button"
          className="ml-auto h-8 rounded-md border border-rose-400/20 px-3 text-xs text-rose-200/90"
        >
          Remove
        </button>
      </footer>
    </article>
  );
};

const Preview = () => {
  return (
    <main className="min-h-screen bg-zinc-950 p-6">
      <h2 className="text-sm font-semibold text-zinc-200">
        Provider Card Polish (No Major Refactor)
      </h2>
      <p className="mt-1 text-xs text-zinc-500">
        Keep current provider card structure, optimize visual density only.
      </p>

      <section className="mt-5 grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium text-zinc-400">
            Current-Like
          </p>
          <div className="space-y-3">
            {CARDS.map(card => (
              <CurrentCard key={card.title} data={card} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-zinc-400">
            Polished-Like
          </p>
          <div className="space-y-3">
            {CARDS.map(card => (
              <PolishedCard key={card.title} data={card} />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/ProviderCardPolishCompare',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const SideBySide: Story = {
  render: () => <Preview />,
};
