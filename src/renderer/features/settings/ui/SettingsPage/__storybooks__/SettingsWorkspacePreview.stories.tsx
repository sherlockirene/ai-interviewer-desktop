// 中文：整页设置视觉预览，所有示例状态与正式设置隔离。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsWorkspacePreview } from './SettingsWorkspacePreview';

const meta = {
  title: 'Components/SettingsPage/WorkspacePreview',
  component: SettingsWorkspacePreview,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
} satisfies Meta<typeof SettingsWorkspacePreview>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：默认首屏，只展示常用设置。 */
export const General: Story = {};
/** 中文：复用当前模型服务与参数组件。 */
export const AiServices: Story = { args: { initialCategory: 'ai' } };
/** 中文：带图标的紧凑能力导航，仅供 Storybook 视觉对比。 */
export const AiServicesCompactTabs: Story = {
  args: { initialCategory: 'ai', aiNavigationStyle: 'compact-icons' },
};
/** 中文：正常语音设置与默认收起的精细参数。 */
export const Voice: Story = { args: { initialCategory: 'voice' } };
/** 中文：权限异常就地展示，不影响其他设置类别。 */
export const VoicePermissionIssue: Story = {
  args: { initialCategory: 'voice', permissionIssue: true },
};
/** 中文：面试资料、记忆和知识库的分层展示。 */
export const Memory: Story = { args: { initialCategory: 'memory' } };
/** 中文：账户详情仅在独立入口显示。 */
export const Account: Story = { args: { initialCategory: 'account' } };
/** 中文：账户加载态。 */
export const AccountLoading: Story = {
  args: { initialCategory: 'account', accountState: 'loading' },
};
/** 中文：账户错误态与预览内重试。 */
export const AccountError: Story = {
  args: { initialCategory: 'account', accountState: 'error' },
};
