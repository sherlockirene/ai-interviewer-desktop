// Header-only preview for Provider Settings section polish.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';

type ByokStatus = 'idle' | 'validating' | 'success' | 'error';

const STATUS_TEXT: Record<ByokStatus, string> = {
  idle: 'Idle',
  validating: 'Validating',
  success: 'Saved',
  error: 'Failed',
};

const STATUS_TONE: Record<ByokStatus, string> = {
  idle: 'text-zinc-500',
  validating: 'text-amber-200',
  success: 'text-emerald-200',
  error: 'text-rose-200',
};

const ProviderHeaderPreview = () => {
  const [profiles, setProfiles] = useState(['default', 'work']);
  const [activeProfile, setActiveProfile] = useState('default');
  const [isAddExpanded, setIsAddExpanded] = useState(false);
  const [status, setStatus] = useState<ByokStatus>('idle');
  const [newProfileName, setNewProfileName] = useState('');
  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const canDelete = profiles.length > 1 && activeProfile !== 'default';
  const addHint = useMemo(
    () => `Keys are saved to profile "${activeProfile}".`,
    [activeProfile]
  );

  return (
    <main className="min-h-screen bg-zinc-950 p-6">
      <article className="w-[760px] max-w-full rounded-xl border border-white/10 bg-zinc-900/78 p-4">
        <header className="space-y-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-300">
            Provider Settings
          </h2>
          <p className="text-xs text-zinc-500">
            Select providers and manage BYOK by workspace profile.
          </p>
        </header>

        <section className="mt-4 border-t border-white/8 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="shrink-0 text-[11px] font-medium text-zinc-300">
              Workspace Profile
            </p>
            <select
              className="h-8 min-w-[180px] rounded-md border border-white/10 bg-zinc-900/70 px-2 text-xs text-zinc-200"
              value={activeProfile}
              onChange={event => {
                setActiveProfile(event.target.value);
              }}
            >
              {profiles.map(profile => (
                <option key={profile} value={profile}>
                  {profile}
                </option>
              ))}
            </select>

            <input
              value={newProfileName}
              onChange={event => {
                setNewProfileName(event.target.value);
              }}
              placeholder="new profile"
              className="h-8 min-w-[120px] rounded-md border border-white/10 bg-zinc-900/55 px-2 text-xs text-zinc-200 placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={() => {
                const trimmed = newProfileName.trim();
                if (!trimmed || profiles.includes(trimmed)) {
                  return;
                }
                setProfiles(prev => [...prev, trimmed]);
                setActiveProfile(trimmed);
                setNewProfileName('');
              }}
              className="h-8 rounded-md border border-white/10 px-2.5 text-xs text-zinc-300"
            >
              New
            </button>
            <button
              type="button"
              onClick={() => {
                const trimmed = newProfileName.trim();
                if (!trimmed) {
                  return;
                }
                setProfiles(prev =>
                  prev.map(profile => profile === activeProfile ? trimmed : profile)
                );
                setActiveProfile(trimmed);
                setNewProfileName('');
              }}
              className="h-8 rounded-md border border-white/10 px-2.5 text-xs text-zinc-300"
            >
              Rename
            </button>
            <button
              type="button"
              disabled={!canDelete}
              onClick={() => {
                if (!canDelete) {
                  return;
                }
                const nextProfiles = profiles.filter(
                  profile => profile !== activeProfile
                );
                setProfiles(nextProfiles);
                setActiveProfile(nextProfiles[0] ?? 'default');
              }}
              className="h-8 rounded-md border border-rose-400/25 px-2.5 text-xs text-rose-200 disabled:opacity-40"
            >
              Delete
            </button>
          </div>
          <p className="mt-2 text-[10px] text-zinc-500">
            Each profile stores an independent BYOK key set.
          </p>
        </section>

        <section className="mt-3 border-t border-white/8 pt-2">
          <button
            type="button"
            onClick={() => {
              setIsAddExpanded(prev => !prev);
            }}
            className="inline-flex h-6 items-center gap-2 text-[10px] text-zinc-500 transition hover:text-zinc-300"
          >
            <span>{isAddExpanded ? '▾' : '▸'}</span>
            <span>Add BYOK Key</span>
            <span className={STATUS_TONE[status]}>{STATUS_TEXT[status]}</span>
          </button>
          {isAddExpanded ? (
            <div className="mt-2 space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-500">Provider</span>
                  <select className="h-8 w-full rounded-md border border-white/10 bg-zinc-900/65 px-2 text-xs text-zinc-200">
                    <option>OpenAI</option>
                    <option>Anthropic</option>
                    <option>Voyage</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-500">Label</span>
                  <input
                    value={label}
                    onChange={event => {
                      setLabel(event.target.value);
                    }}
                    className="h-8 w-full rounded-md border border-white/10 bg-zinc-900/65 px-2 text-xs text-zinc-200"
                    placeholder="team-prod"
                  />
                </label>
              </div>
              <label className="space-y-1">
                <span className="text-[10px] text-zinc-500">API Key</span>
                <input
                  value={apiKey}
                  onChange={event => {
                    setApiKey(event.target.value);
                  }}
                  className="h-8 w-full rounded-md border border-white/10 bg-zinc-900/65 px-2 text-xs text-zinc-200"
                  placeholder="sk-..."
                />
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!apiKey.trim()) {
                      setStatus('error');
                      return;
                    }
                    setStatus('validating');
                    window.setTimeout(() => {
                      setStatus('success');
                    }, 300);
                  }}
                  className="h-8 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-3 text-xs text-emerald-100"
                >
                  Save Key
                </button>
                <span className="text-[10px] text-zinc-500">{addHint}</span>
              </div>
            </div>
          ) : null}
        </section>
      </article>
    </main>
  );
};

const meta = {
  title: 'Renderer/Experiments/ProviderHeaderPolishPreview',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const HeaderOnly: Story = {
  render: () => <ProviderHeaderPreview />,
};
