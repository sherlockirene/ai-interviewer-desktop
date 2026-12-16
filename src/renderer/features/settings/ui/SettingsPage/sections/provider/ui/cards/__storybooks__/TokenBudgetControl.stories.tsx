// 中文：独立展示公共数字编辑器的范围、错误与自动状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { useArgs } from 'storybook/preview-api';
import { TokenBudgetControl } from '../TokenBudgetControl';

const meta = {
  title: 'Components/SettingsPage/TokenBudgetControl',
  component: TokenBudgetControl,
  args: {
    label:
      SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides
        .maxGeneration,
    range: { min: 1, max: 8192 },
    value: 2048,
    onChange: () => undefined,
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();
    return (
      <TokenBudgetControl {...args} onChange={value => updateArgs({ value })} />
    );
  },
  decorators: [
    Story => (
      <div className="max-w-lg p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TokenBudgetControl>;
export default meta;
type Story = StoryObj<typeof meta>;
export const KnownRange: Story = {};
export const OutOfRange: Story = { args: { value: 9000 } };
export const UnknownMaximum: Story = { args: { range: { min: 1 } } };
export const AutomaticWindow: Story = {
  args: {
    range: { min: 2305, max: 32000 },
    value: undefined,
    kind: 'context',
  },
};
export const GlobalDefault: Story = {
  args: { id: 'ai-default-generation-limit', range: { min: 1 }, value: 8192 },
};
export const LargeRange: Story = {
  args: { range: { min: 1, max: 393216 }, value: 8192 },
};
