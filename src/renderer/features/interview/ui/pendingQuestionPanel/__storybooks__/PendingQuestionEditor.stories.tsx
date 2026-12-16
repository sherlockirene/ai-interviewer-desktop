// Storybook stories for PendingQuestionEditor.
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import {
  PendingQuestionEditor,
  type PendingQuestionEditorProps,
} from '../PendingQuestionEditor';

type PendingQuestionEditorStoryArgs = Omit<
  PendingQuestionEditorProps,
  'textareaRef' | 'onChange'
>;

const PendingQuestionEditorStory = (args: PendingQuestionEditorStoryArgs) => {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [draftText, setDraftText] = React.useState(args.draftText);

  React.useEffect(() => {
    setDraftText(args.draftText);
  }, [args.draftText]);

  return (
    <PendingQuestionEditor
      {...args}
      textareaRef={textareaRef}
      draftText={draftText}
      onChange={event => setDraftText(event.target.value)}
      onClear={() => setDraftText('')}
    />
  );
};

const meta = {
  title: 'Renderer/Components/PendingQuestionPanel/PendingQuestionEditor',
  component: PendingQuestionEditorStory,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="w-130">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    text: {
      label: 'Editable Pending Question Text Area',
      placeholder: 'Edit or paste the pending question...',
      ariaLabel: 'Pending question input',
      sendAiRequestLabel: 'Send AI request',
      commitAndSendLabel: 'Commit and send',
      screenshotLabel: 'Capture screenshot',
      directImageLabel: 'Direct image',
      ocrThenAskLabel: 'OCR then ask',
      reasoningModeLabel: '思考模式',
      reasoningCompactLabel: '思考',
      localAudioCaptureLabel: '捕获己方音频',
      localAudioDeviceLabel: '己方音频设备',
      localAudioSelectDeviceLabel: '请选择本地麦克风',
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
      localAudioArmedLabel: '己方音频待捕获',
      localAudioCapturingLabel: '己方音频捕获中',
      localAudioInputDetectedLabel: '检测到音频输入',
      sttStartLabel: 'Start STT listening',
      sttStopLabel: 'Stop STT listening',
      clearLabel: 'Clear',
    },
    draftText: 'Explain event loop in Node.js.',
    textareaHeight: 96,
    isTextareaScrollable: false,
    canSubmit: true,
    sttControlEnabled: true,
    isSttCapturing: false,
    onKeyDown: () => undefined,
    onClear: () => undefined,
    onCaptureScreenshot: () => undefined,
    onToggleStt: () => undefined,
    onGetAnswer: () => undefined,
  },
} satisfies Meta<typeof PendingQuestionEditorStory>;

export default meta;

/** 中文：与真实 Pending 页面同一固定状态投影，按钮不可切换。 */
export const ReasoningFixedOn: StoryObj<typeof meta> = {
  args: {
    reasoningSupported: true,
    reasoningEnabled: true,
    reasoningFixed: true,
    text: { ...meta.args.text, reasoningFixedLabel: '思考模式：固定开启' },
  },
};
export const ReasoningFixedOff: StoryObj<typeof meta> = {
  args: {
    reasoningSupported: true,
    reasoningEnabled: false,
    reasoningFixed: true,
    text: { ...meta.args.text, reasoningFixedLabel: '思考模式：固定关闭' },
  },
};

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    draftText: '',
    canSubmit: false,
    textareaHeight: null,
  },
};

export const Sending: Story = {
  args: {
    isSubmitting: true,
  },
};

export const SttStarting: Story = {
  args: {
    sttOperation: 'starting',
  },
};
