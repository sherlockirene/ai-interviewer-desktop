import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  resolveProviderCardPolicy,
  type ProviderCardDomain,
} from '../sections/provider/providerCardPolicy';

type PolicyState = {
  label: string;
  origin: 'byok' | 'server' | null;
  sourceCapabilities: { byok: boolean; server: boolean };
  hasByokData: boolean;
  hasError: boolean;
};

const STATES: PolicyState[] = [
  {
    label: 'ByokOnly',
    origin: 'byok',
    sourceCapabilities: { byok: true, server: false },
    hasByokData: true,
    hasError: false,
  },
  {
    label: 'ServerOnly',
    origin: 'server',
    sourceCapabilities: { byok: false, server: true },
    hasByokData: false,
    hasError: false,
  },
  {
    label: 'DualSource',
    origin: 'server',
    sourceCapabilities: { byok: true, server: true },
    hasByokData: true,
    hasError: false,
  },
  {
    label: 'Error',
    origin: 'byok',
    sourceCapabilities: { byok: true, server: true },
    hasByokData: true,
    hasError: true,
  },
];

const renderDomainMatrix = (domain: ProviderCardDomain) => (
  <div style={{ display: 'grid', gap: 8 }}>
    {STATES.map(state => {
      const policy = resolveProviderCardPolicy({
        domain,
        origin: state.origin,
        sourceCapabilities: state.sourceCapabilities,
        hasByokData: state.hasByokData,
      });
      return (
        <div
          key={`${domain}-${state.label}`}
          style={{
            border: '1px solid #444',
            borderRadius: 8,
            padding: 10,
            color: '#ddd',
            background: '#1c1c1c',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 12,
          }}
        >
          <div>{`${domain} / ${state.label}`}</div>
          <div>{`badges: byok=${String(policy.showByokBadge)} server=${String(policy.showServerBadge)}`}</div>
          <div>{`switchable: ${String(policy.canSwitchSource)}`}</div>
          <div>{`remove: show=${String(policy.remove.showRemove)} action=${policy.remove.action} reason=${policy.remove.reason}`}</div>
          <div>{`error-flag: ${String(state.hasError)}`}</div>
        </div>
      );
    })}
  </div>
);

const meta = {
  title: 'Components/SettingsPage/ProviderCardPolicyMatrix',
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ai: Story = {
  render: () => renderDomainMatrix('ai'),
};

export const Embedding: Story = {
  render: () => renderDomainMatrix('embedding'),
};

export const Stt: Story = {
  render: () => renderDomainMatrix('stt'),
};

export const Ocr: Story = {
  render: () => renderDomainMatrix('ocr'),
};
