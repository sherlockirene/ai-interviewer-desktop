// Storybook 展示开发性能 Demo 的空闲、运行中和停止状态。

import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';

import { PerformanceIsolationDemoPage } from '../PerformanceIsolationDemoPage';
import { createPerformanceIsolationDemoRuntime } from '../performanceIsolationDemoStore';

const meta = {
  title: 'Renderer/Dev/PerformanceIsolationDemoPage',
  component: PerformanceIsolationDemoPage,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof PerformanceIsolationDemoPage>;

export default meta;

type Story = StoryObj<typeof meta>;

function RunningDemoStory() {
  const [runtime] = useState(() => createPerformanceIsolationDemoRuntime());

  useEffect(() => {
    runtime.start();
    return () => runtime.reset();
  }, [runtime]);

  return <PerformanceIsolationDemoPage runtime={runtime} />;
}

function StoppedDemoStory() {
  const [runtime] = useState(() => createPerformanceIsolationDemoRuntime());

  useEffect(() => {
    runtime.start();
    runtime.stop();
    return () => runtime.reset();
  }, [runtime]);

  return <PerformanceIsolationDemoPage runtime={runtime} />;
}

export const Idle: Story = {};

export const Running: Story = {
  render: () => <RunningDemoStory />,
};

export const Stopped: Story = {
  render: () => <StoppedDemoStory />,
};
