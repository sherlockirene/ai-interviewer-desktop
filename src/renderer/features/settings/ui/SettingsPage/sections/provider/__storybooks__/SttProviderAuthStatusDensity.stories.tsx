// Storybook preview for compact macOS Speech authorization status presentation.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import type { MacosSttAuthorizationStatus } from 'shared/stt/types';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import { SttProviderCard } from '../ui/cards/SttProviderCard';

type AuthScenario = {
  id: string;
  label: string;
  speech: MacosSttAuthorizationStatus['speech'];
  errorCode?: string;
};

const AUTH_SCENARIOS: AuthScenario[] = [
  {
    id: 'authorized',
    label: '已授权',
    speech: 'authorized',
  },
  {
    id: 'unknown',
    label: '检查中 / 未知',
    speech: 'unknown',
  },
  {
    id: 'not-determined',
    label: '首次请求授权',
    speech: 'not_determined',
  },
  {
    id: 'denied',
    label: '已拒绝',
    speech: 'denied',
  },
  {
    id: 'error',
    label: '探测错误',
    speech: 'denied',
    errorCode: 'speech_request_failed',
  },
];

const buildMacosAuthStatus = (
  /** 中文：故事当前卡片模拟的 macOS Speech 授权状态。 */
  speech: MacosSttAuthorizationStatus['speech']
): MacosSttAuthorizationStatus => ({
  microphone: 'authorized',
  speech,
  micGranted: true,
  speechGranted: speech === 'authorized',
});

const AuthScenarioCard = ({ scenario }: { scenario: AuthScenario }) => {
  const [lastAction, setLastAction] = useState('—');

  return (
    <article
      data-testid={`stt-auth-scenario-${scenario.id}`}
      className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/65 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-200">{scenario.label}</p>
        <p className="text-[10px] text-zinc-500">真实卡片</p>
      </div>
      <SttProviderCard
        providerId="macos"
        service={getSttServiceCapability('macos', 'macos-native')}
        bindingId="stt:macos:macos-native:local::"
        text={SETTINGS_PAGE_TEXT.providerSettings.available}
        isSelected
        source="local"
        sourceCapabilities={{ local: true, byok: false, server: false }}
        macosAuthStatus={buildMacosAuthStatus(scenario.speech)}
        macosAuthErrorCode={scenario.errorCode ?? null}
        selectionLocked={false}
        selectionLockedHint={
          SETTINGS_PAGE_TEXT.providerSettings.available.sttSwitchLockedHint
        }
        lastValidatedAt={Date.now() - 90_000}
        health={null}
        availableCardBase="rounded-lg border border-white/10 bg-zinc-950/35 p-3"
        availableCardSelected="ring-1 ring-emerald-400/25"
        availableCardError="ring-1 ring-destructive/45"
        onServiceSelect={() => undefined}
        onRequestMacosAuthStatus={() => setLastAction('request authorization')}
        onRemove={() => setLastAction('remove')}
        onRevalidate={() => setLastAction('revalidate')}
      />
      <p className="text-[10px] text-zinc-500">
        Last demo action: <span className="text-zinc-300">{lastAction}</span>
      </p>
    </article>
  );
};

const Preview = () => {
  return (
    <main className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
      <header className="mx-auto max-w-5xl">
        <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">
          Settings / Speech-to-Text
        </p>
        <h1 className="mt-2 text-base font-semibold">
          macOS Speech authorization density
        </h1>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-500">
          Every card below uses the production SttProviderCard. The details
          disclosure is collapsed by default so the normal card stays compact.
        </p>
      </header>
      <section className="mx-auto mt-5 grid max-w-5xl gap-4 md:grid-cols-2">
        {AUTH_SCENARIOS.map(scenario => (
          <AuthScenarioCard key={scenario.id} scenario={scenario} />
        ))}
      </section>
    </main>
  );
};

const meta = {
  title: 'Components/SettingsPage/SttProviderAuthStatusDensity',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const StatusMatrix: Story = {
  render: () => <Preview />,
};
