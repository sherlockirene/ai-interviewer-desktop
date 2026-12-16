// Storybook stories for the PendingQuestionPanel component.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import { PENDING_QUESTION_PANEL_TEXT } from '../pendingQuestionPanelText';
import { prepareModelCapabilityStory } from './modelCapabilityStoryFixtures';

const meta = {
  title: 'Renderer/Components/PendingQuestionPanel/PendingQuestionPanel',
  component: PendingQuestionPanel,
  tags: ['autodocs'],
  args: {
    sttState: 'idle',
    partialTranscript: null,
    finalTranscript: null,
  },
} satisfies Meta<typeof PendingQuestionPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

/** 中文：这些场景通过正式 Store 和模拟接口投影，不覆写产品样式。 */
export const VisionModel: Story = {
  beforeEach: () => prepareModelCapabilityStory('vision'),
};
export const TextOnlyModel: Story = {
  beforeEach: () => prepareModelCapabilityStory('text'),
};
export const CapabilityUnknown: Story = {
  beforeEach: () => prepareModelCapabilityStory('unknown'),
};
export const CapabilityLoading: Story = {
  beforeEach: () => prepareModelCapabilityStory('loading'),
};
export const CapabilityRetry: Story = {
  beforeEach: () => prepareModelCapabilityStory('failed'),
};
export const ReasoningFixed: Story = {
  beforeEach: () => prepareModelCapabilityStory('fixed'),
};

/** 中文：点击截图后取消，编辑器保持原样，不出现红色错误行。 */
export const ScreenshotCancelled: Story = {
  args: { onCaptureScreenshot: async () => undefined },
};

/** 中文：真实采集错误交给消息中心，编辑器不占用额外错误空间。 */
export const ScreenshotFailure: Story = {
  args: {
    onCaptureScreenshot: async () => {
      throw new Error('capture_display_unavailable');
    },
  },
};

export const MacosListening: Story = {
  args: {
    sttExecutionKind: 'local_session',
    sttState: 'capturing',
  },
};

export const MacosInlinePartial: Story = {
  args: {
    pendingQuestion: {
      text: '已确认的问题内容',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttExecutionKind: 'local_session',
    sttState: 'capturing',
    partialTranscript: '正在识别的临时尾部',
  },
};

export const MacosCommittedFinal: Story = {
  args: {
    pendingQuestion: {
      text: '已经直接写入待提交区的识别结果',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttExecutionKind: 'local_session',
    sttState: 'capturing',
    finalTranscript: '已经直接写入待提交区的识别结果',
  },
};

export const PendingDetected: Story = {
  args: {
    pendingQuestion: {
      text: 'How do you handle edge cases in distributed systems?',
      source: 'stt',
      timestamp: Date.now(),
    },
    sttState: 'capturing',
    partialTranscript: 'how do you handle edge cases',
    finalTranscript: 'how do you handle edge cases',
  },
};

export const FinalTranscript: Story = {
  args: {
    pendingQuestion: {
      text: 'Explain the difference between threads and processes.',
      source: 'stt',
      timestamp: Date.now(),
    },
    sttState: 'capturing',
    partialTranscript: null,
    finalTranscript: 'explain the difference between threads and processes',
  },
};

export const SttCaptureActive: Story = {
  args: {
    pendingQuestion: {
      text: '这是一条待发送的问题草稿',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttState: 'capturing',
    sttAudioLevel: 0.52,
    sttSpeechActive: true,
    sttWindowBufferedSec: 18,
    sttWindowDurationSec: 60,
    onCommitWindow: () => {},
    onPreviewAudio: () => {},
    onResetTranscript: () => {},
  },
};

export const SttCaptureSilenceBand: Story = {
  args: {
    pendingQuestion: {
      text: '这是静音段较多的采集窗口',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttState: 'capturing',
    sttAudioLevel: 0.16,
    sttSpeechActive: false,
    sttWindowBufferedSec: 37,
    sttWindowDurationSec: 60,
    onCommitWindow: () => {},
    onPreviewAudio: () => {},
    onResetTranscript: () => {},
  },
};

export const SttCommitRetry: Story = {
  args: {
    pendingQuestion: {
      text: '提交失败后的重试态',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttState: 'capturing',
    sttAudioLevel: 0.44,
    sttSpeechActive: true,
    sttWindowBufferedSec: 24,
    sttWindowDurationSec: 60,
    sttCommitFailed: true,
    onCommitWindow: () => {},
    onPreviewAudio: () => {},
    onResetTranscript: () => {},
  },
};

export const InterviewerCandidateAnswerDraft: Story = {
  args: {
    pendingQuestion: {
      text: '候选人回答：我会用缓存避免重复计算。',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttState: 'idle',
    modeLabel: PENDING_QUESTION_PANEL_TEXT.editor.candidateAnswerDraftLabel,
    sendLabel: PENDING_QUESTION_PANEL_TEXT.actions.submitForAssessment,
  },
};

export const InterviewerMissingActiveCard: Story = {
  args: {
    pendingQuestion: {
      text: '候选人回答：我会先分析瓶颈。',
      source: 'stt',
      timestamp: 1735689600000,
    },
    sttState: 'idle',
    modeLabel: PENDING_QUESTION_PANEL_TEXT.editor.candidateAnswerDraftLabel,
    helperText: PENDING_QUESTION_PANEL_TEXT.editor.missingActiveCardHint,
    sendLabel: PENDING_QUESTION_PANEL_TEXT.actions.submitForAssessment,
    submitDisabled: true,
  },
};

const localMicrophonePermissionRequired = {
  /** 中文：故事展示己方来源缺少麦克风权限，状态不影响对方来源。 */
  routeId: 'self',
  sourceKind: 'audio_device',
  active: true,
  status: 'needs_user_action',
  rawStatus: 'denied',
  evidence: 'system_status',
  action: 'open_settings',
  resultCode: 'needs_attention',
  checkedAt: Date.now(),
} satisfies SttSourcePermissionState;

export const LocalMicrophonePermissionRequired: Story = {
  args: {
    localAudioCaptureEnabled: true,
    localAudioDeviceId: 'local-mic',
    localAudioDevices: [{ deviceId: 'local-mic', label: 'MacBook Microphone' }],
    localAudioPermission: localMicrophonePermissionRequired,
    onRequestLocalAudioPermission: () => undefined,
    localAudioPanelOpen: true,
  },
};
