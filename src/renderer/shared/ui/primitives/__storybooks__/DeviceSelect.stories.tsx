// DeviceSelect 的 Storybook：覆盖关闭态、受控展开态（宣传片"选择过程"视觉）。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { DeviceSelect } from '../DeviceSelect';

const REMOTE_DEVICES = [
  { id: 'macbook-mic', label: 'MacBook Pro 麦克风' },
  { id: 'blackhole-2ch', label: '面试官音频（BlackHole 2ch）' },
];

const LOCAL_DEVICES = [
  { id: 'built-in-mic', label: '内建麦克风' },
  { id: 'airpods-pro', label: '本地麦克风（AirPods Pro）' },
];

const meta: Meta<typeof DeviceSelect> = {
  title: 'Primitives/DeviceSelect',
  component: DeviceSelect,
  parameters: {
    docs: {
      description: {
        component:
          '自定义音频设备下拉：弹层由 React 渲染，支持 open 受控展开，用于宣传片呈现完整的选择过程',
      },
    },
  },
  decorators: [
    Story => (
      <div className="dark w-[260px] bg-background p-6 pb-40">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** 关闭态：与原有原生 select 触发器同尺寸风格。 */
export const Closed: Story = {
  args: {
    options: REMOTE_DEVICES,
    value: 'macbook-mic',
    onChange: () => {},
    ariaLabel: '面试官音频来源',
  },
};

/** 受控展开：弹层可见，当前项打勾（宣传片选择过程的静态帧）。 */
export const OpenControlled: Story = {
  args: {
    options: REMOTE_DEVICES,
    value: 'macbook-mic',
    onChange: () => {},
    ariaLabel: '面试官音频来源',
    open: true,
  },
};

/** 已切到目标设备后的展开态。 */
export const OpenSelectedTarget: Story = {
  args: {
    options: REMOTE_DEVICES,
    value: 'blackhole-2ch',
    onChange: () => {},
    ariaLabel: '面试官音频来源',
    open: true,
  },
};

/** 本地麦克风选项集（浮层内使用的窄宽度场景）。 */
export const LocalDevices: Story = {
  render: () => {
    const [value, setValue] = useState<string | null>('built-in-mic');
    return (
      <DeviceSelect
        options={LOCAL_DEVICES}
        value={value}
        onChange={setValue}
        ariaLabel="本地麦克风"
        placeholder="选择本地麦克风"
      />
    );
  },
};
