import type { ReactNode } from 'react';
// 面试者主链路整页展示组件：纯 presentation，由 state + viewState + 回调渲染。
// story（usePrototypeJourney 驱动，可交互）与宣传片（帧驱动 buildJourneyViewState，
// 无交互）共用这一份布局，保证像素级一致的单一事实来源、零漂移。
// File Size and Split Recommendation：本文件为单一职责的整页装配组件（仅渲染，
// 无状态机），略超 300 行属于内聚的展示编排，暂不拆分；若后续 story/视频派生更
// 多变体，可将 contextPanel 与阶段跳转条各自抽为子组件。
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewEmptyGuide } from 'renderer/features/interview/ui/InterviewEmptyGuide';
import { InterviewReplayDetail } from 'renderer/features/interview/ui/InterviewReplayDetail';
import { PendingQuestionPanel } from 'renderer/features/interview/ui/PendingQuestionPanel';
import type { TeleprompterScrollDriver } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterPanel';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import { InterviewContextPanel } from 'renderer/features/interview/ui/interviewContext/InterviewContextPanel';
import { MainScreenPanels } from 'renderer/features/interview/ui/layout/MainScreenPanels';
import { MainScreenShell } from 'renderer/features/interview/ui/layout/MainScreenShell';
import { ReplayFloatingControls } from 'renderer/features/interview/ui/layout/ReplayFloatingControls';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import { QuickControlsView } from 'renderer/features/stt/ui/quickControls/QuickControlsView';
import { StatusBar } from 'renderer/shared/ui';
import type { MemoryState } from 'renderer/shared/ui/StatusBar/StatusBar';
import type { InterviewSession } from 'shared/interview-replay/types';
import {
  PROTO_JOB_INFO,
  PROTO_JOB_RAW,
  PROTO_RESUME_INFO,
  PROTO_RESUME_RAW,
} from './prototypeContextFixtures';
import {
  PROTO_LOCAL_DEVICES,
  PROTO_REMOTE_DEVICES,
  PROTO_SESSIONS,
  PROTO_SESSION_ID,
} from './prototypeFixtures';
import {
  JOURNEY_PHASES,
  type JourneyActions,
  type JourneyPhase,
  type JourneyState,
} from './usePrototypeJourney';

const noop = () => undefined;

/** 原型内使用的静态文案：导航、状态提示、快捷控制与阶段跳转条标签。 */
const PROTO_TEXT = {
  navItems: [{ id: 'settings', label: '设置' }],
  statusHints: ['⌘⇧H: 显示/隐藏窗口'],
  quickControls: { toggle: '快捷控制', pin: '窗口置顶' },
  floating: { expand: '展开面试列表', create: '新建面试会话' },
  phaseBar: {
    label: '原型阶段',
    phases: [
      { phase: 'home', label: '首页' },
      { phase: 'session', label: '进入会话' },
      { phase: 'resume', label: '简历提取' },
      { phase: 'job', label: '岗位提取' },
      { phase: 'details', label: '展开详情' },
      { phase: 'devices', label: '设备选择' },
      { phase: 'listening', label: '聆听' },
      { phase: 'confirmed', label: '提问确认' },
      { phase: 'streaming', label: '流式回答' },
      { phase: 'completed', label: '回答完成' },
      { phase: 'answered', label: '记录回答' },
      { phase: 'cardReview', label: '单卡复盘' },
      { phase: 'sessionReview', label: '整轮复盘' },
    ] as Array<{ phase: JourneyPhase; label: string }>,
  },
};

/**
 * 聚焦模式窗口参数：真实产品在 Electron 里把窗口收到屏宽 25%（fallback 420，
 * settingsStoreDefaults）并 setOpacity(0.85) 透出桌面。Storybook/Remotion 无法
 * 缩放窗口，这里用容器宽度 + 透明度 + 桌面壁纸背景层等价还原视觉。
 */
const FOCUS_WIDTH_PX = 598; // 与聚焦窗口比例 0.325 等价（460×1.3）
const FOCUS_OPACITY = 0.85;

/**
 * MainScreenShell 内联了 width/height 的 vw/vh 值（无视父容器）。聚焦时用
 * !important 覆盖为 100%，令其收进外层固定宽度的整屏高列；外层已给 h-screen
 * 显式高度，故高度不会塌陷。
 */
const FOCUS_SHELL_OVERRIDE_CSS = [
  "[data-focus-mode='true'] {",
  '  width: 100% !important;',
  '  height: 100% !important;',
  '}',
].join('\n');

