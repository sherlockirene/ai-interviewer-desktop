import type { Meta, StoryObj } from '@storybook/react-vite';
// 中文：体验己方音频设备浮层的连续 hover 热区和独立捕获开关。
import { useState } from 'react';
import {
  LocalAudioCaptureControl,
  type LocalAudioCaptureControlText,
} from 'renderer/features/interview/ui/pendingQuestionPanel/LocalAudioCaptureControl';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './localAudioCaptureHover.css';

const text: LocalAudioCaptureControlText = {
  localAudioCaptureLabel: '捕获己方音频',
  localAudioDeviceLabel: '己方音频输入',
  localAudioSelectDeviceLabel: '选择输入设备',
  localAudioNoDeviceLabel: '暂无可用设备',
  localAudioPermissionChecking: '正在检查麦克风权限',
  localAudioPermissionReady: '麦克风权限已就绪',
  localAudioPermissionRequired: '需要麦克风权限',
  localAudioPermissionUnavailable: '麦克风不可用',
  localAudioPermissionRequest: '请求麦克风权限',
  localAudioPermissionOpenSettings: '打开系统设置',
  localAudioPermissionRetry: '重新检测',
  localAudioPermissionSwitchSource: '更换音频来源',
  localAudioPermissionStatusLabels: {
    checking: '检查中',
    needsVerification: '待验证',
    available: '已就绪',
    needsUserAction: '需要处理',
    unavailable: '不可用',
  },
};

const devices = [
  { deviceId: 'macbook-mic', label: 'MacBook Pro 麦克风' },
  { deviceId: 'airpods-mic', label: 'AirPods Pro' },
  { deviceId: 'usb-mic', label: 'USB 麦克风' },
];

export const LocalAudioCaptureHoverPreview = () => {
  const [enabled, setEnabled] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(
    'macbook-mic'
  );

  return (
    <main className="local-audio-hover-prototype">
      <div className="lahp-frame">
        <header className="lahp-heading">
          <span>复习练习 · 待回答</span>
          <span>第 1 / 5 题</span>
        </header>
        <section className="lahp-editor" aria-label="回答练习预览">
          <span className="lahp-question-label">问题</span>
          <h1 className="lahp-question">
            高并发场景下，你会如何设计缓存与限流方案？
          </h1>
          <div className="lahp-answer">
            <span className="lahp-answer-label">练习回答</span>
            <p>
              可以先从缓存策略、热点保护与请求限流三个方面展开，再说明如何观察效果。
            </p>
          </div>
          <div className="lahp-toolbar">
            <div className="lahp-audio-tools">
              <span>己方音频</span>
              <div className="local-audio-hover-prototype__control">
                <LocalAudioCaptureControl
                  text={text}
                  enabled={enabled}
                  selectedDeviceId={selectedDeviceId}
                  remoteDeviceId={null}
                  devices={devices}
                  onEnabledChange={setEnabled}
                  onDeviceChange={setSelectedDeviceId}
                />
              </div>
              <span className="lahp-status" data-enabled={enabled}>
                {enabled ? '捕获已开启' : '捕获已关闭'}
              </span>
            </div>
            <button className="lahp-start-button" type="button">
              开始转写
            </button>
          </div>
        </section>
        <p className="lahp-instruction">
          将鼠标移到麦克风图标查看设备；移入浮层可切换，离开整组控件后浮层收起。
        </p>
      </div>
    </main>
  );
};

const meta = {
  title: 'Experimental/Interview/Local Audio Hover',
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'audioControlDesktop',
      viewports: {
        audioControlDesktop: {
          name: 'Desktop App · 1440 × 900',
          styles: { width: '1440px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'blue',
        }}
        className="min-h-screen w-full"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const HoverToInspectAndSelect: Story = {
  render: () => <LocalAudioCaptureHoverPreview />,
};
