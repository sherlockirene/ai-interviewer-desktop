// 中文：跨平台窗口工具栏视觉实验，不影响正式验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { WindowToolbarPreview } from './WindowToolbarPreview';

const meta = {
  title: 'Experimental/面试/跨平台顶部工具栏',
  component: WindowToolbarPreview,
  parameters: { layout: 'fullscreen' },
  args: { platform: 'mac', scene: 'home' },
} satisfies Meta<typeof WindowToolbarPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MacHome: Story = { name: 'macOS · 首页' };
export const MacSession: Story = {
  name: 'macOS · 面试中',
  args: { scene: 'session' },
};
export const WindowsHome: Story = {
  name: 'Windows · 首页',
  args: { platform: 'windows' },
};
export const WindowsSession: Story = {
  name: 'Windows · 面试中',
  args: { platform: 'windows', scene: 'session' },
};
