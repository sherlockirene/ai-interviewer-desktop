// 思考按钮的正式展示状态；只在 Story 中持有演示切换状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemeAccent } from 'renderer/shared/ui/theme/themeTypes';
import {
  PendingReasoningToggle,
  type PendingReasoningToggleProps,
} from '../PendingReasoningToggle';
import { PENDING_QUESTION_PANEL_TEXT } from '../pendingQuestionPanelText';

interface ToggleStoryProps extends PendingReasoningToggleProps {
  accent: ThemeAccent;
}

const InteractiveToggle = (args: ToggleStoryProps) => {
  const [enabled, setEnabled] = useState(args.enabled);
  useEffect(() => setEnabled(args.enabled), [args.enabled]);
  const text = PENDING_QUESTION_PANEL_TEXT.actions;
  return (
    <PendingReasoningToggle
      {...args}
      enabled={enabled}
      label={text.reasoningMode}
      compactLabel={text.reasoningCompact}
      fixedLabel={enabled ? text.reasoningFixedOn : text.reasoningFixedOff}
      onToggle={() => setEnabled(value => !value)}
    />
  );
};

const meta = {
  title: 'Renderer/Components/PendingQuestionPanel/PendingReasoningToggle',
  component: InteractiveToggle,
  args: {
    label: '思考模式',
    compactLabel: '思考',
    supported: true,
    enabled: false,
    fixed: false,
    accent: 'mint',
  },
  argTypes: {
    accent: { control: 'select', options: ['mint', 'blue', 'violet'] },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'dark' ? 'dark' : 'light',
          accent: context.args.accent,
        }}
        className="min-h-screen px-6 pb-6"
      >
        <div className="flex justify-center pt-16">
          <Story />
        </div>
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof InteractiveToggle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {};
export const On: Story = { args: { enabled: true } };
export const FixedOn: Story = { args: { enabled: true, fixed: true } };
export const FixedOff: Story = { args: { fixed: true } };
export const Unknown: Story = {
  args: {
    supported: false,
    hint: PENDING_QUESTION_PANEL_TEXT.actions.reasoningCapabilityUnknown,
  },
};
export const Checking: Story = {
  args: {
    supported: false,
    hint: PENDING_QUESTION_PANEL_TEXT.actions.capabilityChecking,
  },
};
