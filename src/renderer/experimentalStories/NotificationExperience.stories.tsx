// 中文：所有通知实验均包含完整软件页面，数据和导出为演示状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { NotificationExperience } from './NotificationExperience';

const meta = {
  title: 'Experimental/通知中心/完整页面',
  component: NotificationExperience,
  parameters: { layout: 'fullscreen' },
  args: { scene: 'history' },
  render: (args, context) => <NotificationExperience key={context.globals.darkMode} {...args} themeMode={context.globals.darkMode === 'light' ? 'light' : 'dark'} />,
} satisfies Meta<typeof NotificationExperience>;
export default meta;
type Story = StoryObj<typeof meta>;
export const History: Story = { name: '完整软件页面 · 通知历史与导出' };
export const Empty: Story = {
  name: '完整软件页面 · 空状态',
  args: { scene: 'empty' },
};
export const Notice: Story = {
  name: '完整软件页面 · 任务失败提醒',
  args: { scene: 'notice' },
};
