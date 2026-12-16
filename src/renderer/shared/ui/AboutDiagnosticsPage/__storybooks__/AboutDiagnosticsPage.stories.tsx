// Storybook stories for AboutDiagnosticsPage diagnostics states.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { MemoryRouter } from 'react-router-dom';

import { AboutDiagnosticsPage } from '../AboutDiagnosticsPage';

const meta = {
  title: 'Renderer/Components/AboutDiagnosticsPage/AboutDiagnosticsPage',
  component: AboutDiagnosticsPage,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    appVersion: '0.6.0',
    buildLabel: 'macOS (arm64)',
    environmentLabel: 'Development',
    providers: [
      {
        id: 'openai',
        name: 'OpenAI',
        status: 'ok',
        detail: 'Key verified and ready.',
      },
      {
        id: 'anthropic',
        name: 'Anthropic',
        status: 'warning',
        detail: 'Key saved, verification pending.',
      },
      {
        id: 'ollama',
        name: 'Custom Provider',
        status: 'error',
        detail: 'Verification failed. Update API key.',
      },
    ],
    memoryStatus: [
      {
        label: 'Vector Store',
        status: 'ok',
        detail: 'Local index loaded. 142 items.',
      },
      {
        label: 'Context Cache',
        status: 'warning',
        detail: 'Recent cache is nearing limit.',
      },
    ],
    connectivityChecks: [
      {
        id: 'provider-ping',
        label: 'Provider Ping',
        status: 'ok',
        detail: 'Last response within 120ms.',
        lastCheckedLabel: '2 min ago',
      },
      {
        id: 'vector-store',
        label: 'Vector Store Reachability',
        status: 'unknown',
        detail: 'No recent checks performed.',
        lastCheckedLabel: 'Not checked',
      },
    ],
    onRunConnectivityCheck: () => undefined,
  },
} satisfies Meta<typeof AboutDiagnosticsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Minimal: Story = {
  args: {
    providers: [],
    memoryStatus: [],
    connectivityChecks: [],
  },
};
