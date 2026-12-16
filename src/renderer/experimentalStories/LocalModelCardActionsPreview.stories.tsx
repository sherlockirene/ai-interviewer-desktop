// 中文：集中预览本地模型卡片的部署、失败和选择状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../shared/ui/theme/ThemeScope';
import { LocalModelCardActionsPreview } from './LocalModelCardActionsPreview';

const meta = {
  title: 'Experimental/Local Models/Card Actions',
  component: LocalModelCardActionsPreview,
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof LocalModelCardActionsPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：展示六种本地模型状态，故事中的按钮只切换预览状态。 */
export const AllStates: Story = {};
