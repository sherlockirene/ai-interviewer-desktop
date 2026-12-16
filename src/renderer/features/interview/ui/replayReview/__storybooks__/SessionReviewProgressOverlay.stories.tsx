// 整轮复盘与评分阻塞式进度弹框的生产组件状态集合。

import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { SessionReviewProgressOverlay } from '../SessionReviewProgressOverlay';

const meta = {
  title: 'Renderer/Replay Review/Session Review Progress Overlay',
  component: SessionReviewProgressOverlay,
  parameters: { layout: 'fullscreen' },
  args: {
    onCancel: fn(),
  },
} satisfies Meta<typeof SessionReviewProgressOverlay>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 条件检查音频阶段；仅缺少问题或回答文本时才会实际调用 STT。 */
export const CompletingMissingAudioText: Story = {
  args: {
    mode: 'interviewer',
    progress: {
      phase: 'transcribing_audio',
      completed: 4,
      total: 12,
      currentCardIndex: 5,
    },
  },
};

/** 逐卡复盘阶段，使用真实完成数量与确定进度。 */
export const ReviewingCards: Story = {
  args: {
    mode: 'interviewee',
    progress: {
      phase: 'reviewing_cards',
      completed: 8,
      total: 12,
      currentCardIndex: 9,
    },
  },
};

/** 整轮汇总阶段，使用非确定轨道动效避免伪造百分比。 */
export const GeneratingSession: Story = {
  args: {
    mode: 'interviewer',
    progress: {
      phase: 'generating_session',
      completed: 12,
      total: 12,
    },
  },
};

/** 成功结束状态，用户确认后返回当前页面查看最新结果。 */
export const Completed: Story = {
  args: {
    mode: 'interviewee',
    status: 'ready',
    progress: {
      phase: 'generating_session',
      completed: 12,
      total: 12,
    },
    onClose: fn(),
  },
};

/** 音频检查失败；重试会从音频阶段恢复并继续后续阶段。 */
export const FailedWhileCheckingAudio: Story = {
  args: {
    mode: 'interviewer',
    status: 'error',
    progress: {
      phase: 'transcribing_audio',
      completed: 2,
      total: 12,
      currentCardIndex: 3,
    },
    errorMessage: '音频文本补齐暂时失败，请稍后重试。',
    onRetry: fn(),
    onClose: fn(),
  },
};

/** 逐卡复盘失败；已完成卡片保留，重试后继续汇总。 */
export const FailedWhileReviewingCards: Story = {
  args: {
    mode: 'interviewee',
    status: 'error',
    progress: {
      phase: 'reviewing_cards',
      completed: 8,
      total: 12,
      currentCardIndex: 9,
    },
    errorMessage: '单卡复盘暂时失败，请稍后重试。',
    onRetry: fn(),
    onClose: fn(),
  },
};

/** 整轮汇总失败；重试只重新执行整轮汇总。 */
export const FailedWhileGeneratingSession: Story = {
  args: {
    mode: 'interviewer',
    status: 'error',
    progress: {
      phase: 'generating_session',
      completed: 9,
      total: 12,
    },
    errorMessage: '模型服务暂时不可用，请稍后重试。',
    onRetry: fn(),
    onClose: fn(),
  },
};
