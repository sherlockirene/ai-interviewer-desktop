// 可交互整页原型 story：薄壳。旅程状态机在 usePrototypeJourney，整页布局在
// 展示组件 MainScreenJourneyView（story 与宣传片共用同一份，单一事实来源）。
// 本壳仅负责：接线 hook、维护 story 本地 UI 状态（展示模式/列表折叠）、把聚焦
// 进出的布局快照与阶段跳转编排交给展示组件的回调。
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { MemoryRouter } from 'react-router-dom';

import type { SessionReviewProgressPhase } from 'renderer/application/types/InterviewReplayTypes';
import type { TeleprompterViewMode } from 'renderer/features/interview/ui/answerArea/teleprompter/TeleprompterViewToggle';
import {
  type JourneyPhase,
  type JourneyState,
  MainScreenJourneyView,
  usePrototypeJourney,
} from 'renderer/videoStories/interview/journey-v1';

type MainScreenPrototypeProps = {
  /** 初始阶段；story 可直接落到任一旅程节点。 */
  initialPhase?: JourneyPhase;
  /** 是否显示右上角的阶段跳转条（仅原型导航用）。 */
  showPhaseBar?: boolean;
  /** 定格某个整轮复盘阶段：挂起全局进度弹框，逐帧展示三阶段。 */
  frozenReviewPhase?: SessionReviewProgressPhase;
  /** 初始状态覆盖：定格展开设备下拉/local 浮层等受控 UI。 */
  initialOverrides?: Partial<JourneyState>;
  /** 初始展示模式：直达提词器/聚焦模式验收（默认 standard）。 */
  initialViewMode?: TeleprompterViewMode;
};

/** 整页可交互原型：旅程状态机 + 本地 UI 状态 + 共享展示组件。 */
const MainScreenPrototype = ({
  initialPhase = 'home',
  showPhaseBar = true,
  frozenReviewPhase,
  initialOverrides,
  initialViewMode = 'standard',
}: MainScreenPrototypeProps) => {
  const journey = usePrototypeJourney(
    initialPhase,
    frozenReviewPhase,
    initialOverrides
  );

  // 初始即聚焦时同步收窄布局（与运行时进入聚焦的编排一致）。
  const [isReplayListCollapsed, setIsReplayListCollapsed] = React.useState(
    initialViewMode === 'focus'
  );
  const [viewMode, setViewMode] =
    React.useState<TeleprompterViewMode>(initialViewMode);
  /** 进入聚焦时快照布局，退出时恢复。 */
  const focusSnapshotRef = React.useRef<{
    replayListCollapsed: boolean;
  } | null>(null);

  /** 聚焦模式切换：进入时收窄布局，退出后恢复之前的布局。 */
  const handleViewModeChange = React.useCallback(
    (mode: TeleprompterViewMode) => {
      setViewMode(current => {
        if (mode === 'focus' && current !== 'focus') {
          focusSnapshotRef.current = {
            replayListCollapsed: isReplayListCollapsed,
          };
          setIsReplayListCollapsed(true);
        }
        if (mode !== 'focus' && current === 'focus') {
          setIsReplayListCollapsed(
            focusSnapshotRef.current?.replayListCollapsed ?? false
          );
          focusSnapshotRef.current = null;
        }
        return mode;
      });
    },
    [isReplayListCollapsed]
  );

  /** 阶段跳转：重置旅程状态并退出聚焦。 */
  const jumpTo = React.useCallback(
    (next: JourneyPhase) => {
      journey.applyPhase(next);
      handleViewModeChange('standard');
    },
    [journey.applyPhase, handleViewModeChange]
  );

  return (
    <MainScreenJourneyView
      state={journey.state}
      viewState={journey.viewState}
      viewMode={viewMode}
      isReplayListCollapsed={isReplayListCollapsed}
      showPhaseBar={showPhaseBar}
      actions={journey}
      onViewModeChange={handleViewModeChange}
      onReplayListCollapsedChange={setIsReplayListCollapsed}
      onJumpToPhase={jumpTo}
    />
  );
};

/** MemoryRouter 包裹：整轮复盘的复习方向容器依赖路由上下文。 */
const MainScreenPrototypeWithRouter = (props: MainScreenPrototypeProps) => (
  <MemoryRouter>
    <MainScreenPrototype {...props} />
  </MemoryRouter>
);

