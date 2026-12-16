// 中文：复用正式设置组件验证整页导航；来源页为内存演示，不启动 AI/STT 或访问凭据。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { SettingsPage } from 'renderer/features/settings/ui/SettingsPage';
import workspace from 'renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspace.stories';
import { SettingsPageNavigationFrame } from '../SettingsPageNavigationFrame';

/** 中文：显示返回后保留的会话选择，不模拟任何 Provider 执行。 */
function SourcePreview() {
  const [selected, setSelected] = useState(false);
  return (
    <main className="h-screen bg-zinc-800 p-8 text-zinc-200">
      <h1 className="mb-4 text-lg">面试工作区 · 导航演示</h1>
      <button
        type="button"
        onClick={() => setSelected(true)}
        className="mr-4 rounded-md bg-zinc-700 px-3 py-2"
      >
        {selected ? '会话已选择' : '选择示例会话'}
      </button>
      <Link to="/settings" className="rounded-md bg-zinc-700 px-3 py-2">
        打开设置
      </Link>
      <p className="mt-4 text-sm text-zinc-400">
        返回后保留当前会话状态；本演示不发出任何 AI 请求。
      </p>
    </main>
  );
}

const meta = {
  title: 'Components/SettingsPage/FullWindowNavigation',
  component: SettingsPageNavigationFrame,
  args: { children: null, settings: null },
  parameters: { layout: 'fullscreen', controls: { disable: true } },
  render: () => (
    <MemoryRouter>
      <Routes>
        <Route
          path="*"
          element={
            <SettingsPageNavigationFrame
              settings={
                <SettingsPage {...workspace.args} initialSectionId="provider" />
              }
            >
              <Route path="/" element={<SourcePreview />} />
            </SettingsPageNavigationFrame>
          }
        />
      </Routes>
    </MemoryRouter>
  ),
} satisfies Meta<typeof SettingsPageNavigationFrame>;
export default meta;
type Story = StoryObj<typeof meta>;
export const OpenAndReturn: Story = {};
