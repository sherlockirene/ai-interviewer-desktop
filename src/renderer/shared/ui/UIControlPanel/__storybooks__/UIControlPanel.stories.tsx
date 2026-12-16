// Storybook stories for UIControlPanel states.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { I18nextProvider } from 'react-i18next';

import i18n from 'i18n';
import { UIControlPanel } from '../UIControlPanel';

const meta = {
  title: 'Renderer/Components/UIControlPanel/UIControlPanel',
  component: UIControlPanel,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <I18nextProvider i18n={i18n}>
        <div className="min-h-screen bg-muted/30 p-6">
          <div className="mx-auto w-full max-w-3xl">
            <Story />
          </div>
        </div>
      </I18nextProvider>
    ),
  ],
  args: {
    overlayOpacity: 85,
    alwaysOnTop: false,
    languagePreference: 'auto',
    onOpacityChange: () => undefined,
    onToggleAlwaysOnTop: () => undefined,
    onLanguagePreferenceChange: () => undefined,
  },
} satisfies Meta<typeof UIControlPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultControls: Story = {};

export const HighOpacityPinned: Story = {
  args: {
    overlayOpacity: 95,
    alwaysOnTop: true,
    languagePreference: 'en',
  },
};
