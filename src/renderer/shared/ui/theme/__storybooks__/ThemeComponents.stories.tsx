import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import { ThemeComponentsPreview } from './ThemeComponentsPreview';

const meta = {
  title: 'Components/Theme/RealComponents',
  component: ThemeComponentsPreview,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'dark', accent: 'mint', state: 'normal' },
  argTypes: {
    mode: { control: 'select', options: ['dark', 'light', 'system'] },
    accent: { control: 'select', options: ['mint', 'blue', 'violet'] },
    state: { control: 'select', options: ['normal', 'processing', 'error'] },
  },
  beforeEach: async () => {
    const previous = i18n.language;
    await i18n.changeLanguage('zh-CN');
    return () => i18n.changeLanguage(previous);
  },
} satisfies Meta<typeof ThemeComponentsPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const DarkMint: Story = {};
export const LightMint: Story = { args: { mode: 'light' } };
export const DarkBlue: Story = { args: { accent: 'blue' } };
export const LightBlue: Story = { args: { mode: 'light', accent: 'blue' } };
export const DarkViolet: Story = { args: { accent: 'violet' } };
export const LightViolet: Story = { args: { mode: 'light', accent: 'violet' } };
export const Unavailable: Story = { args: { state: 'error' } };
export const Processing: Story = { args: { state: 'processing' } };