/** 聚焦时露出的桌面壁纸背景，使 0.85 透明度可见（模拟透出会议桌面）。 */
const FOCUS_DESKTOP_BACKDROP =
  'radial-gradient(120% 120% at 15% 10%, #2b3350 0%, #1b2036 42%, ' +
  '#0f1220 100%)';

export type MainScreenJourneyViewProps = {
  /** 旅程状态（story 由 hook 驱动，宣传片由帧映射构造）。 */
  state: JourneyState;
  /** 由 buildJourneyViewState(state) 派生的整页视图状态。 */
  viewState: InterviewViewState;
  /** 当前展示模式（standard / teleprompter / focus）。 */
  viewMode: TeleprompterViewMode;
  /** 面试列表是否折叠。 */
  isReplayListCollapsed: boolean;
  /** 是否显示右上角阶段跳转条（仅原型导航用，视频关闭）。 */
  showPhaseBar?: boolean;
  /** 旅程交互回调集合；视频侧全部传 noop。 */
  actions: JourneyActions;
  /** 切换展示模式。 */
  onViewModeChange: (mode: TeleprompterViewMode) => void;
  /** 折叠/展开面试列表。 */
  onReplayListCollapsedChange: (collapsed: boolean) => void;
  /** 跳转到指定阶段（阶段条、新建会话、选中会话触发）。 */
  onJumpToPhase: (phase: JourneyPhase) => void;
  /** 正式视频可让 Program 作为提词器唯一滚动驱动。 */
  teleprompterScrollDriver?: TeleprompterScrollDriver;
  /** 本集完整软件画面使用独立会话数据；省略时保持既有剧集默认值。 */
  sessions?: InterviewSession[];
  /** 本集会话标识；省略时仍由当前旅程阶段决定。 */
  selectedSessionId?: string | null;
  /** 设置入口；未提供时延续原 Story/视频的只展示行为。 */
  onOpenSettings?: () => void;
  /** 可选的真实账户入口；提供后使用生产侧栏的账户菜单布局。 */
  accountEntry?: ReactNode;
  /** 可覆盖本集工作台的转写统计；省略时保持既有剧集默认状态。 */
  sttBillingSummary?: {
    totalAttempts: number;
    successfulCommits: number;
    totalSeconds: number;
  };
  /** 可覆盖本集工作台的记忆开关快照；省略时保持既有剧集默认状态。 */
  shortTermMemoryEnabled?: boolean;
  longTermMemoryState?: MemoryState;
};

/** 当前阶段是否已到达目标阶段（基于 JOURNEY_PHASES 顺序）。 */
const phaseReached = (phase: JourneyPhase, target: JourneyPhase): boolean =>
  JOURNEY_PHASES.indexOf(phase) >= JOURNEY_PHASES.indexOf(target);

