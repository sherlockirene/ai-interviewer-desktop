// 中文：整页复用正式布局；仅演示接口隔离，离开时恢复原 mock 与缓存。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useShortcutCacheStore } from 'renderer/store/shortcut/shortcutCacheStore';
import workspace from '../../SettingsPage/__storybooks__/SettingsWorkspace.stories';
import { createShortcutPreviewApi } from './shortcutPreviewApi';

const meta = {
  ...workspace,
  title: 'Components/SettingsPage/ShortcutsPreview',
  args: { ...workspace.args, initialSectionId: 'shortcut' },
  // 中文：隔离接口只依赖演示模式，可供其他设置页 Story 复用，不依赖页面参数。
  beforeEach: (context: {
    parameters: {
      shortcutMode?: Parameters<typeof createShortcutPreviewApi>[0];
    };
  }) => {
    const previousApi = window.App.shortcut;
    const previousCache = useShortcutCacheStore.getState();
    window.App.shortcut = createShortcutPreviewApi(
      context.parameters.shortcutMode ?? 'normal'
    );
    useShortcutCacheStore.setState({
      config: null,
      actions: [],
      isLoading: true,
    });
    return () => {
      window.App.shortcut = previousApi;
      useShortcutCacheStore.setState(previousCache);
    };
  },
} satisfies Meta<typeof workspace.component>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Loading: Story = { parameters: { shortcutMode: 'loading' } };
/** 中文：录制任意新组合或点击启停后展示原组件的冲突提示，不改写旧值。 */
export const Conflict: Story = { parameters: { shortcutMode: 'conflict' } };
/** 中文：保存失败仅演示错误提示，旧组合保持不变。 */
export const SaveFailure: Story = {
  parameters: { shortcutMode: 'save-failed' },
};
/** 中文：直接展示历史非法组合及重新录制提示，不调用真实系统注册。 */
export const InvalidRecording: Story = {
  parameters: { shortcutMode: 'invalid' },
};
