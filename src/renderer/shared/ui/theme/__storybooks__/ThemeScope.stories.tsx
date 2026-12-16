// 作用域基础预览，弹框复用正式组件；所有操作只更新内存。
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { Modal } from '../../Modal/Modal';
import { ThemeScope } from '../ThemeScope';
import type { ThemeAccent, ThemeMode } from '../themeTypes';

/** 作用域展示参数，不进入正式设置。 */
interface PreviewProps {
  /** 当前外观偏好。 */
  mode: ThemeMode;
  /** 操作主题色。 */
  accent: ThemeAccent;
  /** 展示系统深色输入。 */
  systemDark: boolean;
}

const TEXT = {
  title: '主题作用域',
  description: '切换主题只改变外观，已输入的内容和弹框保持不变。',
  field: '模型别名',
  value: '面试常用模型',
  open: '检查弹框',
  close: '关闭弹框',
};

function ScopePreview({ mode, accent, systemDark }: PreviewProps) {
  const [open, setOpen] = React.useState(false);
  return (
    <ThemeScope
      preferences={{ mode, accent }}
      systemDark={systemDark}
      className="min-h-screen p-8"
    >
      <section className="mx-auto max-w-lg space-y-4 rounded-xl border border-border bg-card p-6 text-foreground">
        <h1 className="text-lg font-semibold">{TEXT.title}</h1>
        <p className="text-sm text-muted-foreground">{TEXT.description}</p>
        <label className="block space-y-2 text-sm">
          <span>{TEXT.field}</span>
          <input
            aria-label={TEXT.field}
            defaultValue={TEXT.value}
            className="w-full rounded-md border border-input bg-ui-surface-input px-3 py-2"
          />
        </label>
        <button
          type="button"
          className="rounded-md bg-ui-action px-4 py-2 text-sm text-ui-action-foreground"
          onClick={() => setOpen(true)}
        >
          {TEXT.open}
        </button>
      </section>
      <Modal
        isOpen={open}
        title={TEXT.title}
        ariaLabel={TEXT.title}
        closeLabel={TEXT.close}
        mountScope="window"
        size="compact"
        onClose={() => setOpen(false)}
      >
        <p className="text-sm text-foreground">{TEXT.description}</p>
      </Modal>
    </ThemeScope>
  );
}

const meta = {
  title: 'Components/Theme/Scope',
  component: ScopePreview,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'dark', accent: 'mint', systemDark: true },
  argTypes: {
    mode: { control: 'select', options: ['light', 'dark', 'system'] },
    accent: { control: 'select', options: ['mint', 'blue', 'violet'] },
  },
} satisfies Meta<typeof ScopePreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Dark: Story = {};
export const Light: Story = { args: { mode: 'light' } };
