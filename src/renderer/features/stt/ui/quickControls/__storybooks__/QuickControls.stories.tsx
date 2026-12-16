// Storybook stories for QuickControls.
import type { Meta, StoryObj } from '@storybook/react-vite';

import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import { QuickControls } from 'renderer/features/stt/ui/SttQuickControls';

const meta = {
  title: 'Renderer/Components/QuickControls/QuickControls',
  component: QuickControls,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="fixed inset-0 overflow-hidden bg-muted/30">
        <Story />
      </div>
    ),
  ],
  args: {
    audioDevices: [
      { id: 'system', label: 'System Audio', isActive: true },
      { id: 'mic', label: 'External Mic', isActive: false },
    ],
    opacityPercent: 85,
    isAlwaysOnTop: false,
    onAudioDeviceSelect: () => undefined,
    onRefreshAudioDevices: () => undefined,
    onOpacityChange: () => undefined,
    onToggleAlwaysOnTop: () => undefined,
  },
} satisfies Meta<typeof QuickControls>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 启动、识别、停止期间统一锁定设备，停止后才允许切换。 */
export const DeviceSelectionLocked: Story = {
  args: { audioDeviceSelectionDisabled: true },
};

export const Collapsed: Story = {
  args: {
    isCollapsed: true,
  },
};

export const CollapsedWithUnreadNotification: Story = {
  args: {
    isCollapsed: true,
    collapsedAttentionLabel: '3 条未读通知',
  },
};

const systemAudioPermissionRequired = {
  /** 中文：故事展示对方系统音频缺少屏幕录制权限。 */
  routeId: 'other',
  sourceKind: 'system_audio',
  active: true,
  status: 'needs_user_action',
  rawStatus: 'denied',
  evidence: 'active_probe',
  action: 'open_settings',
  resultCode: 'needs_attention',
  checkedAt: Date.now(),
} satisfies SttSourcePermissionState;

export const SystemAudioPermissionRequired: Story = {
  args: {
    sourcePermission: systemAudioPermissionRequired,
    onRequestSourcePermission: () => undefined,
  },
};

const microphoneReady = {
  /** 中文：故事展示对方设备来源已通过麦克风权限检查。 */
  routeId: 'other',
  sourceKind: 'audio_device',
  active: true,
  status: 'available',
  rawStatus: 'granted',
  evidence: 'system_status',
  action: 'none',
  resultCode: 'ok',
  checkedAt: Date.now(),
} satisfies SttSourcePermissionState;

export const MicrophoneReady: Story = {
  args: {
    audioDevices: [
      { id: 'system', label: 'System Audio', isActive: false },
      { id: 'mic', label: 'External Mic', isActive: true },
    ],
    sourcePermission: microphoneReady,
  },
};
