// 中文：完整复用正式页面样式与组件，演示回调仅更新隔离内存。
import type { Meta, StoryObj } from '@storybook/react-vite';
import workspace from './SettingsWorkspace.stories';

const meta = {
  ...workspace,
  title: 'Components/SettingsPage/WorkspaceRowsPreview',
  args: {
    ...workspace.args,
    // 中文：提供受控主题偏好，完整分组与展开内容均可按正式入口切换配色。
    themePreferences: { mode: 'dark', accent: 'mint' },
    knowledgeBases: [
      {
        id: 'preview-default',
        name: '面试记录',
        sourceLabel: '应用内记录',
        searchEnabled: true,
        isDefault: true,
        embeddingModelLabel: 'embeddinggemma:latest',
      },
      {
        id: 'preview-notes',
        name: '面试准备资料',
        sourceLabel: 'notes.txt',
        searchEnabled: true,
        isDefault: false,
        embeddingModelLabel: 'embeddinggemma:latest',
      },
    ],
  },
} satisfies Meta<typeof workspace.component>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：一句话模式完整展示原有调优项，不复制字段。 */
export const Voice: Story = {
  args: {
    initialSectionId: 'behavior',
    sttSessionMode: 'sentence_window_commit',
  },
};
/** 中文：持续模式遵守正式组件原有条件。 */
export const VoiceContinuous: Story = {
  args: { initialSectionId: 'behavior', sttSessionMode: 'continuous_stream' },
};
/** 中文：完整知识库列表与导入、删除、改名、检索动作。 */
export const Memory: Story = { args: { initialSectionId: 'knowledge-base' } };
/** 中文：空列表保留导入入口。 */
export const MemoryEmpty: Story = {
  args: { initialSectionId: 'knowledge-base', knowledgeBases: [] },
};
/** 中文：保留模型不匹配的禁用、说明与可删除状态。 */
export const MemoryMismatch: Story = {
  args: {
    initialSectionId: 'knowledge-base',
    knowledgeBases: [
      {
        ...meta.args.knowledgeBases[1],
        isMismatched: true,
        mismatchProviderLabel: '阿里云 DashScope',
      },
    ],
  },
};
