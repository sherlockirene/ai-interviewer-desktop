// E02 整程外壳：把复习计划各阶段内容装进真实主屏 MainScreenShell，
// 侧栏为面试会话列表、底部为待答问题通道与状态栏、右下角为快捷控制，
// 还原「整个程序全貌」。供 directions/destination/generating 等
// 未使用工作区壳 / 复习页壳的阶段复用，让宣传片以完整软件形态开场。
import type { ReactNode } from 'react';
import { PendingQuestionPanel } from 'renderer/features/interview/ui/PendingQuestionPanel';
import { MainScreenShell } from 'renderer/features/interview/ui/layout/MainScreenShell';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import { QuickControlsView } from 'renderer/features/stt/ui/quickControls/QuickControlsView';
import { StatusBar } from 'renderer/shared/ui';
import {
  reviewPlanProgramAudioDevices,
  reviewPlanProgramNavItems,
  reviewPlanProgramSelectedSessionId,
  reviewPlanProgramSessions,
  reviewPlanProgramStatusHints,
} from './fixtures';

const noop = () => undefined;

/** 整程外壳参数：仅需注入内容区内容，其余槽位为真实主屏的稳定布景。 */
export interface ReviewPlanProgramSceneProps {
  /** 内容区（复盘页 / 方向建议 / 生成遮罩等）要渲染的内容。 */
  content: ReactNode;
}

/** 用真实主屏壳承载复习计划阶段内容，呈现整个程序全貌。 */
export const ReviewPlanProgramScene = ({
  content,
}: ReviewPlanProgramSceneProps) => (
  <MainScreenShell
    dialogs={null}
    isReplayListCollapsed={false}
    notifications={null}
    sidebarWidthPercent={22}
    sidebar={
      <InterviewReplayList
        interviewMode="interviewee"
        isBulkMode={false}
        isCollapsed={false}
        navItems={reviewPlanProgramNavItems}
        onCancelDelete={noop}
        onClearSelection={noop}
        onCloseMenu={noop}
        onCollapse={noop}
        onConfirmDelete={noop}
        onCreateSession={noop}
        onExpand={noop}
        onInterviewModeChange={noop}
        onLoadMoreSessions={noop}
        onRetryLoadSessions={noop}
        onNavSelect={noop}
        onOpenMenu={noop}
        onQueryChange={noop}
        onRequestDelete={noop}
        onSelectAllSessions={noop}
        onSelectSession={noop}
        onToggleBulkMode={noop}
        onToggleSessionSelection={noop}
        openMenuSessionId={null}
        pendingDeleteIds={[]}
        query=""
        selectedSessionId={reviewPlanProgramSelectedSessionId}
        selectedSessionIds={[]}
        sessions={reviewPlanProgramSessions}
        sessionsHasMore={false}
        sessionsStatus="ready"
      />
    }
    content={
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
        {content}
      </div>
    }
    pendingQuestion={
      <PendingQuestionPanel
        finalTranscript={null}
        partialTranscript={null}
        selectedSessionId={reviewPlanProgramSelectedSessionId}
        sttExecutionKind="local_session"
        sttState="idle"
      />
    }
    statusBar={
      <StatusBar
        hints={reviewPlanProgramStatusHints}
        longTermMemoryState="on"
        micState="idle"
        shortTermMemoryEnabled={true}
        sttState="idle"
      />
    }
    quickControls={
      <QuickControlsView
        activeDeviceId="blackhole-2ch"
        audioDevices={reviewPlanProgramAudioDevices}
        isAlwaysOnTop={true}
        isCollapsed={true}
        onAudioDeviceSelect={noop}
        onOpacityChange={noop}
        onRefreshAudioDevices={noop}
        onToggleAlwaysOnTop={noop}
        onToggleCollapsed={noop}
        opacityPercent={100}
        pinLabel="窗口置顶"
        toggleLabel="快捷控制"
      />
    }
  />
);
