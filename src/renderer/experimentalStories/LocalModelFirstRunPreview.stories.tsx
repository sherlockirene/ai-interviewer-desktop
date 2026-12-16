// 中文：以正式主界面外壳预览本地模型首启提示、用途选择和状态栏进度。
import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import { InterviewEmptyGuide } from 'renderer/features/interview/ui/InterviewEmptyGuide';
import { PendingQuestionPanel } from 'renderer/features/interview/ui/PendingQuestionPanel';
import { MainScreenShell } from 'renderer/features/interview/ui/layout/MainScreenShell';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import { QuickControlsView } from 'renderer/features/stt/ui/quickControls/QuickControlsView';
import { StatusBar } from 'renderer/shared/ui';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { InterviewSession } from 'shared/interview-replay/types';
import {
  LocalModelFirstRunExperience,
  type LocalModelFirstRunStage,
} from './LocalModelFirstRunExperience';

const noop = () => undefined;

const SESSIONS: InterviewSession[] = [];
const NAV_ITEMS = [{ id: 'settings', label: '设置' }];
const STATUS_HINTS = ['⌘⇧H: 显示/隐藏窗口'];
const AUDIO_DEVICES = [
  { id: 'blackhole-2ch', label: 'BlackHole 2ch', isActive: true },
];

interface LocalModelFirstRunPreviewProps {
  /** 中文：让 Storybook 可直接落在每个首启引导状态。 */
  initialStage?: LocalModelFirstRunStage;
  /** 中文：由 Storybook 主题工具栏提供当前外观。 */
  themePreferences?: ThemePreferences;
}

function LocalModelFirstRunPreview({
  initialStage = 'hint',
}: LocalModelFirstRunPreviewProps) {
  return (
    <LocalModelFirstRunExperience initialStage={initialStage}>
      {({ notification, statusIndicator }) => (
        <MainScreenShell
          isReplayListCollapsed={false}
          sidebarWidthPercent={22}
          sidebar={
            <InterviewReplayList
              sessions={SESSIONS}
              selectedSessionId={null}
              query=""
              onQueryChange={noop}
              isCollapsed={false}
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
          content={
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
              <InterviewEmptyGuide onCreateSession={noop} />
            </div>
          }
          pendingQuestion={
            <PendingQuestionPanel
              selectedSessionId={null}
              sttState="idle"
              sttExecutionKind="local_session"
            />
          }
          statusBar={
            <StatusBar
              micState="idle"
              sttState="idle"
              shortTermMemoryEnabled={true}
              longTermMemoryState="on"
              afterLongTermMemoryStatus={statusIndicator}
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
          notifications={notification}
        />
      )}
    </LocalModelFirstRunExperience>
  );
}

const meta = {
  title: 'Experimental/Onboarding/Local Model First Run',
  component: LocalModelFirstRunPreview,
  parameters: {
    layout: 'fullscreen',
  },
  loaders: [
    async () => {
      await i18n.changeLanguage('zh-CN');
      return {};
    },
  ],
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={
          context.args.themePreferences ?? {
            mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
            accent: 'mint',
          }
        }
        className="h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof LocalModelFirstRunPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 首页保持可见，首启提示通过现有消息通知中心展示。 */
export const HomeWithHint: Story = {};

/** 用途选择浮层保留首页背景，模型信息作为次级说明。 */
export const ChooseCapabilities: Story = {
  args: { initialStage: 'selection' },
};

/** 下载后关闭选择浮层，紧凑进度进入长期记忆状态之后。 */
export const Downloading: Story = {
  args: { initialStage: 'downloading' },
};
