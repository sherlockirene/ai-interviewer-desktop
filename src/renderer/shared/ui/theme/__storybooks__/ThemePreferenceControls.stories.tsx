// 正式外观控件的隔离预览，只更新组件内存，不保存实际应用设置。
import 'i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemePreferenceControls } from '../ThemePreferenceControls';
import { ThemeScope } from '../ThemeScope';
import type { ThemePreferences } from '../themeTypes';

function Preview() {
  const [preferences, setPreferences] = useState<ThemePreferences>({
    mode: 'dark',
    accent: 'mint',
  });
  return (
    <ThemeScope
      preferences={preferences}
      systemDark={false}
      className="min-h-screen p-8"
    >
      <div className="mx-auto max-w-xl rounded-xl border border-border bg-card p-5">
        <ThemePreferenceControls
          preferences={preferences}
          onChange={setPreferences}
        />
      </div>
    </ThemeScope>
  );
}

const meta = {
  title: 'Components/Theme/Preferences',
  component: Preview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Interactive: Story = {};
