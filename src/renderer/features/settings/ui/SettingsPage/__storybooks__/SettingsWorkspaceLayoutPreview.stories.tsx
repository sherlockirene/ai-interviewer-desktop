// 中文：复用正式页面的隔离数据和交互；仅在预览作用域内应用限宽与安全留白。
import type { Meta, StoryObj } from '@storybook/react-vite';
import workspace from './SettingsWorkspace.stories';
import './SettingsWorkspaceLayoutPreview.css';

const meta = {
  ...workspace,
  title: 'Components/SettingsPage/WorkspaceLayoutPreview',
  decorators: [
    ...workspace.decorators,
    (Story, context) => (
      <div
        className="settings-layout-preview"
        style={{ width: context.parameters.previewWidth ?? '100%' }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof workspace.component>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：默认分类；可通过正式侧栏查看所有普通表单。 */
export const General: Story = {};
/** 中文：宽屏 AI 卡片与集中 BYOK 管理，保留所有正式卡片字段。 */
export const AiServices: Story = { args: { initialSectionId: 'provider' } };
/** 中文：虚构长目录用于检查真实搜索弹层是否被分组裁切，不发模型请求。 */
export const SearchableModels: Story = {
  args: {
    initialSectionId: 'provider',
    aiModelOptions: {
      ...workspace.args.aiModelOptions,
      openai: [
        'gpt-4o-mini',
        ...Array.from(
          { length: 35 },
          (_, index) => `preview-model-${index + 1}`
        ),
      ],
    },
  },
};
/** 中文：普通窗口，服务卡片根据内容宽度换行。 */
export const RegularWindow: Story = {
  args: { initialSectionId: 'provider' },
  parameters: { previewWidth: 1100 },
};
/** 中文：窄窗口，卡片与表单单列，不通过横向滚动访问操作。 */
export const NarrowWindow: Story = {
  args: { initialSectionId: 'provider' },
  parameters: { previewWidth: 740 },
};
export const Account: Story = { args: { initialSectionId: 'account' } };
export const Voice: Story = { args: { initialSectionId: 'behavior' } };
export const Memory: Story = { args: { initialSectionId: 'knowledge-base' } };
export const Diagnostics: Story = { args: { initialSectionId: 'diagnostics' } };