const meta = {
  title: 'Renderer/Components/Interview/MainScreenPrototype',
  component: MainScreenPrototypeWithRouter,
  parameters: { layout: 'fullscreen' },
  args: {
    initialPhase: 'home',
    showPhaseBar: true,
  },
} satisfies Meta<typeof MainScreenPrototypeWithRouter>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 完整旅程：从首页开始，进入会话后按阶段条或真实交互推进。 */
export const InteractiveJourney: Story = {};

/** 直落进入会话：已有两张历史卡片，上下文面板等待上传提取。 */
export const PhaseSession: Story = {
  args: { initialPhase: 'session' },
};

/** 直落简历提取：流式吐出结构化 JSON，完成后展示词云摘要。 */
export const PhaseResumeExtract: Story = {
  args: { initialPhase: 'resume' },
};

/** 直落岗位提取：简历已完成，岗位侧流式提取结构化信息。 */
export const PhaseJobExtract: Story = {
  args: { initialPhase: 'job' },
};

/** 直落设备选择：右上角 QuickControls 展开选 remote，pending 区选 local。 */
export const PhaseDevices: Story = {
  args: { initialPhase: 'devices' },
};

/** 整页定格：QuickControls 内 remote 设备下拉展开（DeviceSelect 视觉验收）。 */
export const DevicesRemoteSelectOpen: Story = {
  args: {
    initialPhase: 'devices',
    initialOverrides: { remoteSelectOpen: true },
  },
};

/** 整页定格：pending 区 local 浮层 + 设备下拉同时展开（左上方弹出）。 */
export const DevicesLocalSelectOpen: Story = {
  args: {
    initialPhase: 'devices',
    initialOverrides: { localPanelOpen: true, localSelectOpen: true },
  },
};

/**
 * 直落聆听：STT 实时文字逐字进入底部内联草稿，完成后自动确认。
 * pending 区开头小麦克风电平条随假电平跳动（标签「正在聆听」）。
 */
export const PhaseListening: Story = {
  args: { initialPhase: 'listening' },
};

/**
 * 直落提问确认：final 文本进入底部编辑框，点「发送」创建新卡。
 * capturing 持续、partial 已清空 → 麦克风电平条持续跳动（标签「正在聆听」）。
 */
export const PhaseConfirmed: Story = {
  args: { initialPhase: 'confirmed' },
};

/** 直落流式回答：新卡置顶，参考答案流式推进（提词器素材长度）。 */
export const PhaseStreaming: Story = {
  args: { initialPhase: 'streaming' },
};

/** 直落回答完成：长参考答案 + 提词器/聚焦可用 + 问题音频证据。 */
export const PhaseCompleted: Story = {
  args: { initialPhase: 'completed' },
};

/** 直落记录回答：候选人回答已录入，双槽音频证据可播放可转写。 */
export const PhaseAnswered: Story = {
  args: { initialPhase: 'answered' },
};

/** 记录回答·提词器模式：右侧窄列自动滚动（settings 默认 autoScroll）。 */
export const PhaseAnsweredTeleprompter: Story = {
  args: { initialPhase: 'answered', initialViewMode: 'teleprompter' },
};

/** 记录回答·聚焦模式：提词器占满 + 自动滚动 + 右上角 ✕ 退出聚焦。 */
export const PhaseAnsweredFocus: Story = {
  args: { initialPhase: 'answered', initialViewMode: 'focus' },
};

/** 直落单卡复盘：请求态 2.4s 后落 ready，展示 v2 五维图表洞察。 */
export const PhaseCardReview: Story = {
  args: { initialPhase: 'cardReview' },
};

/** 直落整轮复盘：三卡聚合 v2 报告（趋势/分布/杠杆/叙事/复习计划）。 */
export const PhaseSessionReview: Story = {
  args: { initialPhase: 'sessionReview' },
};

/** 整轮复盘·阶段一：全局弹框停在「缺失文本补齐」（琥珀阶段）。 */
export const ReviewStageTranscribing: Story = {
  args: { initialPhase: 'answered', frozenReviewPhase: 'transcribing_audio' },
};

/** 整轮复盘·阶段二：全局弹框停在「逐卡处理」（天蓝阶段）。 */
export const ReviewStageReviewingCards: Story = {
  args: { initialPhase: 'answered', frozenReviewPhase: 'reviewing_cards' },
};

/** 整轮复盘·阶段三：全局弹框停在「整轮汇总」（翡翠跑马灯阶段）。 */
export const ReviewStageGeneratingSession: Story = {
  args: { initialPhase: 'answered', frozenReviewPhase: 'generating_session' },
};