/** 整页可交互原型展示组件：由 state + viewState + 回调渲染真实产品组件。 */
export const MainScreenJourneyView = ({
  state,
  viewState,
  viewMode,
  isReplayListCollapsed,
  showPhaseBar = true,
  actions,
  onViewModeChange,
  onReplayListCollapsedChange,
  onJumpToPhase,
  teleprompterScrollDriver,
  sessions = PROTO_SESSIONS,
  selectedSessionId: selectedSessionIdOverride,
  onOpenSettings,
  accountEntry,
  sttBillingSummary = {
    totalAttempts: 3,
    successfulCommits: 3,
    totalSeconds: 61,
  },
  shortTermMemoryEnabled = true,
  longTermMemoryState = 'on',
}: MainScreenJourneyViewProps) => {
  const isFocus = viewMode === 'focus';
  const hasSession = state.phase !== 'home';
  const selectedSessionId = hasSession
    ? (selectedSessionIdOverride ?? sessions[0]?.id ?? PROTO_SESSION_ID)
    : null;
  const selectedSession = hasSession
    ? (sessions.find(session => session.id === selectedSessionId) ??
      PROTO_SESSIONS[0])
    : null;
  const capturing = viewState.stt.status === 'listening';
  // 简历提取开始后（showSummary 视图）岗位侧保持 raw 编辑，露出上传与
  // 提取按钮；岗位提取启动后交给 isLoading 优先渲染流式视图。
  const isJobRawEditing =
    state.resumeRun.status !== 'idle' && state.jobRun.status === 'idle';

  const contextPanel = (
    <InterviewContextPanel
      resume={state.resumeRun.status === 'done' ? PROTO_RESUME_INFO : null}
      job={state.jobRun.status === 'done' ? PROTO_JOB_INFO : null}
      draftResumeText={PROTO_RESUME_RAW}
      draftJobText={PROTO_JOB_RAW}
      isJobRawEditing={isJobRawEditing}
      isResumeLoading={state.resumeRun.status === 'loading'}
      isJobLoading={state.jobRun.status === 'loading'}
      resumeStatus={
        state.resumeRun.status === 'loading'
          ? 'loading'
          : state.resumeRun.status === 'done'
            ? 'success'
            : 'idle'
      }
      jobStatus={
        state.jobRun.status === 'loading'
          ? 'loading'
          : state.jobRun.status === 'done'
            ? 'success'
            : 'idle'
      }
      resumeExtractionModel="qwen-max"
      jobExtractionModel="qwen-max"
      onSubmitResumeExtract={actions.onSubmitResumeExtract}
      onSubmitJobExtract={actions.onSubmitJobExtract}
      collapsed={state.contextCollapsed || isFocus}
      onToggleCollapse={actions.onContextCollapsedChange}
      structuredDetailsExpanded={
        // details 阶段受控展开；其余阶段保持非受控（story 手动可切）。
        state.structuredDetailsExpanded ? true : undefined
      }
      sessionTitle={selectedSession?.title ?? PROTO_SESSIONS[0].title}
      onSessionTitleChange={noop}
    />
  );

  return (
    <div
      className="relative h-screen w-full overflow-hidden"
      style={isFocus ? { background: FOCUS_DESKTOP_BACKDROP } : undefined}
    >
      {isFocus ? <style>{FOCUS_SHELL_OVERRIDE_CSS}</style> : null}
      <div
        className="relative mx-auto h-full overflow-hidden transition-all duration-300"
        style={{
          width: isFocus ? FOCUS_WIDTH_PX : '100%',
          opacity: isFocus ? FOCUS_OPACITY : 1,
        }}
      >
        <MainScreenShell
          isReplayListCollapsed={isReplayListCollapsed}
          isFocusModeActive={isFocus}
          sidebarWidthPercent={22}
          sidebar={
            <div data-prep-replay-library className="h-full">
              <InterviewReplayList
                sessions={sessions}
                selectedSessionId={selectedSessionId}
                query=""
                onQueryChange={noop}
                isCollapsed={isReplayListCollapsed}
                onCollapse={() => onReplayListCollapsedChange(true)}
                onExpand={() => onReplayListCollapsedChange(false)}
                onCreateSession={() => onJumpToPhase('session')}
                navItems={accountEntry ? [] : PROTO_TEXT.navItems}
                footer={accountEntry}
                onNavSelect={itemId => {
                  if (itemId === 'settings') onOpenSettings?.();
                }}
                onSelectSession={sessionId => {
                  if (
                    sessionId === PROTO_SESSION_ID &&
                    state.phase === 'home'
                  ) {
                    onJumpToPhase('session');
                  }
                }}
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
            </div>
          }
          replayFloatingOverlay={
            isReplayListCollapsed ? (
              <ReplayFloatingControls
                expandLabel={PROTO_TEXT.floating.expand}
                createLabel={PROTO_TEXT.floating.create}
                onExpandReplayList={() => onReplayListCollapsedChange(false)}
                onCreateSession={() => onJumpToPhase('session')}
              />
            ) : null
          }
          content={
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto">
              {hasSession ? (
                <>
                  {contextPanel}
                  <MainScreenPanels
                    shouldShowHeaderBar={false}
                    title=""
                    description=""
                    className="w-full min-h-[32rem]"
                    detailPanel={
                      <InterviewReplayDetail
                        session={selectedSession}
                        overlayViewState={viewState}
                        isAlwaysOnTop={false}
                        showOverlayWhenEmpty={false}
                        pendingSttState={capturing ? 'capturing' : 'idle'}
                        sttBillingSummary={sttBillingSummary}
                        cardQuery=""
                        onCardQueryChange={noop}
                        onOverlayAction={actions.handleOverlayAction}
                        onUpdateSession={noop}
                        onUpdateCandidateAnswer={async (cardId, text) => {
                          actions.onUpdateCandidateAnswer(cardId, text);
                        }}
                        onGenerateSessionReview={
                          actions.onGenerateSessionReview
                        }
                        onCancelReviewGeneration={
                          actions.onCancelReviewGeneration
                        }
                        reviewStatus={state.sessionRun.status}
                        reviewProgress={state.sessionRun.progress}
                        reviewOutcome={state.reviewOutcome}
                        interviewContextEnabled={true}
                        audioPlaybackState={{
                          segmentId: state.playback?.segmentId ?? null,
                          status: state.playback?.status ?? 'idle',
                          progress: state.playback?.progress ?? 0,
                        }}
                        viewMode={viewMode}
                        onViewModeChange={onViewModeChange}
                        teleprompterScrollDriver={teleprompterScrollDriver}
                      />
                    }
                  />
                </>
              ) : (
                <InterviewEmptyGuide
                  onCreateSession={() => onJumpToPhase('session')}
                />
              )}
            </div>
          }
          pendingQuestion={
            <PendingQuestionPanel
              pendingQuestion={viewState.pendingQuestion}
              selectedSessionId={selectedSessionId}
              sttState={capturing ? 'capturing' : 'idle'}
              sttOperation="idle"
              sttExecutionKind="local_session"
              sttAudioLevel={state.sttLevel}
              partialTranscript={viewState.stt.partialText ?? null}
              finalTranscript={viewState.stt.finalText ?? null}
              onToggleStt={actions.onToggleStt}
              onGetAnswer={() => actions.onGetAnswer()}
              localAudioCaptureEnabled={state.localEnabled}
              localAudioDeviceId={state.localDeviceId}
              localAudioInputDetected={state.localVoicePulse}
              remoteAudioDeviceId={state.remoteDeviceId}
              localAudioDevices={PROTO_LOCAL_DEVICES}
              onLocalAudioCaptureEnabledChange={actions.onLocalEnabledChange}
              onLocalAudioDeviceChange={deviceId => {
                if (deviceId) actions.onLocalDeviceChange(deviceId);
              }}
              // 定格 story/宣传片：true 时强制展开；false 保持自然交互。
              localAudioPanelOpen={state.localPanelOpen ? true : undefined}
              localAudioDeviceSelectOpen={
                state.localSelectOpen ? true : undefined
              }
            />
          }
          statusBar={
            <StatusBar
              micState={capturing ? 'capturing' : 'idle'}
              sttState={capturing ? 'capturing' : 'idle'}
              shortTermMemoryEnabled={shortTermMemoryEnabled}
              longTermMemoryState={longTermMemoryState}
              hints={PROTO_TEXT.statusHints}
            />
          }
          dialogs={null}
          quickControls={
            <QuickControlsView
              audioDevices={PROTO_REMOTE_DEVICES.map(device => ({
                ...device,
                isActive: device.id === state.remoteDeviceId,
              }))}
              opacityPercent={100}
              isAlwaysOnTop={true}
              toggleLabel={PROTO_TEXT.quickControls.toggle}
              pinLabel={PROTO_TEXT.quickControls.pin}
              activeDeviceId={state.remoteDeviceId}
              isCollapsed={state.quickControlsCollapsed}
              audioDeviceSelectOpen={state.remoteSelectOpen ? true : undefined}
              onAudioDeviceSelect={actions.onRemoteDeviceSelect}
              onRefreshAudioDevices={noop}
              onOpacityChange={noop}
              onToggleAlwaysOnTop={noop}
              onToggleCollapsed={() =>
                actions.onQuickControlsCollapsedChange(
                  !state.quickControlsCollapsed
                )
              }
            />
          }
          notifications={null}
        />
      </div>
      {showPhaseBar ? (
        <nav
          aria-label={PROTO_TEXT.phaseBar.label}
          className="fixed right-3 top-3 z-50 flex max-w-[70vw] flex-wrap items-center gap-1 rounded-lg bg-zinc-900/85 px-2 py-1 ring-1 ring-zinc-700/60 backdrop-blur"
        >
          {PROTO_TEXT.phaseBar.phases.map(item => (
            <button
              key={item.phase}
              type="button"
              onClick={() => onJumpToPhase(item.phase)}
              className={[
                'rounded px-2 py-0.5 text-[11px] transition',
                item.phase === state.phase
                  ? 'bg-sky-500/25 text-sky-100'
                  : 'text-zinc-400 hover:bg-zinc-700/50 hover:text-zinc-200',
              ].join(' ')}
            >
              {item.label}
            </button>
          ))}
        </nav>
      ) : null}
    </div>
  );
};
