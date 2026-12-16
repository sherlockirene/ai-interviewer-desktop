import type { Meta, StoryObj } from '@storybook/react-vite';
import { Pin, SlidersHorizontal } from 'lucide-react';

import { TeleprompterPanel } from '../answerArea/teleprompter/TeleprompterPanel';
import { MainScreenShell } from '../layout/MainScreenShell';

/** 与聚焦窗口默认比例 0.325 等价的模拟宽度（settingsStoreDefaults）。 */
const FOCUS_WINDOW_WIDTH_PX = 598;

/** MainScreenShell 内联 w-screen/h-screen，聚焦模拟时覆盖为跟随父容器。 */
const FOCUS_SHELL_OVERRIDE_CSS = [
  "[data-focus-mode='true'] {",
  '  width: 100% !important;',
  '  height: 100% !important;',
  '}',
].join('\n');

const meta = {
  title: 'Renderer/Components/Interview/FocusModeLayout',
  component: MainScreenShell,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="flex h-screen w-screen items-stretch justify-center bg-zinc-950 text-zinc-100">
        <style>{FOCUS_SHELL_OVERRIDE_CSS}</style>
        <div
          className="h-full overflow-hidden border-x border-white/10"
          style={{ width: FOCUS_WINDOW_WIDTH_PX }}
        >
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof MainScreenShell>;

export default meta;

type Story = StoryObj<typeof meta>;

const focusStatusBar = (
  <div className="flex h-10 items-center justify-between border-t border-white/10 bg-zinc-900/85 px-4 text-xs text-zinc-300">
    <span>STT listening</span>
    <span>Focus mode · opacity 85%</span>
  </div>
);

const collapsedQuickControls = (
  <div
    className="app-no-drag absolute right-6 top-6 z-30 flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-900/70 p-2 shadow-sm backdrop-blur"
    data-testid="quick-controls"
    data-collapsed="true"
  >
    <button
      type="button"
      data-testid="quick-controls-toggle"
      className="rounded-md border border-white/10 bg-white/5 p-2 text-zinc-200"
      aria-label="Expand quick controls"
    >
      <SlidersHorizontal size={16} aria-hidden="true" />
    </button>
  </div>
);

const collapsedContext = (
  <button
    type="button"
    data-testid="interview-context-panel"
    data-collapsed="true"
    className="absolute left-4 top-20 rounded-md border border-white/10 bg-zinc-900/75 px-3 py-2 text-xs text-zinc-300"
  >
    Context
  </button>
);

/** 长答案：保证提词器窄列在聚焦窗口高度内溢出，自动滚动可见。 */
const focusAnswer = {
  summary: '按系统设计、失败恢复、幂等策略、观测指标四个层面组织回答。',
  keyPoints: [
    '先给全局架构图，再按数据流逐段展开。',
    '失败恢复要覆盖重试、退避与死信队列。',
    '幂等键选取要结合业务主键与请求指纹。',
    '观测指标至少包含吞吐、p95 延迟与错误率。',
  ],
  explanation: `系统设计部分先描述读写路径与存储选型，再谈扩容策略。

失败恢复部分从消费端可重入讲起：消息重投时通过幂等键去重，
超过重试上限进入死信队列并触发告警，人工介入前保留完整上下文。

幂等策略的关键是键的粒度：过粗会误伤并发请求，过细则失去保护。
建议用业务主键加请求指纹的组合键，并在存储层加唯一约束兜底。

观测指标按 RED 方法组织：请求速率、错误率、时延分布。
上线前先在预发环境压测拿到基线，灰度期间对比基线波动，
超过阈值自动回滚。最后补充容量规划与成本评估的思路。`,
  reasoning: '',
};

export const DefaultFocusProfile: Story = {
  args: {
    isReplayListCollapsed: true,
    sidebarWidthPercent: 25,
    isFocusModeActive: true,
    sidebar: (
      <div data-testid="replay-list" className="h-full bg-zinc-900/70" />
    ),
    content: (
      <section className="relative flex h-full min-h-0 flex-col gap-3 px-4 pb-4 pt-12">
        {collapsedContext}
        <div
          data-testid="replay-action-bar"
          className="ml-auto flex items-center gap-2 rounded-md border border-emerald-400/25 bg-zinc-900/80 px-3 py-2 text-xs text-emerald-200"
        >
          <Pin size={14} aria-hidden="true" />
          Always on top
        </div>
        <div
          data-testid="replay-scroll-area"
          className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-white/10 bg-zinc-900/85"
        >
          <TeleprompterPanel
            answer={focusAnswer}
            width={400}
            fontSize="lg"
            lineHeight="relaxed"
            autoScroll={true}
            scrollSpeed={5}
            showCloseButton={true}
            onClose={() => {}}
          />
        </div>
      </section>
    ),
    statusBar: focusStatusBar,
    pendingQuestion: null,
    dialogs: null,
    quickControls: collapsedQuickControls,
    notifications: null,
  },
};
