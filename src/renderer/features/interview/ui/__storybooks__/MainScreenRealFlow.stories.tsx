// 整页真实旅程合集：以 MainScreenShell 复刻软件全貌，从首页空态进入，
// 依次展示 选中会话 → macOS 内联草稿聆听 → 确认提问 → 流式回答 → 完成
// → 提词器专注模式。pending 面板位于真实的底部悬浮通道
// （main-shell-pending-lane：内容区之下、状态栏之上），
// 作为宣传片"主页优先"叙事与人工验收的整页视觉基准。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';

import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewOverlay } from 'renderer/features/interview/ui';
import { InterviewEmptyGuide } from 'renderer/features/interview/ui/InterviewEmptyGuide';
import { PendingQuestionPanel } from 'renderer/features/interview/ui/PendingQuestionPanel';
import { MainScreenShell } from 'renderer/features/interview/ui/layout/MainScreenShell';
import { ReplayFloatingControls } from 'renderer/features/interview/ui/layout/ReplayFloatingControls';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import { QuickControlsView } from 'renderer/features/stt/ui/quickControls/QuickControlsView';
import { StatusBar } from 'renderer/shared/ui';
import {
  COMPLETED_AI,
  QUESTION,
  STREAMING_AI,
  buildCards,
} from 'renderer/videoStories/interview/journey-v1/realflowFixtures';
import type { InterviewSession } from 'shared/interview-replay/types';

const noop = () => undefined;

const SELECTED_SESSION_ID = 'session-realflow-1';

/** 侧栏会话列表 fixture：选中项即宣传片主线会话。 */
const SESSIONS: InterviewSession[] = [
  {
    id: SELECTED_SESSION_ID,
    title: '后端一面 · Redis 缓存专题',
    description: '',
    interviewer: '',
    startedAt: 1735689600000,
    endedAt: null,
    tags: [],
    metadata: {},
  },
  {
    id: 'session-realflow-2',
    title: '系统设计 · 订单幂等与削峰',
    description: '',
    interviewer: '',
    startedAt: 1735603200000,
    endedAt: 1735606800000,
    tags: [],
    metadata: {},
  },
  {
    id: 'session-realflow-3',
    title: '行为面 · 项目深挖复盘',
    description: '',
    interviewer: '',
    startedAt: 1735516800000,
    endedAt: 1735520400000,
    tags: [],
    metadata: {},
  },
];

const NAV_ITEMS = [{ id: 'settings', label: '设置' }];

const STATUS_HINTS = ['⌘⇧H: 显示/隐藏窗口'];

const AUDIO_DEVICES = [
  { id: 'blackhole-2ch', label: 'BlackHole 2ch', isActive: true },
];

type MainScreenSceneProps = {
  /** 当前选中会话；null 表示停留在首页空态。 */
  selectedSessionId: string | null;
  /** 内容区 InterviewOverlay 消费的应用视图状态。 */
  viewState: InterviewViewState;
  /** 提词器视图模式；focus 时整页进入专注布局。 */
  viewMode?: 'standard' | 'focus';
  /** 侧栏是否折叠（专注模式下折叠并显示悬浮控制）。 */
  isReplayListCollapsed?: boolean;
  /** 底部 pending 面板的采集状态。 */
  pendingSttState?: 'idle' | 'capturing' | 'error';
  /** 本机音频采集开关（透传给 pending 面板工具栏）。 */
  localAudioCaptureEnabled?: boolean;
  /** 采集中是否检测到本机音频输入。 */
  localAudioInputDetected?: boolean;
};

