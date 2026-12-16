// 真实程序流程合集：按最新交互链路整页展示 InterviewOverlay。
// 覆盖 macOS 内联草稿流（partial 在输入框下方 → final 进输入框）、
// 发送后 requesting/streaming/completed、提词器 focus 特写、
// 本机音频采集态与面试官模式，作为宣传片与人工验收的单一视觉基准。
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewOverlay } from 'renderer/features/interview/ui';
import {
  CARD_ID,
  COMPLETED_AI,
  QUESTION,
  STREAMING_AI,
  buildCards,
} from 'renderer/videoStories/interview/journey-v1/realflowFixtures';

const meta = {
  title: 'Renderer/Components/InterviewOverlay/InterviewOverlayRealFlow',
  component: InterviewOverlay,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="mx-auto w-full max-w-[720px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    viewState: {
      status: 'capturing',
      stt: { status: 'listening' },
      ai: { status: 'idle' },
    },
    sttExecutionKind: 'local_session',
    isAlwaysOnTop: false,
    onUserAction: () => undefined,
  },
} satisfies Meta<typeof InterviewOverlay>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 段 1 · 监听中：partial 识别文本以灰色斜体内联草稿出现在输入框下方。 */
export const MacosListeningInlineDraft: Story = {
  args: {
    viewState: {
      status: 'capturing',
      stt: { status: 'listening', partialText: '如何保证缓存与数' },
      ai: { status: 'idle' },
    },
  },
};

/** 段 2 · 问题确认：final 写入待提交输入框，内联草稿消失，等待发送。 */
export const MacosQuestionConfirmed: Story = {
  args: {
    viewState: {
      status: 'capturing',
      stt: { status: 'listening', finalText: QUESTION },
      ai: { status: 'idle' },
      pendingQuestion: {
        text: QUESTION,
        source: 'stt',
        timestamp: 1735689600000,
      },
    },
  },
};

/** 段 3a · 点击发送后：问题成卡，AI 进入 requesting。 */
export const RequestingAnswer: Story = {
  args: {
    viewState: {
      status: 'awaiting_ai',
      stt: { status: 'listening' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: QUESTION,
        cardId: CARD_ID,
      },
      cards: buildCards(false),
    },
  },
};

/** 段 3b · 流式生成：答案按 summary → keyPoints → explanation 顺序流出。 */
export const StreamingAnswer: Story = {
  args: {
    viewState: {
      status: 'awaiting_ai',
      stt: { status: 'listening' },
      ai: STREAMING_AI,
      cards: buildCards(false),
    },
  },
};

/** 段 4 · 完成：完整答案 + 底部操作条（编辑 / 重新生成 / 更多）。 */
export const AnswerCompleted: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: { status: 'listening' },
      ai: COMPLETED_AI,
      cards: buildCards(true),
    },
  },
};

/** 段 5 · 提词器专注模式：focus 视图全屏大字号提词面板。 */
export const TeleprompterFocus: Story = {
  args: {
    viewMode: 'focus',
    viewState: {
      status: 'generated',
      stt: { status: 'listening' },
      ai: COMPLETED_AI,
      cards: buildCards(true),
    },
  },
};

/** 本机音频采集开启：麦克风开关按下态 + 工具栏"采集中"状态标签。 */
export const LocalAudioCapturing: Story = {
  args: {
    localAudioCaptureEnabled: true,
    localAudioInputDetected: true,
    viewState: {
      status: 'capturing',
      stt: { status: 'listening', partialText: '如何保证缓存与数' },
      ai: { status: 'idle' },
    },
  },
};

/** 面试官模式：同一输入框语义变为候选人回答草稿，按钮变"提交评估"。 */
export const InterviewerCandidateAnswerDraft: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: { status: 'listening' },
      ai: COMPLETED_AI,
      interviewMode: 'interviewer',
      pendingQuestion: {
        text: '候选人回答：我会用先更新库再删缓存，并加延迟双删兜底。',
        source: 'stt',
        timestamp: 1735689600000,
      },
      cards: buildCards(true),
    },
  },
};

/** 面试官模式无活动卡：提交禁用并给出缺卡提示。 */
export const InterviewerMissingActiveCard: Story = {
  args: {
    viewState: {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      interviewMode: 'interviewer',
      pendingQuestion: {
        text: '候选人回答：我会先分析瓶颈。',
        source: 'stt',
        timestamp: 1735689600000,
      },
      cards: { all: [], activeCardId: null, totalCount: 0, hasMore: false },
    },
  },
};
