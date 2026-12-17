// 中文：用本地模拟状态展示检查更新、下载进度和安装入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { SettingsSoftwareUpdateSection } from '../SettingsSoftwareUpdateSection';

const meta = {
  title: 'Renderer/Settings/SoftwareUpdateSection',
  component: SettingsSoftwareUpdateSection,
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
        className="min-h-screen p-6"
      >
        <div className="mx-auto max-w-2xl">
          <Story />
        </div>
      </ThemeScope>
    ),
  ],
  args: { version: '0.2.21' },
} satisfies Meta<typeof SettingsSoftwareUpdateSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const GitHubDefault: Story = {};

export const Checking: Story = {
  args: { status: 'checking' },
};

export const UpToDate: Story = {
  args: { status: 'upToDate' },
};

export const UpdateAvailable: Story = {
  args: { status: 'available', updateVersion: '0.2.22' },
};

export const Downloading: Story = {
  args: {
    status: 'downloading',
    updateVersion: '0.2.22',
    downloadPercent: 42,
  },
};

export const Downloaded: Story = {
  args: { status: 'downloaded', updateVersion: '0.2.22' },
};

export const AliyunOssSelected: Story = {
  args: { selectedSource: 'oss' },
};

export const SourcesUnavailable: Story = {
  args: { status: 'failed' },
};

const InteractiveUpdateFlow = () => {
  const [status, setStatus] = useState<
    'idle' | 'checking' | 'available' | 'downloading' | 'downloaded'
  >('idle');
  const [downloadPercent, setDownloadPercent] = useState(0);

  useEffect(() => {
    if (status !== 'downloading') return;

    let percent = 0;
    const timer = window.setInterval(() => {
      percent = Math.min(percent + 20, 100);
      setDownloadPercent(percent);
      if (percent === 100) {
        window.clearInterval(timer);
        setStatus('downloaded');
      }
    }, 350);

    return () => window.clearInterval(timer);
  }, [status]);

  const checkForUpdates = () => {
    setStatus('checking');
    window.setTimeout(() => setStatus('available'), 900);
  };

  const updateAction = () => {
    if (status === 'available') {
      setDownloadPercent(0);
      setStatus('downloading');
    }
  };

  return (
    <SettingsSoftwareUpdateSection
      version="0.2.21"
      status={status}
      updateVersion={
        status === 'idle' || status === 'checking' ? undefined : '0.2.22'
      }
      downloadPercent={downloadPercent}
      onCheckForUpdates={checkForUpdates}
      onUpdateAction={updateAction}
    />
  );
};

export const InteractiveFlow: Story = {
  render: () => <InteractiveUpdateFlow />,
};