/** 整页场景组合：与 MainScreen.view 同构的纯 props 布景。 */
const MainScreenScene = ({
  selectedSessionId,
  viewState,
  viewMode = 'standard',
  isReplayListCollapsed = false,
  pendingSttState = 'idle',
  localAudioCaptureEnabled = false,
  localAudioInputDetected = false,
}: MainScreenSceneProps) => {
  const hasSession = selectedSessionId !== null;
  const capturing = pendingSttState === 'capturing';

  return (
    <MainScreenShell
      isReplayListCollapsed={isReplayListCollapsed}
      isFocusModeActive={viewMode === 'focus'}
      sidebarWidthPercent={22}
      sidebar={
        <InterviewReplayList
          sessions={SESSIONS}
          selectedSessionId={selectedSessionId}
          query=""
          onQueryChange={noop}
          isCollapsed={isReplayListCollapsed}
          onCollapse={noop}
          onExpand={noop}
          onCreateSession={noop}
          navItems={NAV_ITEMS}
          onNavSelect={noop}
          onSelectSession={noop}
          isBulkMode={false}
          selectedSessionIds={[]}
          pendingDeleteIds={[]}
          openMenuSessionId={null}
          onToggleBulkMode={noop}
          onToggleSessionSelection={noop}
          onSelectAllSessions={noop}
          onClearSelection={noop}
          onOpenMenu={noop}
          onCloseMenu={noop}
          onRequestDelete={noop}
          onConfirmDelete={noop}
          onCancelDelete={noop}
          onLoadMoreSessions={noop}
          onRetryLoadSessions={noop}
          sessionsHasMore={false}
          sessionsStatus="ready"
          interviewMode="interviewee"
          onInterviewModeChange={noop}
        />
      }
      replayFloatingOverlay={
        isReplayListCollapsed ? (
          <ReplayFloatingControls
            expandLabel="展开面试列表"
            createLabel="新建面试会话"
            onExpandReplayList={noop}
            onCreateSession={noop}
          />
        ) : null
      }
      content={
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          {hasSession ? (
            <div
              data-replay-overlay-viewport
              className="max-h-[44rem] overflow-hidden"
            >
              <InterviewOverlay
                viewState={viewState}
                viewMode={viewMode}
                sttExecutionKind="local_session"
                showPendingQuestionPanel={false}
                isAlwaysOnTop={false}
                onUserAction={noop}
              />
            </div>
          ) : (
            <InterviewEmptyGuide onCreateSession={noop} />
          )}
        </div>
      }
      pendingQuestion={
        <PendingQuestionPanel
          pendingQuestion={viewState.pendingQuestion}
          selectedSessionId={selectedSessionId}
          sttState={pendingSttState}
          sttExecutionKind="local_session"
          partialTranscript={viewState.stt.partialText ?? null}
          finalTranscript={viewState.stt.finalText ?? null}
          localAudioCaptureEnabled={localAudioCaptureEnabled}
          localAudioInputDetected={localAudioInputDetected}
        />
      }
      statusBar={
        <StatusBar
          micState={capturing ? 'capturing' : 'idle'}
          sttState={capturing ? 'capturing' : 'idle'}
          shortTermMemoryEnabled={true}
          longTermMemoryState="on"
          hints={STATUS_HINTS}
        />
      }
      dialogs={null}
      quickControls={
        <QuickControlsView
          audioDevices={AUDIO_DEVICES}
          opacityPercent={100}
          isAlwaysOnTop={true}
          toggleLabel="快捷控制"
          pinLabel="窗口置顶"
          activeDeviceId="blackhole-2ch"
          isCollapsed={true}
          onAudioDeviceSelect={noop}
          onRefreshAudioDevices={noop}
          onOpacityChange={noop}
          onToggleAlwaysOnTop={noop}
          onToggleCollapsed={noop}
        />
      }
      notifications={null}
    />
  );
};

const meta = {
  title: 'Renderer/Components/Interview/MainScreenRealFlow',
  component: MainScreenScene,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    selectedSessionId: SELECTED_SESSION_ID,
    viewState: {
      status: 'capturing',
      stt: { status: 'listening' },
      ai: { status: 'idle' },
    },
  },
} satisfies Meta<typeof MainScreenScene>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 旅程 0 · 首页进入：空态引导 + 侧栏会话列表 + 底部 pending 通道。 */
export const HomeEntry: Story = {
  args: {
    selectedSessionId: null,
    viewState: {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
    },
  },
};

/** 复用正式首页各消费者，隔离主题仅提供同一套色表。 */
export const LightHome: Story = {
  ...HomeEntry,
  decorators: [
    Story => (
      <ThemeScope preferences={{ mode: 'light', accent: 'mint' }}>
        <Story />
      </ThemeScope>
    ),
  ],
};
export const DarkHome: Story = {
  ...HomeEntry,
  decorators: [
    Story => (
      <ThemeScope preferences={{ mode: 'dark', accent: 'mint' }}>
        <Story />
      </ThemeScope>
    ),
  ],
};

/** 旅程 1 · 聆听中：macOS 内联草稿出现在底部悬浮 pending 面板内。 */
export const SessionListeningInlineDraft: Story = {
  args: {
    pendingSttState: 'capturing',
    viewState: {
      status: 'capturing',
      stt: { status: 'listening', partialText: '如何保证缓存与数' },
      ai: { status: 'idle' },
    },
  },
};

/** 旅程 2 · 问题确认：final 写入底部输入框，等待发送。 */
export const QuestionConfirmed: Story = {
  args: {
    pendingSttState: 'capturing',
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

/** 旅程 3 · 流式回答：内容区卡片按 summary → keyPoints → explanation 流出。 */
export const StreamingAnswer: Story = {
  args: {
    pendingSttState: 'capturing',
    viewState: {
      status: 'awaiting_ai',
      stt: { status: 'listening' },
      ai: STREAMING_AI,
      cards: buildCards(false),
    },
  },
};

/** 旅程 4 · 回答完成：完整答案卡片 + 性能指标。 */
export const AnswerCompleted: Story = {
  args: {
    pendingSttState: 'capturing',
    viewState: {
      status: 'generated',
      stt: { status: 'listening' },
      ai: COMPLETED_AI,
      cards: buildCards(true),
    },
  },
};

/** 旅程 5 · 提词器专注：侧栏折叠 + 悬浮控制 + focus 大字号提词。 */
export const TeleprompterFocus: Story = {
  args: {
    viewMode: 'focus',
    isReplayListCollapsed: true,
    pendingSttState: 'capturing',
    viewState: {
      status: 'generated',
      stt: { status: 'listening' },
      ai: COMPLETED_AI,
      cards: buildCards(true),
    },
  },
};

/** 本机音频采集开启：底部工具栏麦克风按下态 + 采集状态标签。 */
export const LocalAudioCapturing: Story = {
  args: {
    pendingSttState: 'capturing',
    localAudioCaptureEnabled: true,
    localAudioInputDetected: true,
    viewState: {
      status: 'capturing',
      stt: { status: 'listening', partialText: '如何保证缓存与数' },
      ai: { status: 'idle' },
    },
  },
};
