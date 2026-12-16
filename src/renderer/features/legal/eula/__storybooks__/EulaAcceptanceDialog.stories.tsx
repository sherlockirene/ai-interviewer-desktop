import type { Meta, StoryObj } from '@storybook/react-vite';
import { I18nextProvider } from 'react-i18next';

import i18n from 'i18n';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { EulaAcceptanceDialog } from '../EulaAcceptanceDialog';

function EulaAcceptancePreview() {
  return (
    <ThemeScope
      preferences={{ mode: 'dark', accent: 'mint' }}
      className="min-h-screen bg-background"
    >
      <I18nextProvider i18n={i18n}>
        <EulaAcceptanceDialog
          onAccept={() => undefined}
          onDecline={() => undefined}
        />
      </I18nextProvider>
    </ThemeScope>
  );
}

const meta = {
  title: 'Components/Legal/EulaAcceptanceDialog',
  component: EulaAcceptancePreview,
  parameters: { layout: 'fullscreen', controls: { disable: true } },
} satisfies Meta<typeof EulaAcceptancePreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstLaunch: Story = {};
