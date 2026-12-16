/** 中文：展示正式本地模型按钮在卡片和状态栏中的动作层级。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Download, Pause, Play, RefreshCw, X } from 'lucide-react';
import { LocalModelActionButton } from '../LocalModelActionButton';

const meta = {
  title: '设置/本地模型操作',
  component: LocalModelActionButton,
  parameters: { layout: 'centered' },
  args: {
    action: 'download',
    label: '下载并部署',
    variant: 'primary',
    size: 'regular',
    onClick: () => undefined,
  },
} satisfies Meta<typeof LocalModelActionButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ButtonHierarchy: Story = {
  render: () => (
    <section className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-5">
      <LocalModelActionButton
        action="download"
        label="下载并部署"
        variant="primary"
        size="regular"
        icon={<Download size={13} />}
        onClick={() => undefined}
      />
      <LocalModelActionButton
        action="pause"
        label="暂停"
        variant="secondary"
        size="regular"
        icon={<Pause size={13} />}
        onClick={() => undefined}
      />
      <LocalModelActionButton
        action="resume"
        label="继续"
        variant="primary"
        size="compact"
        icon={<Play size={12} />}
        onClick={() => undefined}
      />
      <LocalModelActionButton
        action="retry"
        label="重试"
        variant="primary"
        size="regular"
        icon={<RefreshCw size={13} />}
        onClick={() => undefined}
      />
      <LocalModelActionButton
        action="cancel"
        label="取消"
        variant="quiet"
        size="compact"
        icon={<X size={12} />}
        onClick={() => undefined}
      />
    </section>
  ),
};
