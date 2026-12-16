import type { Meta, StoryObj } from '@storybook/react-vite';

import type {
  SttSourcePermissionCopy,
  SttSourcePermissionState,
} from 'renderer/features/stt/model/sttSourcePermissionModel';
import { SttSourcePermissionStatus } from '../SttSourcePermissionStatus';

/** 中文：Storybook 使用的来源权限文案，覆盖 Quick Control 和 pending 的公共展示契约。 */
const COPY: SttSourcePermissionCopy = {
  statusLabels: {
    checking: '检查中',
    needsVerification: '待验证',
    available: '已就绪',
    needsUserAction: '需要处理',
    unavailable: '不可用',
  },
  checking: '正在检查音频来源权限',
  verificationRequired: '系统权限已授权，请重新检测音频来源',
  ready: '音频来源已就绪',
  microphoneRequired: '需要麦克风权限',
  systemAudioRequired: '捕获系统音频需要屏幕录制权限',
  unavailable: '所选音频来源不可用',
  request: '请求授权',
  openSettings: '打开系统设置',
  retry: '重新检测',
  switchSource: '更换音频来源',
};

/** 中文：构造矩阵故事中的单个来源状态。 */
const createState = (
  overrides: Partial<SttSourcePermissionState>
): SttSourcePermissionState => ({
  routeId: 'other',
  sourceKind: 'system_audio',
  active: true,
  status: 'needs_user_action',
  rawStatus: 'denied',
  evidence: 'active_probe',
  action: 'open_settings',
  resultCode: 'needs_attention',
  checkedAt: Date.now(),
  ...overrides,
});

const meta = {
  title: 'Renderer/Components/STT/SttSourcePermissionStatus',
  component: SttSourcePermissionStatus,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-32 w-full bg-zinc-950 p-6 text-zinc-100">
        <Story />
      </div>
    ),
  ],
  args: {
    copy: COPY,
    testId: 'storybook-stt-source-permission',
    onAction: () => undefined,
  },
} satisfies Meta<typeof SttSourcePermissionStatus>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SystemAudioNeedsAction: Story = {
  args: {
    state: createState({
      routeId: 'other',
      sourceKind: 'system_audio',
      status: 'needs_user_action',
      action: 'open_settings',
    }),
  },
};

export const LocalMicrophoneReady: Story = {
  args: {
    state: createState({
      routeId: 'self',
      sourceKind: 'audio_device',
      status: 'available',
      rawStatus: 'granted',
      evidence: 'system_status',
      action: 'none',
    }),
  },
};

export const Checking: Story = {
  args: {
    state: createState({
      status: 'checking',
      rawStatus: null,
      evidence: null,
      action: 'none',
      resultCode: null,
      checkedAt: null,
    }),
  },
};

export const NeedsVerification: Story = {
  args: {
    state: createState({
      status: 'needs_verification',
      rawStatus: 'granted',
      evidence: 'system_status',
      action: 'retry',
    }),
  },
};

export const Unavailable: Story = {
  args: {
    state: createState({
      status: 'unavailable',
      rawStatus: 'unavailable',
      action: 'switch_source',
      resultCode: 'unsupported_platform',
    }),
  },
};
