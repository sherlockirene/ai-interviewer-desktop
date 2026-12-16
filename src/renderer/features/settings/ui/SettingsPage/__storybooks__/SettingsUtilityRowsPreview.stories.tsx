// 中文：展示通用/高级正式布局；复用正式页面，演示运行在独立 Storybook 源。
import type { Meta, StoryObj } from '@storybook/react-vite';
import workspace from './SettingsWorkspace.stories';

const meta = {
  ...workspace,
  title: 'Components/SettingsPage/UtilityRowsPreview',
} satisfies Meta<typeof workspace.component>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：所有正式常用项，修改只更新 Workspace Story 的内存展示值。 */
export const General: Story = { args: { initialSectionId: 'general' } };
/** 中文：流式/诊断沿用正式组件和原条件，不访问真实 Electron 桥接。 */
export const Diagnostics: Story = { args: { initialSectionId: 'diagnostics' } };
